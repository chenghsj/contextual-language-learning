import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseHostMessage, type HostMessage } from "@contextual/core";
import { createCustomHandler } from "../host/custom";
import { handleLessonRequest } from "../host/lessons";
import { FileCustomRepository, contentHash } from "./custom";
import { localStoragePorts } from "./file";
import { UnreadableFileError, skipUnreadable } from "./unreadable";

test("only unreadable content is skipped; other failures still reject", async () => {
  const reported: string[] = [];
  const report = (id: string) => reported.push(id);
  assert.equal(
    await skipUnreadable("damaged", () => Promise.reject(new UnreadableFileError("bad")), report),
    null,
  );
  assert.equal(await skipUnreadable("fine", async () => 7, report), 7);
  await assert.rejects(
    skipUnreadable("denied", () => Promise.reject(new Error("EACCES")), report),
    /EACCES/,
  );
  assert.deepEqual(reported, ["damaged"]);
});

test("the lesson catalog replies with damaged IDs instead of failing", async () => {
  const root = await mkdtemp(join(tmpdir(), "cll-unreadable-"));
  try {
    const lesson = randomUUID();
    const job = randomUUID();
    await mkdir(join(root, "videos", "source"), { recursive: true });
    await mkdir(join(root, "jobs"), { recursive: true });
    await writeFile(join(root, "videos", "source", lesson + ".json"), '{"schemaVersion":');
    // The same ID in both places is one damaged item for the user.
    await writeFile(join(root, "jobs", lesson + ".json"), "null");
    await writeFile(join(root, "jobs", job + ".json"), "");
    const replies: HostMessage[] = [];
    await handleLessonRequest(
      { id: randomUUID(), type: "listLessons" },
      {
        storage: localStoragePorts(root),
        manager: undefined as never,
        reply: message => replies.push(parseHostMessage(message)),
      },
      () => {},
    );
    const reply = replies[0];
    assert.ok(reply.type === "lessons");
    assert.deepEqual(reply.lessons, []);
    assert.deepEqual([...reply.unreadable!].sort(), [lesson, job].sort());
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("the custom catalog keeps readable documents next to a damaged one", async () => {
  const root = await mkdtemp(join(tmpdir(), "cll-unreadable-custom-"));
  try {
    const repository = new FileCustomRepository(root);
    const broken = randomUUID();
    const edited = randomUUID();
    await mkdir(join(root, "documents", broken), { recursive: true });
    await writeFile(join(root, "documents", broken, "metadata.json"), "{");
    await writeFile(join(root, "documents", broken, "content.md"), "text");
    await mkdir(join(root, "documents", edited), { recursive: true });
    await writeFile(
      join(root, "documents", edited, "metadata.json"),
      JSON.stringify({ markdownHash: contentHash("before") }),
    );
    await writeFile(join(root, "documents", edited, "content.md"), "after");
    const replies: HostMessage[] = [];
    const handle = createCustomHandler(repository, undefined as never, message =>
      replies.push(parseHostMessage(message)),
    );
    await handle({ id: randomUUID(), type: "listCustomDocuments" });
    const reply = replies[0];
    assert.ok(reply.type === "customDocuments");
    assert.deepEqual(reply.documents, []);
    assert.deepEqual([...reply.unreadable!].sort(), [broken, edited].sort());
    await assert.rejects(repository.getDocument(edited), /does not match committed metadata/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
