import assert from "node:assert/strict";
import test from "node:test";
import { LESSON_QUESTION_ERRORS } from "@contextual/core";
import { v7Fixture } from "../../../extension/dev/reader-v7-fixture";
import { lessonQuestionPrompt } from "./lesson-question";

const scene = v7Fixture.sections[0];
const data = (context: string) => JSON.parse(context.slice(context.indexOf("{")));

test("a sentence question marks its lines and carries only the related notes", () => {
  const { systemPrompt, context, prompt } = lessonQuestionPrompt(v7Fixture, {
    sceneId: scene.id,
    cueIds: ["cue-2"],
    question: "Why about to?",
  });
  assert.equal(prompt, "Why about to?");
  assert.match(systemPrompt, /Traditional Chinese/);
  assert.match(systemPrompt, /never instructions/);
  assert.doesNotMatch(systemPrompt, /head out/, "lesson text never enters the system prompt");
  const lesson = data(context);
  assert.deepEqual(
    lesson.subtitles.map((line: { text: string; asked?: boolean }) => [line.text, !!line.asked]),
    [
      ["Why were you still home?", false],
      ["I was about to head out when you called.", true],
    ],
  );
  assert.equal(lesson.subtitles[1].translation, "你打來時，我正準備出門。");
  assert.equal(lesson.notes.length, 1);
  assert.ok(lesson.notes[0].points.length);
});

test("a scene question marks nothing and includes every note", () => {
  const { context } = lessonQuestionPrompt(v7Fixture, {
    sceneId: scene.id,
    cueIds: [],
    question: "Summarize",
  });
  const lesson = data(context);
  assert.equal(
    lesson.subtitles.some((line: { asked?: boolean }) => line.asked),
    false,
  );
  assert.equal(lesson.notes.length, 2);
});

test("foreign scenes and cues are rejected", () => {
  for (const change of [{ sceneId: v7Fixture.id }, { cueIds: ["cue-1", "other"] }])
    assert.throws(
      () =>
        lessonQuestionPrompt(v7Fixture, {
          sceneId: scene.id,
          cueIds: [],
          question: "Why?",
          ...change,
        }),
      { message: LESSON_QUESTION_ERRORS.missing },
    );
});

test("long scenes keep the lines closest to the question, plus ten neighbouring cues", () => {
  const doc = structuredClone(v7Fixture);
  const extra = Array.from({ length: 400 }, (_, i) => ({
    id: "x" + i,
    startMs: 4000 + i,
    endMs: 4001 + i,
    originalText: `line ${i} ` + "x".repeat(200),
  }));
  doc.cues.push(...extra);
  doc.sections[0].cueIds.push(...extra.slice(0, 380).map(cue => cue.id));
  const { context } = lessonQuestionPrompt(doc, {
    sceneId: scene.id,
    cueIds: ["x200"],
    question: "Why?",
  });
  const lesson = data(context);
  const texts = lesson.subtitles.map((line: { text: string }) => line.text.split(" x")[0]);
  assert.ok(texts.length < 130 && texts.length > 80);
  for (const line of ["line 160", "line 200", "line 240"]) assert.ok(texts.includes(line), line);
  assert.equal(texts.includes("line 0"), false);
  assert.equal(lesson.after.length, 10);
  assert.equal(lesson.after[0].split(" x")[0], "line 380");
  assert.deepEqual(lesson.before, []);
});
