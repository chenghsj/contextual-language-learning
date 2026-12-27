import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import type { LessonQuestion } from "@contextual/core";
import { askLesson } from "./lesson-questions";
import { testRuntime } from "./test-runtime";

const question: LessonQuestion = {
  documentId: randomUUID(),
  sceneId: randomUUID(),
  cueIds: ["cue-1"],
  agent: { provider: "openai", modelId: "model" },
  history: [],
  question: "Why?",
};
const call = { step: "question", provider: "openai", modelId: "m", at: new Date(0).toISOString() };
function setup() {
  const { runtime, ports } = testRuntime();
  const texts: string[] = [];
  const run = askLesson(question, text => texts.push(text), runtime);
  const id = ports[0].sent[0].id!;
  return { run, port: ports[0], texts, id };
}

test("streamed text arrives in order and the final answer is authoritative", async () => {
  const { run, port, texts, id } = setup();
  port.receive({ id: randomUUID(), type: "lessonAnswerDelta", index: 0, text: "other" });
  port.receive({ id, type: "lessonAnswerDelta", index: 0, text: "Hel" });
  port.receive({ id, type: "lessonAnswerDelta", index: 1, text: "lo" });
  port.receive({ id, type: "lessonAnswerDone", text: "Hello.", incomplete: true, call });
  assert.deepEqual(await run.answer, { text: "Hello.", incomplete: true });
  assert.deepEqual(texts, ["Hel", "lo"]);
  assert.equal(port.closed, true);
});

test("cancelling closes the connection; later messages are ignored", async () => {
  const { run, port, texts, id } = setup();
  run.cancel();
  port.receive({ id, type: "lessonAnswerDelta", index: 0, text: "late" });
  assert.equal(await run.answer, null);
  assert.equal(port.closed, true);
  assert.deepEqual(texts, []);
});

test("Host errors, lost text and invalid questions reject", async () => {
  const failed = setup();
  failed.port.receive({ id: failed.id, type: "error", message: "429" });
  await assert.rejects(failed.run.answer, /429/);
  const gap = setup();
  gap.port.receive({ id: gap.id, type: "lessonAnswerDelta", index: 1, text: "lost" });
  await assert.rejects(gap.run.answer, /Unexpected Host response/);
  const { runtime, ports } = testRuntime();
  await assert.rejects(askLesson({ ...question, question: " " }, () => {}, runtime).answer);
  assert.equal(ports[0].closed, true);
});
