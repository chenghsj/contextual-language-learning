import assert from "node:assert/strict";
import test from "node:test";
import { pointsFixture } from "../test/learning-points-fixture";
import { learningDocumentToMarkdown, sceneQualityConcerns } from "./index";

test("review findings map to the reviewed sentence and are kept in Markdown", () => {
  const { document } = pointsFixture();
  const scene = document.sections[0];
  const [first, second] = scene.cueIds;
  const issue = (path: string, cueId: string, severity: "error" | "warning" = "error") => ({
    severity,
    type: severity === "error" ? ("mistranslation" as const) : ("style" as const),
    path,
    sourceSpans: [{ cueId, start: 0, end: 1 }],
    description: path,
  });
  const clean = learningDocumentToMarkdown(document);
  document.execution!.compactQualityVersion = "compact-source-review-2";
  document.execution!.qualityReports = [
    {
      batchId: "review",
      sceneId: scene.id,
      draftHash: "a".repeat(64),
      reviewed: true,
      repaired: false,
      issues: [
        // The reviewed translation wins over a loosely quoted neighbour.
        issue("/scenes/0/section/translations/1/text", first),
        issue("/scenes/0/points/0/explanation", second),
        issue("/scenes/0/section/context/text", first),
        issue("/scenes/0/points/1/title", "context-only-cue"),
        issue("/scenes/0/section/translations/0/text", first, "warning"),
      ],
    },
  ];
  const concerns = sceneQualityConcerns(document, scene);
  assert.deepEqual(Object.keys(concerns.cues), [scene.translations[1].cueId]);
  assert.equal(concerns.cues[second].length, 2);
  assert.equal(concerns.scene.length, 2);
  assert.equal(concerns.incomplete, false);
  const markdown = learningDocumentToMarkdown(document);
  assert.equal(clean.includes("Possible error"), false);
  assert.equal(markdown.match(/Possible error \(AI review\)/g)?.length, 4);
  assert.deepEqual(sceneQualityConcerns(document, { ...scene, id: crypto.randomUUID() }), {
    incomplete: false,
    scene: [],
    cues: {},
  });
});
