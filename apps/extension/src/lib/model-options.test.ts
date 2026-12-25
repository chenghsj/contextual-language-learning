import test from "node:test";
import assert from "node:assert/strict";
import { searchableModelOptions } from "./model-options";
import { filterSearchableOptions } from "./searchable-options";

test("search choices preserve SDK capabilities/denials and exclude known effort aliases", () => {
  const sdk = [
    { id: "known", label: "Known model", thinkingLevels: ["high" as const] },
    { id: "denied", label: "Denied", disabled: true },
  ];
  const result = searchableModelOptions(
    sdk,
    [
      { id: "known-high", label: "Known (High)", catalogId: "known" },
      { id: "denied", label: "Denied copy" },
      { id: "future", label: "Future model" },
    ],
    [],
  );
  assert.deepEqual(
    result.map(model => model.id),
    ["known", "denied", "future"],
  );
  assert.deepEqual(result[0], sdk[0]);
  assert.equal(result[1].disabled, true);
  assert.equal(result[2].custom, true);
  assert.deepEqual(result[2].thinkingLevels, ["off"]);
  assert.equal(result[2].availability, "unknown");
});

test("saved IDs regain human names without registering them or inferring capabilities", () => {
  const result = searchableModelOptions(
    [{ id: "future", label: "future", custom: true }],
    [{ id: "future", label: "Future model" }],
    ["future", "manual"],
  );
  assert.deepEqual(
    result.map(model => model.label),
    ["Future model", "manual"],
  );
  assert.equal(result[0].custom, true);
});

test("identically named snapshots remain distinguishable while searching by name", () => {
  const result = searchableModelOptions(
    [{ id: "version-a", label: "Same model" }],
    [{ id: "version-b", label: "Same model" }],
    [],
  );
  assert.deepEqual(
    result.map(model => model.label),
    ["Same model (version-a)", "Same model (version-b)"],
  );
});

test("OpenAI pickers keep the base and latest eligible models of each featured family visible", () => {
  const models = [
    "chat-latest",
    "gpt-5.9",
    "gpt-6-astra",
    "gpt-5-astra",
    "gpt-6-sol",
    "gpt-6-luna",
    "gpt-6.9-sol",
    "gpt-6.10-astra",
    "gpt-6.10-sol",
    "gpt-6.1-terra",
    "gpt-6.10-sol-2026-11-01",
    "gpt-7-codex",
    "gpt-7.1-astra-healthcare",
    "gpt-7-cyber",
  ].map(id => ({ id, label: id }));
  const catalog = [
    ...models,
    { id: "gpt-8", label: "Retired", disabled: true },
    { id: "gpt-6-terra", label: "Unavailable base", disabled: true },
  ];
  for (const provider of ["openai", "openai-codex"]) {
    const options = searchableModelOptions(
      catalog,
      [{ id: "gpt-9", label: "Public only" }],
      ["gpt-10"],
      provider,
    );
    assert.deepEqual(
      options.filter(model => !model.searchOnly).map(model => model.id),
      ["gpt-6.10-astra", "gpt-6.10-sol", "gpt-6.1-terra", "gpt-6-luna", "gpt-6-astra", "gpt-6-sol"],
    );
    const older = options.find(model => model.id === "gpt-6.9-sol");
    assert.ok(older?.searchOnly);
    assert.ok(!older.custom);
    assert.equal(options.find(model => model.id === "gpt-8")?.disabled, true);
    assert.equal(options.length, catalog.length + 2);
    const picker = options.map(model => ({
      value: model.id,
      label: model.label,
      searchOnly: model.searchOnly,
    }));
    assert.equal(filterSearchableOptions(picker, "  ").length, 6);
    assert.deepEqual(
      filterSearchableOptions(picker, "6.9-sol").map(option => option.value),
      ["gpt-6.9-sol"],
    );
  }
  assert.ok(searchableModelOptions(models, [], [], "google").every(model => !model.searchOnly));
});

test("OpenAI limits both unfamiliar catalogs and releases with many new variants to four default choices", () => {
  for (const prefix of ["vendor/", "gpt-9.1-"]) {
    const models = ["alpha", "beta", "gamma", "delta", "epsilon"].map(name => ({
      id: prefix + name,
      label: name,
    }));
    const options = searchableModelOptions(models, [], [], "openai");
    assert.deepEqual(
      options.filter(model => !model.searchOnly).map(model => model.id),
      models.slice(0, 4).map(model => model.id),
    );
    assert.equal(options[4].searchOnly, true);
  }
});
