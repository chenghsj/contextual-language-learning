import {
  LESSON_ANSWER_MAX_CHARS,
  LESSON_QUESTION_ERRORS,
  recentLessonTurns,
  type HostMessage,
  type HostRequest,
} from "@contextual/core";
import { generatePiText } from "../agents/pi";
import { lessonQuestionPrompt } from "../generation/lesson-question";
import type { StoragePorts } from "../storage/ports";

const MAX_OUTPUT_TOKENS = 8_192;
type Ask = Extract<HostRequest, { type: "askLesson" }>;

/** Answers run beside the generation queue, one at a time, and keep no conversation. */
export function createLessonQuestionHandler(
  storage: Pick<StoragePorts, "documents">,
  reply: (message: HostMessage) => void,
  {
    generate = generatePiText,
    flushMs = 100,
    timeoutMs = 5 * 60_000,
  }: { generate?: typeof generatePiText; flushMs?: number; timeoutMs?: number } = {},
) {
  const controllers = new Map<string, AbortController>();
  let active: { controller: AbortController; done: Promise<void> } | undefined;

  async function answer(request: Ask, controller: AbortController): Promise<void> {
    const { signal } = controller;
    let timedOut = false;
    const timeout = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
    let buffer = "";
    let sent = 0;
    let index = 0;
    let flushTimer: ReturnType<typeof setTimeout> | undefined;
    const flush = () => {
      clearTimeout(flushTimer);
      flushTimer = undefined;
      const text = buffer.slice(0, LESSON_ANSWER_MAX_CHARS - sent);
      buffer = "";
      if (!text || signal.aborted) return;
      sent += text.length;
      reply({ id: request.id, type: "lessonAnswerDelta", index: index++, text });
    };
    try {
      const document = await storage.documents.get(request.documentId);
      if (!document) throw new Error(LESSON_QUESTION_ERRORS.missing);
      const { systemPrompt, context, prompt } = lessonQuestionPrompt(document, request);
      const history = recentLessonTurns(request.history);
      // Lesson data belongs to the oldest turn that is still sent.
      const withContext = (question: string) => context + "\n\nQuestion:\n" + question;
      const result = await generate(
        request.agent,
        history.length ? prompt : withContext(prompt),
        signal,
        {
          format: "markdown",
          step: "question",
          systemPrompt,
          maxOutputTokens: MAX_OUTPUT_TOKENS,
          allowIncomplete: true,
          history: history.map((turn, position) =>
            position ? turn : { ...turn, question: withContext(turn.question) },
          ),
          onText: delta => {
            buffer += delta;
            flushTimer ??= setTimeout(flush, flushMs);
          },
        },
      );
      if (!result.text.trim()) throw new Error(LESSON_QUESTION_ERRORS.empty);
      flush();
      const incomplete = result.incomplete || result.text.length > LESSON_ANSWER_MAX_CHARS;
      reply({
        id: request.id,
        type: "lessonAnswerDone",
        text: result.text.slice(0, LESSON_ANSWER_MAX_CHARS),
        ...(incomplete ? { incomplete } : {}),
        call: result.call,
      });
    } catch (error) {
      if (timedOut) throw new Error(LESSON_QUESTION_ERRORS.timeout);
      if (signal.aborted) reply({ id: request.id, type: "lessonQuestionCancelled" });
      else throw error;
    } finally {
      clearTimeout(timeout);
      clearTimeout(flushTimer);
    }
  }

  return {
    close() {
      for (const controller of controllers.values()) controller.abort();
    },
    async handle(request: HostRequest): Promise<boolean> {
      if (request.type === "cancelLessonQuestion") {
        controllers.get(request.questionId)?.abort();
        reply({ id: request.id, type: "lessonQuestionCancelled" });
        return true;
      }
      if (request.type !== "askLesson") return false;
      // Register before waiting so a cancellation can always find its question.
      const controller = new AbortController();
      controllers.set(request.id, controller);
      try {
        while (active) {
          if (!active.controller.signal.aborted) throw new Error(LESSON_QUESTION_ERRORS.busy);
          await active.done;
        }
        if (controller.signal.aborted) {
          reply({ id: request.id, type: "lessonQuestionCancelled" });
          return true;
        }
        const run = answer(request, controller);
        const current = { controller, done: run.catch(() => undefined) };
        active = current;
        try {
          await run;
        } finally {
          if (active === current) active = undefined;
        }
      } finally {
        controllers.delete(request.id);
      }
      return true;
    },
  };
}
