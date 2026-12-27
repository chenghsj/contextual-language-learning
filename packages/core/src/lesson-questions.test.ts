import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import {
  HostMessageSchema,
  HostRequestSchema,
  LESSON_ANSWER_MAX_CHARS,
  LESSON_QUESTION_MAX_CHARS,
  recentLessonTurns,
} from "./index";

const ask = () => ({
  type: "askLesson",
  id: randomUUID(),
  documentId: randomUUID(),
  sceneId: randomUUID(),
  cueIds: ["cue-1"],
  agent: { provider: "openai", modelId: "model" },
  history: [] as { question: string; answer: string }[],
  question: "  Why?  ",
});

test("lesson questions trim text and enforce question, history and provider limits", () => {
  const parsed = HostRequestSchema.parse(ask());
  assert.ok(parsed.type === "askLesson");
  assert.equal(parsed.question, "Why?");
  const rejected = [
    { question: "   " },
    { question: "x".repeat(LESSON_QUESTION_MAX_CHARS + 1) },
    { history: Array.from({ length: 7 }, () => ({ question: "q", answer: "a" })) },
    { history: [{ question: "q", answer: "" }] },
    { agent: { provider: "", modelId: "" } },
    { documentId: "../secrets" },
  ];
  for (const change of rejected)
    assert.equal(
      HostRequestSchema.safeParse({ ...ask(), ...change }).success,
      false,
      Object.keys(change)[0],
    );
});

test("answers are bounded at the extension boundary", () => {
  const delta = { id: "a", type: "lessonAnswerDelta", index: 0, text: "Hi" };
  assert.ok(HostMessageSchema.safeParse(delta).success);
  assert.equal(
    HostMessageSchema.safeParse({ ...delta, text: "x".repeat(LESSON_ANSWER_MAX_CHARS + 1) })
      .success,
    false,
  );
});

test("history keeps the newest consecutive turns that fit, in order", () => {
  const turn = (n: number, size = 1) => ({ question: "q" + n, answer: "a".repeat(size) });
  assert.deepEqual(
    recentLessonTurns([1, 2, 3, 4, 5, 6, 7, 8].map(n => turn(n))).map(t => t.question),
    ["q3", "q4", "q5", "q6", "q7", "q8"],
  );
  // An oversized older turn ends the context instead of leaving a hole in the conversation.
  assert.deepEqual(
    recentLessonTurns([turn(1), turn(2, LESSON_ANSWER_MAX_CHARS), turn(3, 5_000)]).map(
      t => t.question,
    ),
    ["q3"],
  );
  assert.equal(recentLessonTurns([turn(1, LESSON_ANSWER_MAX_CHARS)]).length, 1);
});
