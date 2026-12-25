import assert from "node:assert/strict";
import type { Credential, CredentialStore } from "@earendil-works/pi-ai";
import { endpointCandidates } from "pi-antigravity/src/client/client.js";
import { createPiRuntime, piModels, resolvePiModel } from "../pi";

const [root, phase] = process.argv.slice(2);
const otherAccount = phase === "other-account";
const openai = { provider: "openai", modelId: "" };
const antigravity = { provider: "antigravity", modelId: "" };
const modelId = "fixture-new-chat";
const saved: Record<string, Credential> = {
  openai: { type: "api_key", key: "fixture" },
  antigravity: {
    type: "oauth",
    refresh: otherAccount ? "other-fixture" : "fixture",
    access: "access-fixture",
    expires: Date.now() + 3600_000,
    projectId: "fixture-project",
  },
};
const credentials: CredentialStore = {
  read: async provider => saved[provider],
  list: async () => Object.entries(saved).map(([providerId, c]) => ({ providerId, type: c.type })),
  modify: async () => {
    throw new Error("Unexpected credential update");
  },
  delete: async () => {},
};

let piRequests = 0;
const accountRequests: string[] = [];
globalThis.fetch = async (input, init) => {
  if (phase !== "online" && phase !== "disable-all") throw new Error("Fixture is offline");
  if (init?.method === "HEAD") return new Response(null);
  const url = new URL(String(input));
  if (url.hostname === "pi.dev") {
    assert.equal(url.pathname, "/api/models/providers/openai");
    piRequests++;
    return Response.json(
      {
        models: [{ ...runtime.getModels("openai")[0], id: modelId, name: "New fixture model" }],
      },
      { headers: { "last-modified": "Sat, 01 Jan 2050 00:00:00 GMT", etag: '"fixture"' } },
    );
  }
  assert.equal(url.pathname, "/v1internal:fetchAvailableModels");
  accountRequests.push(url.origin);
  if (phase === "disable-all")
    return Response.json({ models: { "fixture-disabled": { disabled: true } } });
  return Response.json({
    models: {
      "gemini-4-hydrogen-high": { displayName: "Gemini 4 Hydrogen (High)", supportsThinking: true },
      "fixture-raw-chat": { displayName: "Fixture raw chat" },
    },
    agentModelSorts: [{ groups: [{ modelIds: ["gemini-4-hydrogen-high"] }] }],
  });
};
const runtime = await createPiRuntime(root, credentials);
if (phase === "online") {
  assert.ok(!(await piModels(openai, runtime)).models.some(m => m.id === modelId));
  const first = await piModels(openai, runtime, "if-stale");
  assert.deepEqual(
    first.models.map(m => m.id),
    [modelId],
    "a newer full snapshot removes bundled choices",
  );
  assert.equal((await resolvePiModel(openai, runtime)).modelId, modelId);
  await piModels(openai, runtime, "if-stale");
  assert.equal(piRequests, 1);
  await piModels(openai, runtime, "force");
  assert.equal(piRequests, 2);
  const [a, b] = await Promise.all([
    piModels(antigravity, runtime, "force"),
    piModels(antigravity, runtime, "force"),
  ]);
  assert.deepEqual(a, b);
  assert.equal(a.warning, undefined);
  assert.ok(a.models.some(m => m.id === "gemini-4-hydrogen"));
  assert.ok(!a.models.some(m => m.id === "fixture-raw-chat"));
  assert.ok(a.accountModels?.some(m => m.id === "fixture-raw-chat"));
  assert.deepEqual(
    accountRequests.sort(),
    endpointCandidates()
      .map(url => new URL(url).origin)
      .sort(),
  );
} else if (phase === "disable-all" || phase === "restart-empty") {
  const refreshed = await piModels(
    antigravity,
    runtime,
    phase === "disable-all" ? "force" : "if-stale",
  );
  assert.equal(refreshed.warning, undefined);
  assert.deepEqual(refreshed.models, []);
  assert.deepEqual(refreshed.accountModels, []);
} else {
  const cached = await piModels(openai, runtime);
  assert.deepEqual(
    cached.models.map(m => m.id),
    [modelId],
    "removed choices stay removed after restart",
  );
  const offline = await piModels(antigravity, runtime, "force");
  assert.match(offline.warning ?? "", /failed/i);
  assert.equal(
    offline.accountModels?.some(m => m.id === "fixture-raw-chat"),
    !otherAccount,
  );
  assert.equal(
    offline.models.some(m => m.id === "gemini-4-hydrogen"),
    !otherAccount,
  );
  assert.ok(offline.models.every(m => m.availability === "unknown"));
}
