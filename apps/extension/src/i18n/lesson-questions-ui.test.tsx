import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { LESSON_QUESTION_ERRORS, type LessonQuestion } from "@contextual/core";
import type { LessonAnswer } from "../native/lesson-questions";
import type { VideoAdapter } from "../video/types";
import { messages, type UiLocale } from "./messages";
import { lessonQuestionCopy } from "./lesson-questions";

const dom = new JSDOM("<!doctype html><html><body></body></html>", {
  pretendToBeVisual: true,
  url: "https://extension.test",
});
for (const key of [
  "window",
  "document",
  "navigator",
  "HTMLElement",
  "HTMLInputElement",
  "HTMLTextAreaElement",
  "HTMLButtonElement",
  "HTMLFormElement",
  "Element",
  "Node",
  "NodeFilter",
  "DocumentFragment",
  "MutationObserver",
  "Event",
  "CustomEvent",
  "MouseEvent",
  "KeyboardEvent",
  "FocusEvent",
] as const)
  Object.defineProperty(globalThis, key, { value: dom.window[key], configurable: true });
Object.assign(globalThis, {
  getComputedStyle: dom.window.getComputedStyle.bind(dom.window),
  requestAnimationFrame: dom.window.requestAnimationFrame.bind(dom.window),
  cancelAnimationFrame: dom.window.cancelAnimationFrame.bind(dom.window),
  IS_REACT_ACT_ENVIRONMENT: true,
  ResizeObserver: class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
  chrome: { storage: { local: { get: async () => ({}), set: async () => undefined } } },
});
dom.window.HTMLElement.prototype.scrollTo = () => undefined;
const React = await import("react");
const { act } = React;
const { createRoot } = await import("react-dom/client");
const { ContextualSceneReader } = await import("../components/contextual-scene-reader");
const { LessonQuestionSheet } = await import("../components/lesson-questions");
const { v7Fixture } = await import("../../dev/reader-v7-fixture");

const copy = lessonQuestionCopy("en");
const adapter: VideoAdapter = {
  id: "import",
  label: "Import",
  getVideoId: () => null,
  status: async () => ({ currentMs: 0, playing: false }),
} as unknown as VideoAdapter;
const secondScene = {
  ...v7Fixture.sections[0],
  id: "00000000-0000-4000-8000-000000000003",
  title: "Second scene",
};

type Asked = {
  question: LessonQuestion;
  text(delta: string): Promise<void>;
  finish(answer: LessonAnswer): Promise<void>;
  fail(message: string): Promise<void>;
  cancelled: boolean;
};
async function mount({
  locale = "en",
  service = "OpenAI · model",
  enabled = true,
}: { locale?: UiLocale; service?: string | null; enabled?: boolean } = {}) {
  const asked: Asked[] = [];
  let settings = 0;
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  const noop = () => {};
  const doc = { ...v7Fixture, sections: [v7Fixture.sections[0], secondScene] };
  await act(async () =>
    root.render(
      <ContextualSceneReader
        document={doc}
        adapter={adapter}
        locale={locale}
        repeat="2"
        setRepeat={noop}
        delay={0}
        setDelay={noop}
        sceneRepeat="2"
        setSceneRepeat={noop}
        sceneDelay={0}
        setSceneDelay={noop}
        playbackRate={1}
        setPlaybackRate={noop}
        onNotice={noop}
        onError={noop}
        renderQuestions={
          enabled
            ? view => (
                <LessonQuestionSheet
                  {...view}
                  documentId={doc.id}
                  language="en"
                  locale={locale}
                  agent={{ provider: "openai", modelId: "model" }}
                  service={service}
                  onOpenSettings={() => settings++}
                  ask={(question, onText) => {
                    let resolve!: (answer: LessonAnswer | null) => void;
                    let reject!: (error: Error) => void;
                    const answer = new Promise<LessonAnswer | null>((yes, no) => {
                      resolve = yes;
                      reject = no;
                    });
                    const entry: Asked = {
                      question,
                      text: delta => act(async () => onText(delta)),
                      finish: value => act(async () => resolve(value)),
                      fail: message => act(async () => reject(new Error(message))),
                      cancelled: false,
                    };
                    asked.push(entry);
                    return {
                      answer,
                      cancel: () => {
                        entry.cancelled = true;
                        resolve(null);
                      },
                    };
                  }}
                />
              )
            : undefined
        }
      />,
    ),
  );
  return {
    asked,
    settings: () => settings,
    close: async () => {
      await act(async () => root.unmount());
      container.remove();
    },
  };
}
const sheet = () => document.querySelector<HTMLElement>('[data-ui="lesson-questions"]');
function button(label: string, scope: ParentNode = document) {
  const found = [...scope.querySelectorAll("button")].find(
    item => item.getAttribute("aria-label") === label || item.textContent === label,
  );
  assert.ok(found, "missing button: " + label);
  return found;
}
async function click(element: HTMLElement) {
  await act(async () => {
    element.focus();
    element.click();
    await new Promise(resolve => setTimeout(resolve, 5));
  });
}
/** The Sheet restores focus on a later timer. DOM nodes are never passed to assert.equal,
 * because formatting one for a failure message can run out of memory. */
async function until(done: () => boolean, message: string) {
  for (let attempt = 0; attempt < 200 && !done(); attempt++)
    await act(() => new Promise<void>(resolve => setTimeout(resolve, 5)));
  assert.ok(done(), message);
}
async function type(value: string) {
  const input = sheet()!.querySelector("textarea")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(dom.window.HTMLTextAreaElement.prototype, "value")!.set!.call(
      input,
      value,
    );
    input.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
  });
  return input;
}
async function press(element: HTMLElement, init: KeyboardEventInit) {
  await act(async () => {
    element.dispatchEvent(
      new dom.window.KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init }),
    );
  });
}
const askSentence = (index: number) =>
  document.querySelectorAll<HTMLElement>('[data-ui="ask-sentence"]')[index];

test("readers without an AI service, such as favorites and the web, show no entry", async () => {
  const app = await mount({ enabled: false });
  try {
    assert.equal(document.querySelectorAll('[data-ui^="ask-"]').length, 0);
  } finally {
    await app.close();
  }
});

test("a sentence question streams, keeps context for follow-ups, and returns focus", async () => {
  const app = await mount();
  try {
    assert.equal(document.querySelectorAll('[data-ui="ask-sentence"]').length, 2);
    const opener = askSentence(1);
    await click(opener);
    assert.match(
      sheet()!.querySelector('[data-ui="question-source"]')!.textContent!,
      /about to head out/,
    );
    await click(button(copy.sentencePresets[0]));
    assert.deepEqual(app.asked[0].question, {
      documentId: v7Fixture.id,
      sceneId: v7Fixture.sections[0].id,
      cueIds: ["cue-2"],
      agent: { provider: "openai", modelId: "model" },
      history: [],
      question: copy.sentencePresets[0],
    });
    await app.asked[0].text("**about");
    await app.asked[0].text(" to**");
    assert.equal(
      sheet()!.querySelector('[data-ui="lesson-answer"] strong')?.textContent,
      "about to",
    );
    await app.asked[0].finish({ text: "Final <img src=x> answer", incomplete: false });
    assert.match(sheet()!.textContent!, /Final\s+answer/);
    assert.ok(!sheet()!.querySelector("img"));

    const input = await type("Next?");
    await press(input, { key: "Enter", isComposing: true });
    await press(input, { key: "Enter", shiftKey: true });
    assert.equal(app.asked.length, 1, "input-method confirmation and new lines do not send");
    await press(input, { key: "Enter" });
    assert.equal(input.value, "");
    assert.deepEqual(app.asked[1].question.history, [
      { question: copy.sentencePresets[0], answer: "Final <img src=x> answer" },
    ]);
    await app.asked[1].finish({ text: "Second", incomplete: true });
    assert.ok(sheet()!.textContent!.includes(copy.incomplete));

    await click(button(copy.close));
    await until(() => document.activeElement === opener, "focus returns to the button");
    await click(opener);
    assert.match(sheet()!.textContent!, /Second/, "the conversation stays while reading the scene");
    await click(button(copy.clear));
    assert.equal(sheet()!.querySelectorAll("li").length, 0);
    assert.ok(button(copy.sentencePresets[0]));
  } finally {
    await app.close();
  }
});

test("stopped and failed answers stay out of the context and can be retried", async () => {
  const app = await mount();
  try {
    await click(document.querySelector<HTMLElement>('[data-ui="ask-scene"]')!);
    await click(button(copy.scenePresets[0]));
    assert.deepEqual(app.asked[0].question.cueIds, []);
    await app.asked[0].text("Partial");
    await click(button(copy.stop));
    assert.equal(app.asked[0].cancelled, true);
    assert.ok(sheet()!.textContent!.includes("Partial"));
    assert.ok(sheet()!.textContent!.includes(copy.stopped));
    await click(button(copy.retry));
    assert.equal(sheet()!.querySelectorAll("li").length, 1);
    assert.equal(app.asked[1].question.question, copy.scenePresets[0]);
    assert.deepEqual(app.asked[1].question.history, []);
    await app.asked[1].fail(LESSON_QUESTION_ERRORS.busy);
    assert.ok(sheet()!.textContent!.includes(copy.busy));
    await click(button(copy.retry));
    await app.asked[2].fail("HTTP 429 rate limit");
    assert.ok(sheet()!.querySelector('[data-ui="piFeedback"]'));
    assert.ok(sheet()!.textContent!.includes(copy.scenePresets[0]), "the question is kept");
  } finally {
    await app.close();
  }
});

test("only turns the AI still receives stay below the context marker", async () => {
  const app = await mount();
  try {
    await click(askSentence(0));
    for (let n = 1; n <= 8; n++) {
      await press(await type("Question " + n), { key: "Enter" });
      await app.asked[n - 1].finish({ text: "Answer " + n, incomplete: false });
    }
    assert.equal(app.asked[7].question.history.length, 6);
    assert.equal(app.asked[7].question.history[0].question, "Question 2");
    const marked = [...sheet()!.querySelectorAll("li")].filter(item =>
      item.textContent!.includes(copy.outOfContext),
    );
    assert.equal(marked.length, 1);
    assert.match(marked[0].textContent!, /Question 3/);
  } finally {
    await app.close();
  }
});

test("closing the panel, changing scene and leaving the reader stop the answer", async () => {
  const app = await mount();
  await click(askSentence(0));
  await click(button(copy.sentencePresets[0]));
  await click(button(copy.close));
  assert.equal(app.asked[0].cancelled, true);

  await click(askSentence(0));
  assert.ok(sheet()!.textContent!.includes(copy.stopped));
  await click(button(copy.close));
  await click(button("Next scene"));
  assert.ok(!sheet());
  await click(button("Previous scene"));
  assert.ok(!sheet(), "returning to a scene does not reopen the panel");
  await click(askSentence(0));
  assert.equal(sheet()!.querySelectorAll("li").length, 0, "leaving a scene clears it");
  await click(button(copy.sentencePresets[1]));
  await app.close();
  assert.equal(app.asked[1].cancelled, true);
});

test("without a connected service the panel offers settings instead of sending", async () => {
  const app = await mount({ service: null });
  try {
    await click(askSentence(0));
    assert.equal(sheet()!.querySelector("textarea")!.disabled, true);
    assert.ok(!sheet()!.querySelector('[data-ui="question-presets"]'));
    await click(button(copy.settings));
    assert.equal(app.settings(), 1);
    assert.equal(app.asked.length, 0);
  } finally {
    await app.close();
  }
});

test("every interface language has complete question copy", () => {
  for (const locale of Object.keys(messages) as UiLocale[]) {
    const localized = lessonQuestionCopy(locale);
    assert.deepEqual(Object.keys(localized), Object.keys(copy));
    assert.ok(localized.disclosure.includes("{service}"), locale);
    for (const presets of [localized.sentencePresets, localized.scenePresets])
      assert.equal(presets.length, 3, locale);
  }
});
