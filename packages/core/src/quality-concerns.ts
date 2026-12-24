import type { LearningDocument, LearningSceneV7 } from "./schema";
import type { QualityIssue } from "./quality";

export type QualityConcern = Pick<QualityIssue, "type" | "description">;
export type SceneQualityConcerns = {
  /** The source review ran but could not be completed, so silence proves nothing here. */
  incomplete: boolean;
  /** Concerns about the title, context or anything not tied to one of this scene's subtitles. */
  scene: QualityConcern[];
  cues: Record<string, QualityConcern[]>;
};
type ReviewedDocument = {
  execution?: Pick<
    NonNullable<LearningDocument["execution"]>,
    "compactQualityVersion" | "qualityReports"
  > & {
    /** Findings already located when the scene was saved as a favorite. */
    qualityConcerns?: SceneQualityConcerns;
  };
};

/** Locate unresolved source-review errors beside the sentences they affect. Display only. */
export function sceneQualityConcerns(
  document: ReviewedDocument,
  scene: LearningSceneV7,
): SceneQualityConcerns {
  if (document.execution?.qualityConcerns) return document.execution.qualityConcerns;
  const result: SceneQualityConcerns = { incomplete: false, scene: [], cues: {} };
  // Retired batch reviews used the same field with different paths and meaning.
  if (!document.execution?.compactQualityVersion) return result;
  for (const report of document.execution.qualityReports ?? []) {
    if (report.sceneId !== scene.id) continue;
    if (!report.reviewed) result.incomplete = true;
    for (const { severity, type, path, sourceSpans, description } of report.issues) {
      if (severity !== "error") continue;
      const concern = { type, description };
      const ids = affectedCues(scene, path, sourceSpans);
      if (!ids.length) result.scene.push(concern);
      for (const id of ids) (result.cues[id] ??= []).push(concern);
    }
  }
  return result;
}

function affectedCues(
  scene: LearningSceneV7,
  path: string,
  sourceSpans: QualityIssue["sourceSpans"],
): string[] {
  const field = /^\/scenes\/\d+\/section\/([A-Za-z]+)(?:\/(\d+))?/.exec(path);
  if (field?.[1] === "title" || field?.[1] === "context") return [];
  // The reviewed field is firmer evidence than the quotation chosen by the reviewer.
  if (field?.[1] === "translations") {
    const translation = scene.translations[Number(field[2])];
    if (translation) return [translation.cueId];
  }
  const cited = scene.cueIds.filter(id => sourceSpans.some(span => span.cueId === id));
  if (field?.[1] === "utterances") {
    const own = scene.utterances[Number(field[2])]?.cueIds ?? [];
    const both = cited.filter(id => own.includes(id));
    return both.length ? both : own;
  }
  return cited;
}
