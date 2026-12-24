import type { GenerationRequest } from "@contextual/core";
import { initialLearningPointsBudget, learningPointsPrompts } from "./learning-points-prompts";
import type { PipelineDependencies, ResolvedCapacity } from "./pipeline";

/** Characters-per-token averages undercount scripts whose characters each cost about one token. */
function cautiousTokens(text: string): number {
  const wide = text.match(/[^\u0000-\u024f]/gu)?.length ?? 0;
  return Math.ceil((text.length - wide) / 3) + wide;
}

/**
 * The reviewed recipe teaches a whole scene per response, then sends every selected scene
 * back for source review. It cannot split work like the batch pipeline, so smaller models and
 * transcripts that would overflow selection keep that pipeline instead of failing midway.
 */
export function supportsReviewedGeneration(
  request: GenerationRequest,
  model: ResolvedCapacity,
): boolean {
  if (model.contextWindow < 100_000 || model.maxOutputTokens < 16_000) return false;
  const prompts = learningPointsPrompts();
  const budget = initialLearningPointsBudget(model, model.thinkingLevel);
  // Selection shares one source table: the worst case is every cue becoming a candidate.
  // Leave room for the system prompt and the candidate list.
  const selection = prompts.compactSelectionPrompt(
    request,
    [
      {
        id: "all",
        dialogueCueIds: request.cues.map(c => c.id),
        contextCueIds: [],
        learningValue: "",
      },
    ],
    budget.output,
    true,
  );
  return cautiousTokens(prompts.system + selection) <= budget.input * 0.85;
}

/** Every capable model gets the source review. */
export const acceptedGenerationPolicy = {
  generationStrategy: "compact-scenes-1",
  compactRequestFilter: supportsReviewedGeneration,
  // Lighter discovery/selection was live-accepted only for this model. Others keep their own
  // resolved level, which also avoids requesting a level that the model does not offer.
  compactAutomaticReasoning: "low",
  compactAutomaticSelectionReasoning: "low",
  compactLightReasoningFilter: agent =>
    agent.provider === "antigravity" && agent.modelId === "gemini-3.8-flash",
} satisfies Pick<
  PipelineDependencies,
  | "generationStrategy"
  | "compactRequestFilter"
  | "compactAutomaticReasoning"
  | "compactAutomaticSelectionReasoning"
  | "compactLightReasoningFilter"
>;
