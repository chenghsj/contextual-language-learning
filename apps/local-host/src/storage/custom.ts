import { createHash, randomUUID } from "node:crypto";
import { mkdir, open, readFile, readdir, rename, rm } from "node:fs/promises";
import { defaultDocumentsFolder } from "../platform/paths";
import { join } from "node:path";
import { z } from "zod";
import {
  CustomDocumentSchema,
  CustomJobSnapshotSchema,
  JobSummarySchema,
  type CustomDocument,
  type CustomJobSnapshot,
  type JobSummary,
} from "@contextual/core";
import {
  UnreadableFileError,
  isIoError,
  skipUnreadable,
  type UnreadableHandler,
} from "./unreadable";

export const customStorageRoot = () => join(defaultDocumentsFolder(), "custom-v1");
const safeId = (id: string) => {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))
    throw new Error("Invalid custom repository ID");
  return id;
};
export const contentHash = (text: string) => createHash("sha256").update(text).digest("hex");
async function atomic(path: string, content: string) {
  const temporary = path + "." + randomUUID() + ".tmp";
  try {
    const file = await open(temporary, "wx", 0o600);
    try {
      await file.writeFile(content, "utf8");
      await file.sync();
    } finally {
      await file.close();
    }
    await rename(temporary, path);
  } finally {
    await rm(temporary, { force: true }).catch(() => {});
  }
}
async function missing<T>(read: () => Promise<T>): Promise<T | null> {
  try {
    return await read();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    if (isIoError(error)) throw error;
    throw new UnreadableFileError(error instanceof Error ? error.message : String(error));
  }
}

/**
 * All that survives clearing a completed task: what backups need to continue for its document.
 * Never add source, prompt, output, title or error text from generation here.
 */
export const CustomJobRecordSchema = z.object({
  schemaVersion: z.literal("custom-record-1"),
  id: JobSummarySchema.shape.id,
  status: JobSummarySchema.shape.status,
  backup: JobSummarySchema.shape.backup,
});
export type CustomJobRecord = z.infer<typeof CustomJobRecordSchema>;
type Backup = NonNullable<JobSummary["backup"]>;
const recordOf = (job: CustomJobSnapshot): CustomJobRecord =>
  CustomJobRecordSchema.parse({ ...job.summary, schemaVersion: "custom-record-1" });

export interface CustomRepository {
  getJob(id: string): Promise<CustomJobSnapshot | null>;
  createJob(job: CustomJobSnapshot): Promise<void>;
  updateJob(
    id: string,
    change: (job: CustomJobSnapshot) => CustomJobSnapshot,
  ): Promise<CustomJobSnapshot>;
  listJobs(onUnreadable?: UnreadableHandler): Promise<CustomJobSnapshot[]>;
  /** Backup state of a saved job, or of the record left after its history was cleared. */
  getRecord(id: string): Promise<CustomJobRecord | null>;
  listRecords(onUnreadable?: UnreadableHandler): Promise<CustomJobRecord[]>;
  updateBackup(id: string, change: (current: Backup | undefined) => Backup): Promise<void>;
  /** Shown only in the task list, so a cleared task has nothing to update. */
  setPublication(id: string, publication: JobSummary["publication"]): Promise<void>;
  /** Remove an ended job's prompt, source and outputs from disk. */
  deleteHistory(id: string): Promise<void>;
  getDocument(id: string): Promise<CustomDocument | null>;
  listDocuments(onUnreadable?: UnreadableHandler): Promise<CustomDocument[]>;
  saveDocument(document: CustomDocument): Promise<void>;
  renameDocument(id: string, title: string): Promise<void>;
  deleteDocument(id: string): Promise<void>;
}
/** Independent custom-v1 repository. Metadata commits only after the Markdown is durable. */
export class FileCustomRepository implements CustomRepository {
  private locks = new Map<string, Promise<void>>();
  constructor(readonly root = customStorageRoot()) {}
  private jobPath(id: string) {
    return join(this.root, "jobs", safeId(id) + ".json");
  }
  private recordPath(id: string) {
    return join(this.root, "job-records", safeId(id) + ".json");
  }
  private documentPath(id: string) {
    return join(this.root, "documents", safeId(id));
  }
  private async lock<T>(id: string, work: () => Promise<T>): Promise<T> {
    const prior = this.locks.get(id) ?? Promise.resolve();
    let release!: () => void;
    const pending = new Promise<void>(resolve => {
      release = resolve;
    });
    const queued = prior.catch(() => {}).then(() => pending);
    this.locks.set(id, queued);
    await prior.catch(() => {});
    try {
      return await work();
    } finally {
      release();
      if (this.locks.get(id) === queued) this.locks.delete(id);
    }
  }
  async getJob(id: string) {
    return missing(async () =>
      CustomJobSnapshotSchema.parse(JSON.parse(await readFile(this.jobPath(id), "utf8"))),
    );
  }
  async createJob(job: CustomJobSnapshot) {
    await this.lock("job:" + job.summary.id, async () => {
      const parsed = CustomJobSnapshotSchema.parse(job);
      await mkdir(join(this.root, "jobs"), { recursive: true, mode: 0o700 });
      if (await this.getRecord(parsed.summary.id)) throw new Error("Custom job already exists");
      await atomic(this.jobPath(parsed.summary.id), JSON.stringify(parsed, null, 2));
    });
  }
  async updateJob(id: string, change: (job: CustomJobSnapshot) => CustomJobSnapshot) {
    return this.lock("job:" + id, async () => {
      const current = await this.getJob(id);
      if (!current) throw new Error("Custom job not found");
      const next = CustomJobSnapshotSchema.parse(change(current));
      if (next.summary.id !== id) throw new Error("Custom job identity cannot change");
      await atomic(this.jobPath(id), JSON.stringify(next, null, 2));
      return next;
    });
  }
  async listJobs(onUnreadable?: UnreadableHandler) {
    await mkdir(join(this.root, "jobs"), { recursive: true, mode: 0o700 });
    const names = (await readdir(join(this.root, "jobs"))).filter(name =>
      /^[a-f0-9-]{36}\.json$/i.test(name),
    );
    const jobs = await Promise.all(
      names.map(name => {
        const id = name.slice(0, -5);
        return skipUnreadable(id, () => this.getJob(id), onUnreadable);
      }),
    );
    return jobs
      .filter((job): job is CustomJobSnapshot => job !== null)
      .sort((a, b) => b.summary.updatedAt.localeCompare(a.summary.updatedAt));
  }
  async getRecord(id: string) {
    const job = await this.getJob(id);
    if (job) return recordOf(job);
    return missing(async () => {
      const record = CustomJobRecordSchema.parse(
        JSON.parse(await readFile(this.recordPath(id), "utf8")),
      );
      if (record.id !== id) throw new Error("Custom job record identity mismatch");
      return record;
    });
  }
  async listRecords(onUnreadable?: UnreadableHandler) {
    const known = new Set<string>();
    // Jobs first: one cleared meanwhile is then still found through its record.
    const jobs = await this.listJobs(id => {
      known.add(id);
      onUnreadable?.(id);
    });
    const records = jobs.map(recordOf);
    for (const record of records) known.add(record.id);
    const names = (await missing(() => readdir(join(this.root, "job-records")))) ?? [];
    for (const name of names) {
      const id = name.slice(0, -5);
      if (!/^[a-f0-9-]{36}\.json$/i.test(name) || known.has(id)) continue;
      const record = await skipUnreadable(id, () => this.getRecord(id), onUnreadable);
      if (record) records.push(record);
    }
    return records;
  }
  async updateBackup(id: string, change: (current: Backup | undefined) => Backup) {
    await this.lock("job:" + id, async () => {
      const job = await this.getJob(id);
      if (job) {
        const summary = { ...job.summary, backup: change(job.summary.backup) };
        await atomic(
          this.jobPath(id),
          JSON.stringify(CustomJobSnapshotSchema.parse({ ...job, summary }), null, 2),
        );
        return;
      }
      const record = await this.getRecord(id);
      if (!record) throw new Error("Custom job not found");
      const next = CustomJobRecordSchema.parse({ ...record, backup: change(record.backup) });
      await atomic(this.recordPath(id), JSON.stringify(next, null, 2));
    });
  }
  async setPublication(id: string, publication: JobSummary["publication"]) {
    await this.lock("job:" + id, async () => {
      const job = await this.getJob(id);
      if (!job) return;
      const next = CustomJobSnapshotSchema.parse({
        ...job,
        summary: { ...job.summary, publication },
      });
      await atomic(this.jobPath(id), JSON.stringify(next, null, 2));
    });
  }
  async deleteHistory(id: string) {
    await this.lock("job:" + id, async () => {
      const job = await this.getJob(id);
      if (!job) return;
      const { status } = job.summary;
      if (["running", "queued"].includes(status))
        throw new Error("Cannot clear an active custom job");
      // Earlier versions could hide a waiting job; the user already asked to clear that one.
      if (status === "waiting" && !job.historyHidden)
        throw new Error("Only ended jobs can be cleared");
      // Commit the record first, so an interruption leaves the whole job and can be retried.
      if (status === "completed") {
        await mkdir(join(this.root, "job-records"), { recursive: true, mode: 0o700 });
        await atomic(this.recordPath(id), JSON.stringify(recordOf(job), null, 2));
      }
      // A crash during a write can leave a complete temporary copy beside the job.
      const jobs = join(this.root, "jobs");
      for (const name of await readdir(jobs))
        if (name.startsWith(id + ".json.") && name.endsWith(".tmp"))
          await rm(join(jobs, name), { force: true });
      await rm(this.jobPath(id), { force: true });
    });
  }
  async getDocument(id: string) {
    return missing(async () => {
      const folder = this.documentPath(id);
      const metadata = JSON.parse(await readFile(join(folder, "metadata.json"), "utf8"));
      const markdown = await readFile(join(folder, "content.md"), "utf8");
      if (metadata.markdownHash !== contentHash(markdown))
        throw new Error("Custom Markdown does not match committed metadata");
      return CustomDocumentSchema.parse({ ...metadata, markdown });
    });
  }
  async listDocuments(onUnreadable?: UnreadableHandler) {
    await mkdir(join(this.root, "documents"), { recursive: true, mode: 0o700 });
    const ids = (await readdir(join(this.root, "documents"))).filter(id =>
      /^[a-f0-9-]{36}$/i.test(id),
    );
    const docs = await Promise.all(
      ids.map(id => skipUnreadable(id, () => this.getDocument(id), onUnreadable)),
    );
    return docs
      .filter((doc): doc is CustomDocument => doc !== null)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  async saveDocument(document: CustomDocument) {
    await this.lock("doc:" + document.id, async () => {
      const parsed = CustomDocumentSchema.parse(document);
      const existing = await this.getDocument(parsed.id);
      if (existing) {
        if (JSON.stringify(existing) !== JSON.stringify(parsed))
          throw new Error("Custom document conflicts with saved content");
        return;
      }
      const folder = this.documentPath(parsed.id);
      await mkdir(folder, { recursive: true, mode: 0o700 });
      const { markdown, ...metadata } = parsed;
      await atomic(join(folder, "content.md"), markdown);
      await atomic(
        join(folder, "metadata.json"),
        JSON.stringify({ ...metadata, markdownHash: contentHash(markdown) }, null, 2),
      );
    });
  }
  async renameDocument(id: string, title: string) {
    await this.lock("doc:" + id, async () => {
      const doc = await this.getDocument(id);
      if (!doc) throw new Error("Custom document not found");
      const { markdown, ...metadata } = CustomDocumentSchema.parse({ ...doc, title });
      await atomic(
        join(this.documentPath(id), "metadata.json"),
        JSON.stringify({ ...metadata, markdownHash: contentHash(markdown) }, null, 2),
      );
    });
  }
  async deleteDocument(id: string) {
    await this.lock("doc:" + id, () => rm(this.documentPath(id), { recursive: true, force: true }));
  }
}
