import { createHash } from "node:crypto";
import { mkdir, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import type { CredentialStore, ModelsStore, ModelsStoreEntry } from "@earendil-works/pi-ai";
import { atomicWrite } from "../platform/atomic-file";

/** Pi calls read before publish using the same per-provider refresh signal. */
export function createModelStore(root: string, credentials: CredentialStore): ModelsStore {
  const folder = join(root, "model-catalogs");
  const paths = new WeakMap<AbortSignal, string | null>();
  async function fileFor(provider: string, signal?: AbortSignal) {
    signal?.throwIfAborted();
    if (signal && paths.has(signal)) return paths.get(signal);
    let scope = "";
    if (provider === "antigravity" || provider === "openrouter" || provider === "radius") {
      const credential = await credentials.read(provider, { signal });
      if (!credential) {
        if (signal) paths.set(signal, null);
        return null;
      }
      // Bind a pending publication to the account that started it, even after a new login.
      const identity =
        credential.type === "oauth"
          ? [
              credential.type,
              credential.email || credential.refresh || credential.access,
              credential.projectId,
            ]
          : [credential.type, credential.key, credential.env];
      scope = "-" + createHash("sha256").update(JSON.stringify(identity)).digest("hex");
    }
    const path = join(folder, encodeURIComponent(provider) + scope + ".json");
    if (signal) paths.set(signal, path);
    return path;
  }
  return {
    async read(provider, { signal } = {}) {
      const path = await fileFor(provider, signal);
      if (!path) return undefined;
      try {
        const entry: ModelsStoreEntry = JSON.parse(
          await readFile(path, { encoding: "utf8", signal }),
        );
        if (Array.isArray(entry?.models)) return entry;
      } catch (error) {
        if (!(error instanceof SyntaxError) && (error as NodeJS.ErrnoException).code !== "ENOENT")
          throw error;
      }
      return undefined;
    },
    async write(provider, entry, { signal } = {}) {
      const path = await fileFor(provider, signal);
      if (!path) return;
      await mkdir(folder, { recursive: true, mode: 0o700 });
      await atomicWrite(path, JSON.stringify(entry), signal);
    },
    async delete(provider, { signal } = {}) {
      const path = await fileFor(provider, signal);
      if (path) await rm(path, { force: true });
    },
  };
}
