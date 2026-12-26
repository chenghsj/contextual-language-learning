import type { LessonQuestion } from "@contextual/core";
import { openHostStream } from "./host-client";

export type LessonAnswer = { text: string; incomplete: boolean };
export type LessonAnswerRun = {
  /** Resolves with null when the question was cancelled. */
  answer: Promise<LessonAnswer | null>;
  cancel(): void;
};
export type AskLesson = (
  question: LessonQuestion,
  onText: (delta: string) => void,
) => LessonAnswerRun;

/** One connection per question: closing it makes the worker stop the AI request. */
export function askLesson(
  question: LessonQuestion,
  onText: (delta: string) => void,
  runtime: typeof chrome.runtime = chrome.runtime,
): LessonAnswerRun {
  const id = crypto.randomUUID();
  let cancel = () => {};
  const answer = new Promise<LessonAnswer | null>((resolve, reject) => {
    let next = 0;
    const stream = openHostStream(
      message => {
        if (message.type === "generationState" || message.id !== id) return;
        if (message.type === "lessonAnswerDelta" && message.index === next) {
          next++;
          onText(message.text);
          return;
        }
        stream.close();
        if (message.type === "lessonAnswerDone")
          resolve({ text: message.text, incomplete: !!message.incomplete });
        else if (message.type === "lessonQuestionCancelled") resolve(null);
        else
          reject(
            new Error(
              message.type === "error" ? message.message : "Unexpected Host response for askLesson",
            ),
          );
      },
      reject,
      runtime,
    );
    cancel = () => {
      stream.close();
      resolve(null);
    };
    try {
      stream.send({ ...question, type: "askLesson", id });
    } catch (error) {
      stream.close();
      reject(error);
    }
  });
  return { answer, cancel: () => cancel() };
}
