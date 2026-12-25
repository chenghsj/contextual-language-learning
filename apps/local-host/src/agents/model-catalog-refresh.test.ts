import assert from "node:assert/strict";
import { createModelStore } from "./model-store";
import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import test from "node:test";
import { createPiRuntime, generatePiText, piModels, resolvePiModel } from "./pi";
import type { CredentialStore } from "@earendil-works/pi-ai";

test("Pi and Antigravity refresh, share one account lookup, and restore the right catalog after Host restart", async () => {
  const root = await mkdtemp(join(tmpdir(), "cll-model-refresh-"));
  const fixture = fileURLToPath(
    new URL("./test-fixtures/model-catalog-process.ts", import.meta.url),
  );
  try {
    for (const phase of ["online", "offline", "other-account", "disable-all", "restart-empty"]) {
      await promisify(execFile)(process.execPath, ["--import", "tsx", fixture, root, phase]);
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("OpenRouter OAuth accounts with empty refresh tokens keep separate catalogs, including in-flight writes", async () => {
  const root = await mkdtemp(join(tmpdir(), "cll-account-models-"));
  try {
    let access = "first-account";
    const store = createModelStore(root, {
      read: async () => ({ type: "oauth", access, refresh: "", expires: Number.MAX_SAFE_INTEGER }),
      list: async () => [],
      modify: async () => undefined,
      delete: async () => {},
    });
    const signal = new AbortController().signal;
    assert.equal(await store.read("openrouter", { signal }), undefined);
    access = "second-account";
    await store.write("openrouter", { models: [], checkedAt: 1 }, { signal });
    assert.equal(await store.read("openrouter"), undefined);
    access = "first-account";
    assert.equal((await store.read("openrouter"))?.checkedAt, 1);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("public retirement applies to SDK and saved IDs on the same provider route and survives an offline restart", async t => {
  const root = await mkdtemp(join(tmpdir(), "cll-retired-models-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const credentials: CredentialStore = {
    read: async id =>
      ["openai", "anthropic"].includes(id) ? { type: "api_key", key: "fixture" } : undefined,
    list: async () => ["openai", "anthropic"].map(providerId => ({ providerId, type: "api_key" })),
    modify: async () => undefined,
    delete: async () => {},
  };
  const modelId = "same-id";
  const available = "old-but-served";
  const raw = (id: string) => ({
    id,
    name: id,
    tool_call: true,
    modalities: { input: ["text"], output: ["text"] },
  });
  let retired = true,
    offline = false,
    empty = false;
  const runtime = await createPiRuntime(root, credentials);
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL) => {
    if (offline) throw new Error("offline");
    const url = new URL(String(input));
    if (url.hostname === "models.dev")
      return Response.json({
        openai: {
          models: {
            [modelId]: { ...raw(modelId), ...(retired ? { status: "deprecated" } : {}) },
            [available]: raw(available),
            extra: raw("extra"),
          },
        },
        anthropic: { models: { [modelId]: raw(modelId) } },
      });
    assert.equal(url.hostname, "pi.dev", "no inference requests");
    const provider = url.pathname.split("/").at(-1)!;
    const template = runtime.getModels(provider)[0];
    return Response.json(
      { models: empty ? [] : [modelId, available].map(id => ({ ...template, id, name: id })) },
      {
        headers: { "last-modified": "Sat, 01 Jan 2050 00:00:00 GMT" },
      },
    );
  });
  const openai = { provider: "openai", modelId };
  const first = await piModels(openai, runtime, "force", true);
  assert.deepEqual(
    first.models.filter(m => !m.disabled).map(m => m.id),
    [available],
  );
  assert.equal(first.models.find(m => m.id === modelId)?.disabled, true);
  assert.deepEqual(
    first.publicDirectory?.models.map(m => m.id),
    ["extra", available],
  );
  const second = await piModels({ provider: "anthropic", modelId }, runtime, "force", true);
  assert.ok(second.models.some(m => m.id === modelId && !m.disabled));
  assert.equal((await resolvePiModel({ ...openai, modelId: "" }, runtime)).modelId, available);
  const manual = { ...openai, customModel: true };
  await assert.rejects(resolvePiModel(manual, runtime), /selected model is unavailable/);
  await assert.rejects(
    generatePiText(manual, "test", new AbortController().signal, { runtime }),
    /selected model is unavailable/,
  );
  offline = true;
  const restarted = await createPiRuntime(root, credentials);
  const cached = await piModels(openai, restarted, undefined, true);
  assert.deepEqual(cached.models, first.models);
  assert.deepEqual(cached.publicDirectory, first.publicDirectory);
  const disconnected = await createPiRuntime(root, {
    ...credentials,
    read: async () => undefined,
    list: async () => [],
  });
  const none = await piModels({ provider: "openai", modelId: "" }, disconnected, undefined, true);
  assert.deepEqual(none.models, [], "a disconnected provider lists no models or denials");
  assert.equal(none.publicDirectory, undefined);
  const subscription = await createPiRuntime(root, {
    ...credentials,
    list: async () => [{ providerId: "openai", type: "oauth" }],
    read: async provider =>
      provider === "openai"
        ? { type: "oauth", access: "fixture", refresh: "fixture", expires: Date.now() + 3_600_000 }
        : undefined,
  });
  const chatgpt = await piModels(openai, subscription, undefined, true);
  assert.equal(
    chatgpt.publicDirectory,
    undefined,
    "the API directory does not apply to ChatGPT OAuth",
  );
  assert.ok(chatgpt.models.some(m => m.id === modelId && !m.disabled));
  offline = false;
  retired = false;
  const restored = await piModels(openai, runtime, "force", true);
  assert.ok(
    restored.models.some(m => m.id === modelId && !m.disabled),
    "relisting clears the denial",
  );
  empty = true;
  const cleared = await piModels(openai, runtime, "force", true);
  assert.deepEqual(cleared.models, [], "an explicitly empty newer Pi snapshot stays empty");
});
