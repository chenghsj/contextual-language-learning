import { z } from "zod";
import { AgentSettingsSchema } from "./schema";

export const LESSON_QUESTION_MAX_CHARS = 1_000;
export const LESSON_ANSWER_MAX_CHARS = 32_000;
export const LESSON_QUESTION_MAX_TURNS = 6;

/** Stable Host errors that the reader explains in the interface language. */
export const LESSON_QUESTION_ERRORS = {
  busy: "Another lesson question is still being answered. Stop it or wait for it to finish.",
  timeout: "The AI did not finish answering in time.",
  empty: "The AI returned no answer.",
  missing: "This lesson, scene or sentence is no longer available. Reopen the lesson.",
} as const;

export const LessonQuestionTurnSchema = z
  .object({
    question: z.string().trim().min(1).max(LESSON_QUESTION_MAX_CHARS),
    answer: z.string().min(1).max(LESSON_ANSWER_MAX_CHARS),
  })
  .strict();
export type LessonQuestionTurn = z.infer<typeof LessonQuestionTurnSchema>;

/** The panel sends identities only; the Host reads the lesson content itself. */
export const LessonQuestionSchema = z.object({
  documentId: z.string().uuid(),
  sceneId: z.string().uuid(),
  /** Empty asks about the whole scene. */
  cueIds: z.array(z.string().min(1).max(80)).max(3_000),
  agent: AgentSettingsSchema,
  history: z.array(LessonQuestionTurnSchema).max(LESSON_QUESTION_MAX_TURNS),
  question: z.string().trim().min(1).max(LESSON_QUESTION_MAX_CHARS),
});
export type LessonQuestion = z.infer<typeof LessonQuestionSchema>;

/** Newest consecutive turns that fit the shared limits, in conversation order. */
export function recentLessonTurns<T extends LessonQuestionTurn>(turns: readonly T[]): T[] {
  const recent: T[] = [];
  let size = 0;
  for (const turn of [...turns].reverse()) {
    size += turn.question.length + turn.answer.length;
    if (
      recent.length === LESSON_QUESTION_MAX_TURNS ||
      size > LESSON_ANSWER_MAX_CHARS + LESSON_QUESTION_MAX_CHARS
    )
      break;
    recent.unshift(turn);
  }
  return recent;
}
