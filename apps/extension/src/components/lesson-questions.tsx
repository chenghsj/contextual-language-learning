import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowUp, Square } from "lucide-react";
import {
  LESSON_QUESTION_MAX_CHARS,
  recentLessonTurns,
  type AgentSettings,
  type LearningLanguage,
} from "@contextual/core";
import { SafeMarkdown } from "@contextual/reader-ui";
import type { UiLocale } from "../i18n/messages";
import { customContentCopy } from "../i18n/custom-content";
import { lessonQuestionCopy, lessonQuestionError } from "../i18n/lesson-questions";
import type { AskLesson, LessonAnswerRun } from "../native/lesson-questions";
import { CopyButton } from "./copy-button";
import { markdownClassName } from "./markdown-style";
import { PiFeedback } from "./pi-feedback";
import { Button } from "./ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTitleRow } from "./ui/sheet";
import { Textarea } from "./ui/textarea";

/** What the reader asks about. An empty cue list means the whole scene. */
export type LessonQuestionTarget = { sceneId: string; cueIds: string[]; quote: string };
export type LessonQuestionView = {
  target: LessonQuestionTarget;
  open: boolean;
  onClose(): void;
  restoreFocus(): void;
};
type Turn = {
  id: string;
  question: string;
  answer: string;
  status: "answering" | "done" | "stopped" | "failed";
  incomplete?: boolean;
  error?: string;
};

/** Conversations live only while this scene stays mounted; nothing is saved. */
export function LessonQuestionSheet({
  documentId,
  language,
  locale,
  agent,
  service,
  ask,
  onOpenSettings,
  target,
  open,
  onClose,
  restoreFocus,
}: LessonQuestionView & {
  documentId: string;
  language: LearningLanguage;
  locale: UiLocale;
  agent: AgentSettings;
  /** Service and model name, or null while no AI service is connected. */
  service: string | null;
  ask: AskLesson;
  onOpenSettings(): void;
}) {
  const copy = lessonQuestionCopy(locale);
  const [conversations, setConversations] = useState<Record<string, Turn[]>>({});
  const [draft, setDraft] = useState("");
  const running = useRef<LessonAnswerRun | null>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const followAnswer = useRef(true);
  const leavingForSettings = useRef(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const key = target.cueIds.join("\n");
  const turns = conversations[key] ?? [];
  const last = turns.at(-1);
  const answering = last?.status === "answering";

  useEffect(() => () => running.current?.cancel(), []);
  useEffect(() => setDraft(""), [key]);
  useLayoutEffect(() => {
    const element = scroll.current;
    if (element && followAnswer.current) element.scrollTop = element.scrollHeight;
  }, [turns]);

  function send(value: string, previous = turns) {
    const question = value.trim();
    if (!question || !service || answering) return;
    const id = crypto.randomUUID();
    const update = (change: (turn: Turn) => Partial<Turn>) =>
      setConversations(all => ({
        ...all,
        [key]: (all[key] ?? []).map(turn => (turn.id === id ? { ...turn, ...change(turn) } : turn)),
      }));
    followAnswer.current = true;
    setConversations(all => ({
      ...all,
      [key]: [...previous, { id, question, answer: "", status: "answering" }],
    }));
    const run = ask(
      {
        documentId,
        sceneId: target.sceneId,
        cueIds: target.cueIds,
        agent,
        history: recentLessonTurns(previous.filter(turn => turn.status === "done")).map(
          ({ question, answer }) => ({ question, answer }),
        ),
        question,
      },
      delta => update(turn => ({ answer: turn.answer + delta })),
    );
    running.current = run;
    void run.answer
      .then(
        answer =>
          update(() =>
            answer
              ? { answer: answer.text, incomplete: answer.incomplete, status: "done" }
              : { status: "stopped" },
          ),
        error =>
          update(() => ({
            status: "failed",
            error: error instanceof Error ? error.message : String(error),
          })),
      )
      .finally(() => {
        if (running.current === run) running.current = null;
      });
  }
  function submit() {
    if (!draft.trim() || !service || answering) return;
    send(draft);
    setDraft("");
  }
  function close() {
    // An answer nobody is watching would keep using the AI service.
    running.current?.cancel();
    onClose();
  }

  const completed = turns.filter(turn => turn.status === "done");
  const inContext = recentLessonTurns(completed);
  const contextStart =
    inContext.length < completed.length
      ? turns.findIndex(turn => turn.id === inContext[0]?.id)
      : -1;
  const presets = target.cueIds.length ? copy.sentencePresets : copy.scenePresets;
  return (
    <Sheet open={open} onOpenChange={next => !next && close()}>
      <SheetContent
        side="bottom"
        showCloseButton={false}
        aria-describedby={undefined}
        data-ui="lesson-questions"
        className="mx-auto h-[80dvh] max-h-[720px] w-full max-w-[720px] gap-0 overflow-hidden rounded-t-xl outline-none [@media(max-height:400px)]:h-dvh data-[state=open]:duration-[320ms] data-[state=closed]:duration-[240ms]"
        onOpenAutoFocus={event => {
          if (!input.current || input.current.disabled) return;
          event.preventDefault();
          input.current.focus();
        }}
        onEscapeKeyDown={event => {
          // Escape first dismisses an open input-method candidate list.
          if (event.isComposing) event.preventDefault();
        }}
        onInteractOutside={event => {
          if (event.target instanceof Element && event.target.closest("[data-sonner-toaster]"))
            event.preventDefault();
        }}
        onCloseAutoFocus={event => {
          event.preventDefault();
          if (!leavingForSettings.current) restoreFocus();
          leavingForSettings.current = false;
        }}
      >
        <div className="shrink-0 border-b border-border px-4 py-2">
          <SheetTitleRow closeLabel={copy.close}>
            <SheetTitle>{copy.title}</SheetTitle>
            {turns.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                className="text-xs text-muted-foreground"
                onClick={() => {
                  running.current?.cancel();
                  setConversations(all => ({ ...all, [key]: [] }));
                  input.current?.focus();
                }}
              >
                {copy.clear}
              </Button>
            )}
          </SheetTitleRow>
          <p
            className="mt-1 line-clamp-2 [@media(max-height:400px)]:line-clamp-1 border-l-2 border-primary pl-2 text-ui-body text-muted-foreground wrap-anywhere"
            lang={target.cueIds.length ? language : undefined}
            title={target.quote}
            data-ui="question-source"
          >
            {target.quote}
          </p>
        </div>
        <div
          ref={scroll}
          className="min-h-0 flex-1 overflow-y-auto px-4 py-4"
          onScroll={event => {
            const element = event.currentTarget;
            followAnswer.current =
              element.scrollHeight - element.scrollTop - element.clientHeight < 32;
          }}
        >
          {!service ? (
            <div className="grid justify-items-start gap-3 text-ui-body">
              <p>{copy.connect}</p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  leavingForSettings.current = true;
                  close();
                  onOpenSettings();
                }}
              >
                {copy.settings}
              </Button>
            </div>
          ) : (
            turns.length === 0 && (
              <div className="flex flex-wrap gap-2" data-ui="question-presets">
                {presets.map(preset => (
                  <Button
                    key={preset}
                    variant="outline"
                    size="sm"
                    className="h-auto min-h-8 whitespace-normal text-left text-xs"
                    onClick={() => {
                      // The preset button disappears once the conversation starts.
                      input.current?.focus();
                      send(preset);
                    }}
                  >
                    {preset}
                  </Button>
                ))}
              </div>
            )
          )}
          <ol className="grid gap-6 empty:hidden">
            {turns.map((turn, index) => (
              <li key={turn.id} className="grid min-w-0 gap-3" data-status={turn.status}>
                {index === contextStart && (
                  <p className="border-b border-border pb-2 text-center text-ui-label leading-relaxed text-muted-foreground">
                    {copy.outOfContext}
                  </p>
                )}
                <p className="max-w-[85%] justify-self-end whitespace-pre-wrap rounded-xl bg-muted px-3 py-2 text-ui-body wrap-anywhere">
                  <span className="sr-only">{copy.question}: </span>
                  {turn.question}
                </p>
                {turn.answer && (
                  <div className={markdownClassName} data-ui="lesson-answer">
                    <SafeMarkdown
                      markdown={turn.answer}
                      imageBlocked={customContentCopy(locale).imageBlocked}
                    />
                  </div>
                )}
                {turn.status === "answering" && (
                  <p className="text-ui-label leading-relaxed text-muted-foreground">
                    {copy.answering}
                  </p>
                )}
                {turn.status === "stopped" && (
                  <p className="text-ui-label leading-relaxed text-muted-foreground">
                    {copy.stopped}
                  </p>
                )}
                {turn.incomplete && (
                  <p className="text-ui-label leading-relaxed text-muted-foreground">
                    {copy.incomplete}
                  </p>
                )}
                {turn.status === "failed" &&
                  (lessonQuestionError(locale, turn.error ?? "") ? (
                    <p className="text-ui-body text-destructive">
                      {lessonQuestionError(locale, turn.error ?? "")}
                    </p>
                  ) : (
                    <PiFeedback locale={locale} message={turn.error ?? ""} />
                  ))}
                {turn.status !== "answering" && (
                  <div className="flex flex-wrap gap-2 empty:hidden">
                    {turn.answer && (
                      <CopyButton
                        value={turn.answer}
                        label={copy.copy}
                        copiedLabel={copy.copied}
                        errorLabel={copy.copyFailed}
                      />
                    )}
                    {turn === last && turn.status !== "done" && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={!service}
                        onClick={() => {
                          input.current?.focus();
                          send(turn.question, turns.slice(0, -1));
                        }}
                      >
                        {copy.retry}
                      </Button>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ol>
          <span role="status" className="sr-only">
            {answering ? copy.answering : last?.status === "done" ? copy.answered : ""}
          </span>
        </div>
        <form
          className="shrink-0 border-t border-border px-4 py-3"
          onSubmit={event => {
            event.preventDefault();
            submit();
          }}
        >
          <div className="flex min-w-0 items-end gap-2">
            <Textarea
              ref={input}
              rows={2}
              className="max-h-32 min-h-14 min-w-0 flex-1 resize-none [@media(max-height:400px)]:h-10 [@media(max-height:400px)]:min-h-10"
              aria-label={copy.question}
              placeholder={copy.placeholder}
              maxLength={LESSON_QUESTION_MAX_CHARS}
              value={draft}
              disabled={!service}
              onChange={event => setDraft(event.target.value)}
              onKeyDown={event => {
                // Enter also confirms Chinese, Japanese and Korean input candidates.
                if (
                  event.key !== "Enter" ||
                  event.shiftKey ||
                  event.nativeEvent.isComposing ||
                  event.keyCode === 229
                )
                  return;
                event.preventDefault();
                submit();
              }}
            />
            {answering ? (
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="size-8 shrink-0"
                aria-label={copy.stop}
                title={copy.stop}
                onClick={() => {
                  running.current?.cancel();
                  input.current?.focus();
                }}
              >
                <Square className="size-3.5" aria-hidden="true" />
              </Button>
            ) : (
              <Button
                type="submit"
                size="icon"
                className="size-8 shrink-0"
                aria-label={copy.send}
                title={copy.send}
                disabled={!service || !draft.trim()}
              >
                <ArrowUp className="size-4" aria-hidden="true" />
              </Button>
            )}
          </div>
          {service && (
            <p className="mt-2 text-ui-label leading-relaxed text-muted-foreground wrap-anywhere">
              {copy.disclosure.replace("{service}", () => service)}
            </p>
          )}
        </form>
      </SheetContent>
    </Sheet>
  );
}
