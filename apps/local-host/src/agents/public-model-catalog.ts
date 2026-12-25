import {
  CustomModelIdSchema,
  DiscoveredModelSchema,
  modelCatalogSource,
  type DiscoveredModel,
} from "@contextual/core";

import { mkdir, readFile, stat } from "node:fs/promises";
import { dirname } from "node:path";
import { atomicWrite } from "../platform/atomic-file";

const CATALOG_URL = "https://models.dev/api.json";
const MAX_BYTES = 16 * 1024 * 1024;
const CACHE_MS = 60 * 60_000;
type Catalog = Record<string, unknown>;
type ProviderDirectory = { models: DiscoveredModel[]; retired: Set<string> };
const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** This catalog supplies names and opaque service IDs, never credentials or inference capabilities. */
export function createPublicModelCatalog(
  fetcher: typeof fetch = (...args) => fetch(...args),
  cachePath?: string,
) {
  let cached: { data: Catalog; at: number } | undefined;
  let pending: Promise<Catalog> | undefined;
  let restored: Promise<void> | undefined;
  const directories = new WeakMap<object, ProviderDirectory>();
  async function restore() {
    if (!cachePath) return;
    try {
      const { size, mtimeMs } = await stat(cachePath);
      if (size > MAX_BYTES) return;
      const data: unknown = JSON.parse(await readFile(cachePath, "utf8"));
      if (record(data)) cached = { data, at: mtimeMs };
    } catch {
      // A missing or damaged directory snapshot can be downloaded again.
    }
  }
  async function download(): Promise<Catalog> {
    const response = await fetcher(CATALOG_URL, { signal: AbortSignal.timeout(15_000) });
    if (!response.ok || !response.body) throw new Error("The model directory is unavailable.");
    const reader = response.body.getReader();
    let size = 0;
    const parts: Uint8Array[] = [];
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_BYTES) throw new Error("The model directory is too large.");
        parts.push(value);
      }
    } finally {
      await reader.cancel().catch(() => {});
    }
    const data: unknown = JSON.parse(Buffer.concat(parts).toString("utf8"));
    if (!record(data)) throw new Error("The model directory returned invalid data.");
    cached = { data, at: Date.now() };
    if (cachePath) {
      await mkdir(dirname(cachePath), { recursive: true, mode: 0o700 });
      await atomicWrite(cachePath, JSON.stringify(data));
    }
    return data;
  }
  async function discover(provider: string, force = false): Promise<DiscoveredModel[]> {
    const directoryId = modelCatalogSource(provider)?.directoryId;
    if (!directoryId) return [];
    await (restored ??= restore());
    let data: Catalog;
    if (!force && cached && Date.now() - cached.at < CACHE_MS) data = cached.data;
    else {
      pending ??= download().finally(() => {
        pending = undefined;
      });
      try {
        data = await pending;
      } catch (error) {
        if (force || !cached) throw error;
        data = cached.data;
      }
    }
    return providerDirectory(data, provider).models;
  }
  function providerDirectory(data: Catalog | undefined, provider: string): ProviderDirectory {
    const directory = data?.[modelCatalogSource(provider)?.directoryId ?? ""];
    if (!record(directory) || !record(directory.models)) return { models: [], retired: new Set() };
    const previous = directories.get(directory.models);
    if (previous) return previous;
    const models: DiscoveredModel[] = [];
    const retired = new Set<string>();
    for (const [id, entry] of Object.entries(directory.models)) {
      if (!record(entry) || (entry.id !== undefined && entry.id !== id)) continue;
      if (entry.status === "deprecated" || entry.disabled === true) {
        if (CustomModelIdSchema.safeParse(id).success) retired.add(id);
        continue;
      }
      // Match Pi's chat catalog policy. Embeddings and realtime/audio endpoints
      // can advertise text modalities too, but cannot use the text chat transport.
      if (entry.tool_call !== true) continue;
      if (
        !record(entry.modalities) ||
        !Array.isArray(entry.modalities.input) ||
        !Array.isArray(entry.modalities.output) ||
        !entry.modalities.input.includes("text") ||
        entry.modalities.output.length !== 1 ||
        entry.modalities.output[0] !== "text"
      )
        continue;
      const parsed = DiscoveredModelSchema.safeParse({ id, label: entry.name ?? id });
      if (parsed.success) models.push(parsed.data);
    }
    models.sort((a, b) => a.label.localeCompare(b.label) || a.id.localeCompare(b.id));
    const snapshot = { models: models.slice(0, 500), retired };
    directories.set(directory.models, snapshot);
    return snapshot;
  }
  return Object.assign(discover, {
    async cached(provider: string) {
      await (restored ??= restore());
      return providerDirectory(cached?.data, provider);
    },
  });
}
