import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  CustomGenerationRequestSchema,
  parseHostMessage,
  type CustomGenerationRequest,
  type HostMessage,
  type JobSummary,
} from "@contextual/core";
import { createHostDispatcher } from "../host/dispatcher";
import { CustomJobManager } from "../jobs/custom-manager";
import { JobManager } from "../jobs/manager";
import { planCustomJob } from "../generation/custom-pipeline";
import { FileCustomRepository } from "./custom";
import { createCustomPublication } from "./custom-backup";
import { localStoragePorts } from "./file";
import { completedLesson } from "./test-fixtures";

// Distinct markers show exactly which kind of content survived on disk.
const CONTENT = {
  prompt: "PROMPT-MARKER",
  title: "TITLE-MARKER",
  cue: "CUE-MARKER",
  output: "OUTPUT-MARKER",
};
const DRIVE_URL = "https://drive.google.com/file/d/test/view";

function customRequest(extra: Partial<CustomGenerationRequest> = {}) {
  return CustomGenerationRequestSchema.parse({
    id: randomUUID(),
    kind: "custom",
    source: { platform: "import", title: CONTENT.title },
    agent: { provider: "openai", modelId: "pinned" },
    prompt: CONTENT.prompt,
    context: { title: true, subtitles: true },
    cues: [{ id: "cue", originalText: CONTENT.cue, startMs: 0, endMs: 1000 }],
    ...extra,
  });
}

async function openHost(root: string) {
  const customRoot = join(root, "custom");
  const repository = new FileCustomRepository(customRoot);
  const storage = localStoragePorts(join(root, "standard"));
  const messages: HostMessage[] = [];
  const model = { contextWindow: 16384, maxOutputTokens: 4096 };
  const custom = new CustomJobManager(
    {
      repository,
      resolveModel: async agent => ({ agent, ...model }),
      generate: async (_agent, _prompt, _signal, options) => ({
        text: "# Notes\n\n" + CONTENT.output,
        call: {
          step: options.step,
          provider: "openai",
          modelId: "pinned",
          at: new Date().toISOString(),
        },
      }),
    },
    () => {},
  );
  const handle = createHostDispatcher({
    storage,
    manager: new JobManager({ storage }, () => {}),
    customManager: custom,
    reply: message => messages.push(parseHostMessage(message)),
    hostVersion: "0.1.0",
  });
  const send = async (request: Record<string, unknown>) => {
    messages.length = 0;
    await handle({ id: randomUUID(), ...request });
    return messages.at(-1)!;
  };
  const clear = async (...jobIds: string[]) => {
    const reply = await send({ type: "deleteJobHistory", jobIds });
    assert.ok(reply.type === "jobHistoryDeleted", JSON.stringify(reply));
    return reply;
  };
  /** Save a job in a given state without running it. */
  const saveJob = async (summary: Partial<JobSummary>, hidden = false) => {
    const request = customRequest();
    const job = planCustomJob(request, { agent: request.agent, ...model });
    Object.assign(job.summary, summary);
    if (hidden) job.historyHidden = true;
    await repository.createJob(job);
    return request.id;
  };
  return { customRoot, repository, storage, custom, send, clear, saveJob };
}

/** Every task file under custom-v1, keyed by relative path; documents are separate content. */
async function taskFiles(customRoot: string) {
  const files: Record<string, string> = {};
  for (const folder of ["jobs", "job-records"])
    for (const name of await readdir(join(customRoot, folder)).catch(() => []))
      files[folder + "/" + name] = await readFile(join(customRoot, folder, name), "utf8");
  return files;
}
const assertNoContent = (files: Record<string, string>) => {
  for (const [name, text] of Object.entries(files))
    for (const [kind, marker] of Object.entries(CONTENT))
      assert.ok(!text.includes(marker), name + " still contains the " + kind);
};

async function withRoot(work: (root: string) => Promise<void>) {
  const root = await mkdtemp(join(tmpdir(), "cll-custom-history-"));
  try {
    await work(root);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

test("clearing a completed custom task leaves only its backup record, and its document still backs up", () =>
  withRoot(async root => {
    const host = await openHost(root);
    const { repository, customRoot } = host;
    const request = customRequest({
      previousDocumentId: randomUUID(),
      backup: { enabled: true, accountId: "account" },
    });
    const document = await host.custom.start(request.id, request);
    const jobFile = "jobs/" + request.id + ".json";
    const before = (await taskFiles(customRoot))[jobFile];
    for (const marker of Object.values(CONTENT)) assert.ok(before.includes(marker));
    // A Host killed between writing and renaming leaves a full copy of the task.
    await writeFile(join(customRoot, jobFile + "." + randomUUID() + ".tmp"), before);

    assert.deepEqual((await host.clear(request.id)).deleted, [request.id]);
    const files = await taskFiles(customRoot);
    assert.deepEqual(Object.keys(files), ["job-records/" + request.id + ".json"]);
    assertNoContent(files);
    const record = JSON.parse(files["job-records/" + request.id + ".json"]);
    assert.deepEqual(Object.keys(record).sort(), ["backup", "id", "schemaVersion", "status"]);
    assert.equal(record.backup.accountId, "account");
    assert.equal(record.backup.status, "pending");

    const listed = await host.send({ type: "listJobs" });
    assert.ok(listed.type === "jobs");
    assert.deepEqual(listed.jobs, []);
    assert.deepEqual((await host.clear(request.id)).failed, [], "clearing again is harmless");
    await assert.rejects(
      repository.createJob(
        planCustomJob(request, {
          agent: request.agent,
          contextWindow: 16384,
          maxOutputTokens: 4096,
        }),
      ),
      /already exists/,
    );

    // The document, including its link to the version it was regenerated from, is untouched.
    assert.deepEqual(await repository.getDocument(request.id), document);
    assert.equal(document.previousDocumentId, request.previousDocumentId);
    assert.equal((await host.send({ type: "publishJob", jobId: request.id })).type, "published");

    // The interrupted backup resumes after a restart, then moves to another account.
    const uploads: string[] = [];
    const reopened = new FileCustomRepository(customRoot);
    let offline = false;
    const publication = createCustomPublication(
      reopened,
      () => {},
      async (accountId, doc) => {
        if (offline) throw new Error("Offline");
        assert.equal(doc.markdown, document.markdown);
        uploads.push(accountId);
        return DRIVE_URL;
      },
    );
    await publication.resume(randomUUID());
    assert.deepEqual(uploads, ["account"]);
    const catalog = await host.send({ type: "listCustomDocuments" });
    assert.ok(catalog.type === "customDocuments");
    assert.equal(catalog.documents[0].backup?.status, "backed-up");
    assert.equal(catalog.documents[0].backup?.location, DRIVE_URL);
    assert.equal(await publication.schedule("account"), 0, "unchanged content is not scheduled");
    assert.equal(await publication.schedule("other"), 1);
    offline = true;
    await assert.rejects(publication.backup(request.id, randomUUID()), /Offline/);
    assert.equal((await reopened.getRecord(request.id))?.backup?.status, "failed");
    offline = false;
    await publication.backup(request.id, randomUUID());
    assert.deepEqual(uploads, ["account", "other"]);

    // Backup state also survives deleting the document and restoring it from Drive.
    await reopened.deleteDocument(request.id);
    await reopened.saveDocument(document);
    assert.equal(await publication.schedule("other"), 0);
    const after = await taskFiles(customRoot);
    assert.deepEqual(Object.keys(after), Object.keys(files));
    assertNoContent(after);
  }));

test("a task cleared during its upload still records the finished backup without content", () =>
  withRoot(async root => {
    const host = await openHost(root);
    const request = customRequest({ backup: { enabled: true, accountId: "account" } });
    await host.custom.start(request.id, request);
    const publication = createCustomPublication(
      host.repository,
      () => {},
      async () => {
        assert.deepEqual((await host.clear(request.id)).deleted, [request.id]);
        return DRIVE_URL;
      },
    );
    await publication.backup(request.id, randomUUID());
    assert.equal((await host.repository.getRecord(request.id))?.backup?.status, "backed-up");
    const files = await taskFiles(host.customRoot);
    assert.deepEqual(Object.keys(files), ["job-records/" + request.id + ".json"]);
    assertNoContent(files);
  }));

test("clearing an unfinished custom task removes it entirely, including an output waiting to be saved", () =>
  withRoot(async root => {
    const host = await openHost(root);
    const request = customRequest();
    const save = host.repository.saveDocument.bind(host.repository);
    host.repository.saveDocument = async () => {
      throw new Error("Disk full");
    };
    await assert.rejects(host.custom.start(request.id, request), /Disk full/);
    host.repository.saveDocument = save;
    const cancelled = await host.saveJob({ status: "cancelled" });
    const before = await taskFiles(host.customRoot);
    assert.ok(before["jobs/" + request.id + ".json"].includes(CONTENT.output));

    const result = await host.clear(request.id, cancelled);
    assert.deepEqual(result.deleted, [request.id, cancelled]);
    assert.deepEqual(await taskFiles(host.customRoot), {});
    const resumed = await host.send({ type: "resumeCustom", jobId: request.id });
    assert.equal(resumed.type, "error");
    const duplicates = await host.send({ type: "checkCustomDuplicates", payload: request });
    assert.ok(duplicates.type === "duplicates");
    assert.deepEqual(duplicates.matches, []);
  }));

test("active custom tasks are refused unchanged while the rest of the batch is cleared", () =>
  withRoot(async root => {
    const host = await openHost(root);
    const active = [
      await host.saveJob({ status: "running", ownerPid: process.pid }),
      await host.saveJob({ status: "queued", ownerPid: process.pid }),
      await host.saveJob({ status: "waiting" }),
    ];
    const before = await taskFiles(host.customRoot);
    const ended = await host.saveJob({ status: "failed" });
    const lesson = (await completedLesson(join(root, "standard"))).document.id;

    const result = await host.clear(active[0], ended, active[1], lesson, active[2]);
    assert.deepEqual([...result.deleted].sort(), [ended, lesson].sort());
    assert.deepEqual(
      result.failed.map(item => item.jobId),
      active,
    );
    assert.match(result.failed[0].message, /active custom job/);
    assert.deepEqual(await taskFiles(host.customRoot), before);
    assert.equal(await host.storage.jobs.get(lesson), null);
    assert.equal((await host.clear(active[0])).failed.length, 1);
  }));

test("listing finishes the deletion of tasks an earlier version only hid", () =>
  withRoot(async root => {
    const host = await openHost(root);
    const request = customRequest({ backup: { enabled: true, accountId: "account" } });
    await host.custom.start(request.id, request);
    await host.repository.updateJob(request.id, job => ({ ...job, historyHidden: true }));
    await host.saveJob({ status: "failed" }, true);
    // Hidden while waiting, or interrupted without a living owner: nothing can resume these.
    await host.saveJob({ status: "waiting" }, true);
    await host.saveJob({ status: "running" }, true);
    const running = await host.saveJob({ status: "running", ownerPid: process.pid }, true);
    const visible = await host.saveJob({ status: "failed" });

    const listed = await host.send({ type: "listJobs" });
    assert.ok(listed.type === "jobs");
    assert.deepEqual(
      listed.jobs.map(job => job.id),
      [visible],
    );
    const files = await taskFiles(host.customRoot);
    assert.deepEqual(
      Object.keys(files).sort(),
      [
        "job-records/" + request.id + ".json",
        "jobs/" + running + ".json",
        "jobs/" + visible + ".json",
      ].sort(),
    );
    assertNoContent({ record: files["job-records/" + request.id + ".json"] });
    assert.equal((await host.repository.getRecord(request.id))?.backup?.status, "pending");
    assert.ok(await host.repository.getDocument(request.id));
  }));
