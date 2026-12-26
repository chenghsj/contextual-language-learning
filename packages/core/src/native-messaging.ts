import { LocalModelStateSchema } from "./local-model";
import { DiscoveredModelSchema } from "./custom-model";
import { SpeechDownloadObservationSchema } from "./speech-downloads";
import {
  FavoriteCollectionSchema,
  FavoriteSummarySchema,
  FavoritePageSchema,
  FavoriteSyncStatusSchema,
  FavoriteSnapshotSchema,
} from "./favorites";
import { LESSON_ANSWER_MAX_CHARS } from "./lesson-questions";
import { ExecutionCallSchema, ExecutionMetadataSchema } from "./execution";
import { GenerationInputEstimateSchema } from "./usage-estimate";
import { CustomContentSummarySchema, CustomDriveSummarySchema } from "./custom";
import { z } from "zod";
import {
  SystemVoiceSchema,
  SpeechVoiceCatalogSchema,
  SpeechVoiceInstallationSchema,
} from "./speech";
import {
  DriveAccountSchema,
  DuplicateMatchSchema,
  LearningDocumentSchema,
  PlaybackOverrideSchema,
  ThinkingLevelSchema,
} from "./schema";
import { PiPromptSchema, PiEventSchema, PiProviderInfoSchema } from "./protocol-schema";
import { JobSummarySchema } from "./jobs";

/** Increment when the Native Messaging request or response contract changes incompatibly. */
export const HOST_PROTOCOL_VERSION = 20;
const id = z.string().min(1).max(100);
const uuid = z.string().uuid();
const text = z.string().max(20_000);
/** Saved files skipped because their content is damaged; readable siblings are still listed. */
const unreadableIds = z.array(id).max(500).optional();
const account = z.string().min(1).max(256);
const agentInfo = z.object({
  id: z.string(),
  label: z.string(),
  installed: z.boolean(),
  credentialMethod: z.enum(["api_key", "oauth"]).optional(),
});
const lesson = z.object({
  documentId: uuid,
  title: z.string(),
  createdAt: z.string().datetime(),
  sourceKey: z.string(),
  targetLanguage: z.string(),
  level: z.string(),
  sceneCount: z.number().int().nonnegative().optional(),
  expressionCount: z.number().int().nonnegative().optional(),
  schemaVersion: z.literal(7).optional(),
  pointCount: z.number().int().nonnegative().optional(),
  reusableItemCount: z.number().int().nonnegative().optional(),
  sceneIds: z.array(uuid).optional(),
  backup: z
    .object({
      status: z.string(),
      accountId: account,
      location: z.string().optional(),
      error: z.string().optional(),
    })
    .optional(),
});
const driveLesson = z.object({
  documentId: uuid,
  title: z.string(),
  createdAt: z.string().datetime(),
  sourceKey: z.string().optional(),
  accountId: account,
  url: z.string(),
  targetLanguage: z.string().optional(),
  level: z.string().optional(),
  sceneCount: z.number().int().nonnegative().optional(),
  expressionCount: z.number().int().nonnegative().optional(),
  schemaVersion: z.literal(7).optional(),
  pointCount: z.number().int().nonnegative().optional(),
  reusableItemCount: z.number().int().nonnegative().optional(),
});
const base = z.object({ id });

/** Validate untrusted messages at the Extension boundary before reading their fields. */
export const HostMessageSchema = z.discriminatedUnion("type", [
  base.extend({
    type: z.literal("speechDownloadObservations"),
    observations: z.array(SpeechDownloadObservationSchema).max(32),
  }),
  base.extend({
    type: z.literal("favoriteStates"),
    collection: FavoriteCollectionSchema,
    states: z.record(z.string(), z.boolean()),
  }),
  base.extend({
    type: z.literal("favoriteChanged"),
    collection: FavoriteCollectionSchema,
    favorite: FavoriteSummarySchema.nullable(),
  }),
  base.extend({
    type: z.literal("favorites"),
    collection: FavoriteCollectionSchema,
    page: FavoritePageSchema,
  }),
  base.extend({ type: z.literal("favoriteStatus"), status: FavoriteSyncStatusSchema }),
  base.extend({
    type: z.literal("favorite"),
    collection: FavoriteCollectionSchema,
    key: z.string().regex(/^[a-f0-9]{64}$/),
    snapshot: FavoriteSnapshotSchema,
  }),
  base.extend({
    type: z.literal("favoriteChunk"),
    collection: FavoriteCollectionSchema,
    key: z.string().regex(/^[a-f0-9]{64}$/),
    index: z.number().int().min(0).max(79),
    total: z.number().int().min(1).max(80),
    dataBase64: z.string().max(349528),
  }),
  base.extend({ type: z.literal("speechVoiceRemoved"), voiceId: z.string().min(1).max(256) }),
  base.extend({
    type: z.literal("speechVoiceFolder"),
    voiceId: z.string().min(1).max(256),
    directory: z.string().min(1).max(4096),
  }),
  base.extend({
    type: z.literal("speechVoiceFolderOpened"),
    voiceId: z.string().min(1).max(256),
    directory: z.string().min(1).max(4096),
  }),
  base.extend({ type: z.literal("speechVoiceCatalog"), catalog: SpeechVoiceCatalogSchema }),
  base.extend({
    type: z.literal("speechVoiceInstallation"),
    installation: SpeechVoiceInstallationSchema,
  }),
  base.extend({
    type: z.literal("speechVoices"),
    voices: z.array(SystemVoiceSchema).max(1000),
    supported: z.boolean().optional(),
    experimentalBackend: z.literal("windows-narrator").optional(),
  }),
  base.extend({ type: z.literal("speechFinished"), status: z.enum(["completed", "stopped"]) }),
  base.extend({ type: z.literal("speechStopped") }),
  base.extend({
    type: z.literal("lessonAnswerDelta"),
    index: z.number().int().nonnegative(),
    text: z.string().min(1).max(LESSON_ANSWER_MAX_CHARS),
  }),
  base.extend({
    type: z.literal("lessonAnswerDone"),
    /** Authoritative complete answer; deltas are only a live preview. */
    text: z.string().min(1).max(LESSON_ANSWER_MAX_CHARS),
    incomplete: z.boolean().optional(),
    call: ExecutionCallSchema,
  }),
  base.extend({ type: z.literal("lessonQuestionCancelled") }),
  base.extend({ type: z.literal("generationEstimate"), estimate: GenerationInputEstimateSchema }),
  base.extend({ type: z.literal("jobExecution"), execution: ExecutionMetadataSchema.nullable() }),
  base.extend({
    type: z.literal("customDriveDocuments"),
    documents: z.array(CustomDriveSummarySchema).max(500),
  }),
  base.extend({
    type: z.literal("customDocuments"),
    documents: z.array(CustomContentSummarySchema).max(500),
    unreadable: unreadableIds,
  }),
  base.extend({ type: z.literal("customDocumentChanged"), documentId: uuid }),
  base.extend({
    type: z.literal("customChunk"),
    resource: z.enum(["document", "job"]),
    resourceId: uuid,
    index: z.number().int().nonnegative(),
    total: z.number().int().min(1).max(100),
    dataBase64: z.string().max(400000),
  }),
  base.extend({ type: z.literal("localModelConfig"), ...LocalModelStateSchema.shape }),
  base.extend({
    type: z.literal("localModelTest"),
    modelIds: z.array(z.string().max(120)).max(500),
  }),
  base.extend({ type: z.literal("piProviders"), providers: z.array(PiProviderInfoSchema) }),
  base.extend({
    type: z.literal("discoveredModels"),
    models: z.array(DiscoveredModelSchema).max(500),
    source: z.enum(["account", "directory", "sdk"]),
  }),
  base.extend({ type: z.literal("piAuthPrompt"), prompt: PiPromptSchema }),
  base.extend({ type: z.literal("piAuthEvent"), event: PiEventSchema }),
  base.extend({ type: z.literal("piAuthDone") }),
  base.extend({ type: z.literal("piAuthPromptClosed"), promptId: uuid }),
  base.extend({
    type: z.literal("health"),
    installed: z.record(z.boolean()),
    agents: z.array(agentInfo),
    version: z.string().optional(),
    agentMode: z.enum(["imported-only", "pi-sdk"]).optional(),
    protocolVersion: z.number().int().optional(),
  }),
  base.extend({
    type: z.literal("agentModels"),
    accountModels: z.array(DiscoveredModelSchema).max(500).optional(),
    publicDirectory: z
      .object({
        models: z.array(DiscoveredModelSchema).max(500),
        state: z.enum(["ready", "error"]),
      })
      .optional(),
    models: z.array(
      z.object({
        id: z.string(),
        label: z.string(),
        thinkingLevels: z.array(ThinkingLevelSchema).optional(),
        disabled: z.boolean().optional(),
        availability: z.enum(["listed", "unknown"]).optional(),
        custom: z.boolean().optional(),
      }),
    ),
    source: z.enum(["sdk", "unavailable"]),
    notice: z.string().optional(),
    warning: z.string().optional(),
  }),
  base.extend({
    type: z.literal("progress"),
    jobId: uuid,
    completed: z.number().int().nonnegative(),
    total: z.number().int().positive(),
  }),
  base.extend({ type: z.literal("job"), job: JobSummarySchema }),
  base.extend({
    type: z.literal("jobHistoryDeleted"),
    deleted: z.array(uuid),
    failed: z.array(z.object({ jobId: uuid, message: text })),
  }),
  base.extend({ type: z.literal("jobs"), jobs: z.array(JobSummarySchema) }),
  base.extend({
    type: z.literal("lessons"),
    lessons: z.array(lesson),
    unreadable: unreadableIds,
  }),
  base.extend({ type: z.literal("localLessonDeleted"), documentId: uuid }),
  base.extend({ type: z.literal("driveLessons"), lessons: z.array(driveLesson) }),
  base.extend({ type: z.literal("driveRestored"), documentId: uuid }),
  base.extend({ type: z.literal("backupsScheduled"), count: z.number().int().nonnegative() }),
  base.extend({
    type: z.literal("documentChunk"),
    documentId: uuid,
    index: z.number().int().nonnegative(),
    total: z.number().int().positive(),
    dataBase64: z.string().max(500_000),
  }),
  base.extend({ type: z.literal("result"), document: LearningDocumentSchema }),
  base.extend({
    type: z.literal("playbackRangeSaved"),
    cueId: z.string(),
    range: PlaybackOverrideSchema.nullable(),
    warning: z.string().optional(),
  }),
  base.extend({
    type: z.literal("scenePlaybackRangeSaved"),
    sceneId: uuid,
    range: PlaybackOverrideSchema.nullable(),
    warning: z.string().optional(),
  }),
  base.extend({
    type: z.literal("duplicates"),
    token: uuid,
    matches: z.array(DuplicateMatchSchema),
  }),
  base.extend({
    type: z.literal("driveFolder"),
    accountId: z.string(),
    url: z.string().url().nullable(),
  }),
  base.extend({ type: z.literal("folder"), directory: z.string() }),
  base.extend({ type: z.literal("folderOpened"), directory: z.string() }),
  base.extend({
    type: z.literal("driveAccounts"),
    accounts: z.array(DriveAccountSchema),
    configured: z.boolean(),
  }),
  base.extend({ type: z.literal("driveAuth"), url: z.string().url().max(8192) }),
  base.extend({ type: z.literal("driveConnected"), account: DriveAccountSchema }),
  base.extend({ type: z.literal("driveValidated"), accountId: account }),
  base.extend({ type: z.literal("driveDisconnected"), accountId: account }),
  base.extend({ type: z.literal("published"), jobId: uuid, location: z.string() }),
  base.extend({ type: z.literal("publicationFailed"), jobId: uuid, message: text }),
  base.extend({ type: z.literal("backupPublished"), jobId: uuid, location: z.string() }),
  base.extend({ type: z.literal("backupFailed"), jobId: uuid, message: text }),
  base.extend({ type: z.literal("backupsFinished") }),
  base.extend({ type: z.literal("generationSettled") }),
  base.extend({ type: z.literal("cancelled") }),
  base.extend({ type: z.literal("error"), message: text }),
]);

export type HostMessage = z.infer<typeof HostMessageSchema>;

export function parseHostMessage(value: unknown): HostMessage {
  return HostMessageSchema.parse(value);
}

export function isCompatibleHostHealth(message: HostMessage): boolean {
  return (
    message.type === "health" &&
    message.protocolVersion === HOST_PROTOCOL_VERSION &&
    message.agentMode === "pi-sdk"
  );
}

/** Worker-to-panel state is a separate transport message, never a Native Host business reply. */
export const BackgroundGenerationStateSchema = z.object({
  type: z.literal("generationState"),
  connection: z
    .object({
      status: z.enum(["reconnecting", "ready", "failed", "incompatible"]),
      attempt: z.number().int().min(0).max(3),
    })
    .optional(),
  queue: z
    .array(
      z.object({
        requestId: uuid,
        jobId: uuid,
        kind: z.enum(["standard", "custom"]).optional(),
        summary: JobSummarySchema.optional(),
      }),
    )
    .optional(),
  active: z
    .object({
      requestId: uuid,
      jobId: uuid,
      kind: z.enum(["standard", "custom"]).optional(),
      summary: JobSummarySchema.optional(),
    })
    .nullable(),
});
export type BackgroundGenerationState = z.infer<typeof BackgroundGenerationStateSchema>;
