import type { AgentModel, DiscoveredModel } from "@contextual/core";

// These are task-specific or prerelease routes. They remain available through search.
const specializedOpenAiRoutes = new Set(["codex", "cyber", "healthcare", "preview"]);
const openAiFamilyLimit = 4;

function defaultOpenAiModelIds(models: AgentModel[]): Set<string> {
  const available = models.filter(model => !model.disabled && !model.custom);
  const versions = available.flatMap(({ id }) => {
    const match = /^gpt-(\d+)(?:\.(\d+))?(?:-([a-z]+))?$/.exec(id);
    if (!match) return [];
    const variant = match[3] ?? "";
    if (specializedOpenAiRoutes.has(variant)) return [];
    return [
      {
        id,
        major: Number(match[1]),
        minor: Number(match[2] ?? 0),
        isBase: match[2] === undefined,
        variant,
      },
    ];
  });
  versions.sort((a, b) => b.major - a.major || b.minor - a.minor);
  // Preserve the provider's order for catalogs without versioned GPT models.
  if (!versions.length)
    return new Set(available.slice(0, openAiFamilyLimit).map(model => model.id));
  const newestMajor = versions[0].major;
  const variants = new Map<string, string>();
  for (const model of versions) {
    if (model.major !== newestMajor || variants.size === openAiFamilyLimit) break;
    if (!variants.has(model.variant)) variants.set(model.variant, model.id);
  }
  const featured = new Set(variants.values());
  for (const model of versions) {
    if (model.major === newestMajor && model.isBase && variants.has(model.variant))
      featured.add(model.id);
  }
  return featured;
}

/** Keep SDK capabilities authoritative; directory-only choices require an explicit custom selection. */
export function searchableModelOptions(
  models: AgentModel[],
  directory: DiscoveredModel[],
  customIds: string[],
  provider?: string,
): (AgentModel & { searchOnly?: boolean })[] {
  const options = new Map<string, AgentModel>();
  const names = new Map(directory.map(model => [model.id, model.label]));
  for (const model of models)
    options.set(model.id, {
      ...model,
      label: model.custom ? (names.get(model.id) ?? model.label) : model.label,
    });
  for (const model of directory) {
    if (options.has(model.id) || (model.catalogId && options.has(model.catalogId))) continue;
    options.set(model.id, {
      id: model.id,
      label: model.label,
      custom: true,
      thinkingLevels: ["off"],
      availability: "unknown",
    });
  }
  for (const id of customIds)
    if (!options.has(id))
      options.set(id, {
        id,
        label: names.get(id) ?? id,
        custom: true,
        thinkingLevels: ["off"],
        availability: "unknown",
      });
  const featured =
    provider === "openai" || provider === "openai-codex"
      ? defaultOpenAiModelIds(models)
      : undefined;
  const result = featured
    ? [
        ...Array.from(featured, id => options.get(id)!),
        ...Array.from(options.values()).filter(model => !featured.has(model.id)),
      ]
    : [...options.values()];
  const labels = new Map<string, number>();
  for (const model of result) labels.set(model.label, (labels.get(model.label) ?? 0) + 1);
  return result.map(model => ({
    ...model,
    label: (labels.get(model.label) ?? 0) > 1 ? `${model.label} (${model.id})` : model.label,
    ...(model.custom || (featured && !featured.has(model.id)) ? { searchOnly: true } : {}),
  }));
}
