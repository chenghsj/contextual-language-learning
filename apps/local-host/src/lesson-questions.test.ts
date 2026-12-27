import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ModelRuntime } from "@earendil-works/pi-coding-agent";
import { fauxAssistantMessage, fauxProvider, type CredentialStore } from "@earendil-works/pi-ai";
import {
  LESSON_QUESTION_ERRORS,
  HostMessageSchema,
  type HostMessage,
  type HostRequest,
} from "@contextual/core";
import { v7Fixture } from "../../extension/dev/reader-v7-fixture";
import { generatePiText } from "./agents/pi";
import { createLessonQuestionHandler } from "./host/lesson-questions";
import { createHostDispatcher } from "./host/dispatcher";
import { JobManager } from "./jobs/manager";
import { localStoragePorts } from "./storage/file";

type Ask = Extract<HostRequest, { type: "askLesson" }>;
type Generate = typeof generatePiText;
const ask = (change: Partial<Ask> = {}): Ask => ({
  type: "askLesson",
  id: randomUUID(),
  documentId: v7Fixture.id,
  sceneId: v7Fixture.sections[0].id,
  cueIds: ["cue-2"],
  agent: { provider: "openai", modelId: "test-model" },
  history: [],
  question: "Why?",
  ...change,
});
const call = {
  step: "question",
  provider: "openai",
  modelId: "test-model",
  at: new Date(0).toISOString(),
};
const storage = {
  documents: { get: async (id: string) => (id === v7Fixture.id ? v7Fixture : null) },
} as unknown as Parameters<typeof createLessonQuestionHandler>[0];
function setup(generate: Generate, options: { flushMs?: number; timeoutMs?: number } = {}) {
  const replies: HostMessage[] = [];
  const handler = createLessonQuestionHandler(
    storage,
    message => replies.push(HostMessageSchema.parse(message)),
    { generate, flushMs: 5, ...options },
  );
  return { replies, handler, types: (id: string) => replies.filter(r => r.id === id) };
}
/** Settles only when its signal aborts, like a provider request in progress. */
const untilAborted: Generate = (_agent, _prompt, signal) =>
  new Promise((_resolve, reject) => {
    const stop = () => reject(signal.reason);
    if (signal.aborted) stop();
    else signal.addEventListener("abort", stop, { once: true });
  });
const tick = () => new Promise(resolve => setTimeout(resolve, 10));

test("conversation history and streamed text go through the real SDK", async () => {
  const root = await mkdtemp(join(tmpdir(), "cll-questions-"));
  try {
    const credentials: CredentialStore = {
      read: async () => ({ type: "api_key", key: "test-not-a-real-key" }),
      list: async () => [{ providerId: "openai", type: "api_key" }],
      modify: async (_id, change) => change(undefined),
      delete: async () => {},
    };
    const runtime = await ModelRuntime.create({
      credentials,
      modelsPath: null,
      modelsStorePath: join(root, "models.json"),
      refreshOnCreate: false,
    });
    const fake = fauxProvider({ provider: "openai", models: [{ id: "test-model" }] });
    runtime.registerNativeProvider(fake.provider);
    let seen: { roles: string[]; text: string; system: string } | undefined;
    fake.setResponses([
      context => {
        const turns = context.messages.filter(m => m.role !== "system");
        seen = {
          roles: turns.map(m => m.role),
          text: JSON.stringify(turns),
          system: JSON.stringify(context.messages.filter(m => m.role === "system")),
        };
        return fauxAssistantMessage("**about to** means the action is imminent.");
      },
    ]);
    const { replies, handler } = setup((agent, prompt, signal, options) =>
      generatePiText(agent, prompt, signal, { ...options, runtime, root }),
    );
    const request = ask({
      history: [{ question: "First?", answer: "First answer." }],
      question: "Second?",
    });
    assert.equal(await handler.handle(request), true);
    assert.deepEqual(seen?.roles, ["user", "assistant", "user"]);
    assert.match(seen!.system, /language learner/);
    assert.ok(
      seen!.text.indexOf("Lesson data") < seen!.text.indexOf("First?") &&
        seen!.text.indexOf("First answer.") < seen!.text.indexOf("Second?"),
    );
    assert.equal(seen!.text.split("Lesson data").length, 2, "lesson data is sent once");
    const done = replies.at(-1)!;
    assert.ok(done.type === "lessonAnswerDone");
    assert.equal(done.text, "**about to** means the action is imminent.");
    assert.equal(done.call.modelId, "test-model");
    const deltas = replies.filter(r => r.type === "lessonAnswerDelta");
    assert.ok(deltas.length);
    assert.equal(deltas.map(r => r.text).join(""), done.text);
    assert.deepEqual(
      deltas.map(r => r.index),
      deltas.map((_, i) => i),
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("text is batched, and a length stop is reported as incomplete", async () => {
  const { replies, handler } = setup(async (_agent, _prompt, _signal, options) => {
    options?.onText?.("a");
    options?.onText?.("b");
    await tick();
    options?.onText?.("c");
    return { text: "abc", call, incomplete: true };
  });
  await handler.handle(ask());
  assert.deepEqual(
    replies.map(r => (r.type === "lessonAnswerDelta" ? r.text : r.type)),
    ["ab", "c", "lessonAnswerDone"],
  );
  assert.ok(replies[2].type === "lessonAnswerDone" && replies[2].incomplete);
});

test("only one question runs; stopping it lets the next one start", async () => {
  let calls = 0;
  const { handler, types } = setup((agent, prompt, signal, options) =>
    ++calls === 1
      ? untilAborted(agent, prompt, signal, options)
      : Promise.resolve({ text: "Second", call }),
  );
  const first = ask();
  const running = handler.handle(first);
  await tick();
  await assert.rejects(handler.handle(ask()), { message: LESSON_QUESTION_ERRORS.busy });
  const stop = randomUUID();
  const stopping = handler.handle({
    type: "cancelLessonQuestion",
    id: stop,
    questionId: first.id,
  });
  const next = ask();
  await Promise.all([running, stopping, handler.handle(next)]);
  assert.deepEqual(
    [first.id, stop, next.id].map(id => types(id).map(r => r.type)),
    [["lessonQuestionCancelled"], ["lessonQuestionCancelled"], ["lessonAnswerDone"]],
  );
});

test("a question cancelled while it waits never reaches the provider", async () => {
  let calls = 0;
  let release!: () => void;
  const { handler, types } = setup(async (_agent, _prompt, signal) => {
    if (++calls === 1) await new Promise<void>(resolve => (release = resolve));
    signal.throwIfAborted();
    return { text: "Answer", call };
  });
  const first = ask();
  const second = ask();
  const running = handler.handle(first);
  await tick();
  const cancel = (questionId: string) =>
    handler.handle({ type: "cancelLessonQuestion", id: randomUUID(), questionId });
  await cancel(first.id);
  const waiting = handler.handle(second);
  await cancel(second.id);
  release();
  await Promise.all([running, waiting]);
  assert.deepEqual(
    types(second.id).map(r => r.type),
    ["lessonQuestionCancelled"],
  );
  assert.equal(calls, 1);
});

test("missing lessons, empty answers and timeouts are distinct errors", async () => {
  const answered = setup(async () => ({ text: " ", call }));
  await assert.rejects(answered.handler.handle(ask({ documentId: randomUUID() })), {
    message: LESSON_QUESTION_ERRORS.missing,
  });
  await assert.rejects(answered.handler.handle(ask()), { message: LESSON_QUESTION_ERRORS.empty });
  const slow = setup(untilAborted, { timeoutMs: 5 });
  await assert.rejects(slow.handler.handle(ask()), { message: LESSON_QUESTION_ERRORS.timeout });
  assert.deepEqual(slow.replies, []);
});

test("closing the Host stops an answer in progress", async () => {
  const { handler, types } = setup(untilAborted);
  const request = ask();
  const running = handler.handle(request);
  await tick();
  handler.close();
  await running;
  assert.deepEqual(
    types(request.id).map(r => r.type),
    ["lessonQuestionCancelled"],
  );
});

test("the dispatcher routes questions and reports an unknown lesson", async () => {
  const root = await mkdtemp(join(tmpdir(), "cll-questions-host-"));
  try {
    const replies: HostMessage[] = [];
    const ports = localStoragePorts(root);
    const handle = createHostDispatcher({
      storage: ports,
      manager: new JobManager({ storage: ports }, () => {}),
      reply: message => replies.push(message),
      hostVersion: "test",
    });
    const request = ask();
    await handle(request);
    assert.deepEqual(replies, [
      { id: request.id, type: "error", message: LESSON_QUESTION_ERRORS.missing },
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
