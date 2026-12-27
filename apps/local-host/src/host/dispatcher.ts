import { GenerationQueue } from "../jobs/queue";
import { createFavoriteHandler } from "./favorites";
import { accessTokenFor } from "../drive/oauth";
import { createCustomPublication } from "../storage/custom-backup";
import { getCustomDriveDocument, listCustomDriveDocuments } from "../drive/api";
import { FileCustomRepository } from "../storage/custom";
import { CustomJobManager } from "../jobs/custom-manager";
import { createCustomHandler } from "./custom";
import { createGenerationHandler } from "./generation";
import { handleLessonRequest } from "./lessons";
import { handleDriveRequest } from "./drive";
import { createPublicationFlow } from "./publication";
import { handleAgentRequest } from "./agents";
import { HostRequestSchema } from "@contextual/core";
import { createSpeechHandler } from "./speech";
import { createLessonQuestionHandler } from "./lesson-questions";
import type { HostDispatcherDeps } from "./context";

/** Dispatch validated requests with caller-owned storage, job lifecycle and transport. */
export function createHostDispatcher({
  storage,
  manager,
  reply,
  hostVersion,
  customManager,
  favorites,
}: HostDispatcherDeps) {
  const handleFavorites = favorites ? createFavoriteHandler(favorites, reply) : undefined;
  const queue = new GenerationQueue();
  const speech = createSpeechHandler(reply);
  const questions = createLessonQuestionHandler(storage, reply);
  const {
    deliverDocument,
    finishDocument,
    handle: handlePublication,
  } = createPublicationFlow(storage, reply);
  const custom =
    customManager ??
    new CustomJobManager(
      { repository: new FileCustomRepository() },
      (id, job) => reply({ id, type: "job", job }),
      () => manager.isRunning(),
    );
  manager.setExternalBusyGuard(() => custom.isRunning());
  const customPublication = createCustomPublication(custom.deps.repository, reply);
  const handleCustom = createCustomHandler(
    custom.deps.repository,
    custom,
    reply,
    customPublication.afterSave,
    undefined,
    queue,
  );
  const handleGeneration = createGenerationHandler(
    { storage, manager, reply },
    finishDocument,
    queue,
  );

  async function handle(input: unknown): Promise<void> {
    const parsed = HostRequestSchema.safeParse(input);
    if (!parsed.success) {
      const maybeId =
        input && typeof input === "object" && "id" in input && typeof input.id === "string"
          ? input.id
          : "invalid-request";
      reply({
        id: maybeId,
        type: "error",
        message: "Invalid request: " + parsed.error.issues[0]?.message,
      });
      return;
    }
    const request = parsed.data;
    let customBackupCount = 0;
    try {
      if (handleFavorites && (await handleFavorites(request))) return;
      if (await speech.handle(request)) return;
      if (await questions.handle(request)) return;
      if (request.type === "getJobExecution") {
        const job = await custom.deps.repository.getJob(request.jobId);
        const standard = job ? null : await storage.jobs.get(request.jobId);
        const doc = !job && !standard ? await storage.documents.get(request.jobId) : null;
        reply({
          id: request.id,
          type: "jobExecution",
          execution: job?.execution ?? standard?.execution ?? doc?.execution ?? null,
        });
        return;
      }
      if (await handleCustom(request)) return;
      if (request.type === "listCustomDriveDocuments") {
        reply({
          id: request.id,
          type: "customDriveDocuments",
          documents: (await listCustomDriveDocuments(request.accountId)).slice(0, 500),
        });
        return;
      }
      if (request.type === "restoreCustomDriveDocument") {
        await custom.deps.repository.saveDocument(
          await getCustomDriveDocument(request.accountId, request.documentId),
        );
        reply({ id: request.id, type: "customDocumentChanged", documentId: request.documentId });
        return;
      }
      if (
        request.type === "retryBackup" &&
        (await custom.deps.repository.getRecord(request.jobId))
      ) {
        await customPublication.backup(request.jobId, request.id);
        return;
      }
      if (
        request.type === "publishJob" &&
        (await custom.deps.repository.getRecord(request.jobId))
      ) {
        const doc = await custom.deps.repository.getDocument(request.jobId);
        if (!doc) throw new Error("Custom document not found");
        await customPublication.localCopy(doc, request.id);
        return;
      }
      if (request.type === "backupExisting") {
        await accessTokenFor(request.accountId);
        customBackupCount = await customPublication.schedule(request.accountId);
      }
      if (request.type === "resumeBackups") await customPublication.resume(request.id);

      if (request.type === "listJobs" || request.type === "listEndedJobs") {
        const jobs = [...(await manager.list()), ...(await custom.list())].sort((a, b) =>
          b.updatedAt.localeCompare(a.updatedAt),
        );
        reply({
          id: request.id,
          type: "jobs",
          jobs: (request.type === "listEndedJobs"
            ? jobs.filter(job => ["completed", "failed", "cancelled"].includes(job.status))
            : jobs
          ).slice(0, 50),
        });
        return;
      }
      if (request.type === "deleteJobHistory") {
        const standardIds: string[] = [];
        const customIds: string[] = [];
        const customFailed: { jobId: string; message: string }[] = [];
        for (const id of new Set(request.jobIds)) {
          try {
            if (!(await custom.deps.repository.getRecord(id))) {
              standardIds.push(id);
              continue;
            }
            await custom.deps.repository.deleteHistory(id);
            customIds.push(id);
          } catch (error) {
            customFailed.push({
              jobId: id,
              message: (error instanceof Error ? error.message : String(error)).slice(0, 1200),
            });
          }
        }
        if (!standardIds.length) {
          reply({
            id: request.id,
            type: "jobHistoryDeleted",
            deleted: customIds,
            failed: customFailed,
          });
          return;
        }
        // Handle each kind through its own repository; merge the standard reply with custom results.
        await handleLessonRequest(
          { ...request, jobIds: standardIds },
          {
            storage,
            manager,
            reply: message =>
              reply(
                message.type === "jobHistoryDeleted"
                  ? {
                      ...message,
                      deleted: [...message.deleted, ...customIds],
                      failed: [...message.failed, ...customFailed],
                    }
                  : message,
              ),
          },
          deliverDocument,
        );
        return;
      }
      if (await handleAgentRequest(request, { reply, hostVersion })) return;
      if (
        await handleDriveRequest(request, {
          storage,
          reply: message =>
            reply(
              message.type === "backupsScheduled"
                ? { ...message, count: message.count + customBackupCount }
                : message,
            ),
        })
      )
        return;
      if (await handleLessonRequest(request, { storage, manager, reply }, deliverDocument)) return;
      if (await handleGeneration(request)) return;
      if (await handlePublication(request)) return;
      reply({ id: request.id, type: "error", message: "Unsupported Native Host request." });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown Host error";
      reply({ id: request.id, type: "error", message: message.slice(0, 1200) });
    }
  }

  return Object.assign(handle, {
    interrupt: () => {
      queue.close();
      speech.close();
      questions.close();
    },
  });
}
