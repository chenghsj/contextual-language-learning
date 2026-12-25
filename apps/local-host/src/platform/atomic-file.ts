import { randomUUID } from "node:crypto";
import { rename, rm, writeFile } from "node:fs/promises";

export async function atomicWrite(
  path: string,
  content: string,
  signal?: AbortSignal,
): Promise<void> {
  const tmp = path + "." + randomUUID() + ".tmp";
  try {
    await writeFile(tmp, content, { mode: 0o600, flag: "wx", signal });
    signal?.throwIfAborted();
    await rename(tmp, path);
  } finally {
    await rm(tmp, { force: true }).catch(() => undefined);
  }
}
