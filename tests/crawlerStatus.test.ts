import assert from "node:assert/strict";
import test from "node:test";
import type { AdminCrawler, CrawlerTaskResult, CrawlerUploadResult, DriveGenerationStatus } from "../src/admin/api";
import { APIResponseError, runCrawler } from "../src/admin/api";
import {
  crawlerActionReasons, crawlerActivity, crawlerBusy, crawlerCrawlStatus, crawlerGenerationStatus, crawlerTaskStatus,
  crawlerUploadResult, crawlerUploadStatus,
} from "../src/admin/crawlerStatus";

function crawler(overrides: Partial<AdminCrawler> = {}): AdminCrawler {
  return {
    id: "crawler", name: "Example", kind: "scriptcrawler", status: "ok", scriptPath: "/crawler.py",
    feeds: [{ id: "default", label: "默认", default: true }], selectedFeedId: "default",
    paused: false, uploadDriveId: "target", totalCrawledCount: 10, localVideoCount: 2, migratedVideoCount: 8,
    thumbnailReadyCount: 10, thumbnailPendingCount: 0, thumbnailFailedCount: 0,
    teaserReadyCount: 10, teaserPendingCount: 0, teaserFailedCount: 0,
    fingerprintReadyCount: 10, fingerprintPendingCount: 0, fingerprintFailedCount: 0,
    ...overrides,
  };
}

function task(overrides: Partial<CrawlerTaskResult> = {}): CrawlerTaskResult {
  return { taskId: "task", state: "running", stage: "discover", checked: 12, newVideos: 3, ...overrides };
}

function upload(overrides: Partial<CrawlerUploadResult> = {}): CrawlerUploadResult {
  return {
    taskId: "upload", driveId: "crawler", targetDriveId: "target", state: "succeeded",
    startedAt: "2026-09-29T10:00:00Z", finishedAt: "2026-09-29T10:01:00Z",
    candidateCount: 2, uploadedCount: 2, reusedCount: 0, blockedCount: 0, failedCount: 0,
    remainingCount: 0, issueCount: 0, ...overrides,
  };
}

function generation(state: string): DriveGenerationStatus {
  return { state, queueLength: 0, scannedCount: 0, addedCount: 0, doneCount: 0, totalCount: 0 };
}

const available = { maintenanceBusy: false, uploadTargetAvailable: true };

test("paused crawls remain busy while generation and upload finish", () => {
  for (const stage of ["generation", "upload"]) {
    const view = crawler({ currentTask: task({ stage, stopRequested: true }) });
    assert.equal(crawlerTaskStatus(view).text, "收尾中");
    assert.equal(crawlerBusy(view), true);
    assert.notEqual(crawlerActionReasons(view, available).run, "");
    view.lastCrawlResult = task({ state: "canceled", stopRequested: true });
    delete view.currentTask;
    assert.equal(crawlerBusy(view), false);
    assert.deepEqual(crawlerTaskStatus(view), { text: "空闲", tone: "idle" });
    assert.deepEqual(crawlerCrawlStatus(view), { text: "空闲", tone: "idle" });
  }
});

test("changing upload targets does not reuse the previous target's outcome", () => {
  const view = crawler({ uploadDriveId: "new-target", lastUploadResult: upload() });
  assert.deepEqual(crawlerUploadStatus(view), { text: "空闲", tone: "idle" });
  assert.equal(crawlerUploadResult(view), undefined);
  view.uploadDriveId = "";
  assert.deepEqual(crawlerUploadStatus(view), { text: "空闲", tone: "idle" });
  view.uploadDriveId = "target";
  view.lastUploadResult = upload({ state: "failed", targetDriveId: "", message: "Failed before target lookup" });
  assert.equal(crawlerUploadStatus(view).text, "空闲");
});

test("cooling tasks keep polling, remain stoppable and prevent duplicate work", () => {
  for (const field of ["scanGenerationStatus", "thumbnailGenerationStatus", "previewGenerationStatus", "fingerprintGenerationStatus", "uploadGenerationStatus"] as const) {
    const view = crawler({ [field]: generation("cooling") });
    assert.equal(crawlerBusy(view), true);
    assert.deepEqual(crawlerActivity(view), { text: "等待中", tone: "queued" });
    const status = field === "scanGenerationStatus" ? crawlerCrawlStatus(view)
      : field === "uploadGenerationStatus" ? crawlerUploadStatus(view) : crawlerGenerationStatus(view[field]);
    assert.deepEqual(status, { text: "等待中", tone: "queued" });
    const reasons = crawlerActionReasons(view, available);
    assert.ok(reasons.run);
    assert.ok(reasons.upload);
  }
});

test("action availability covers submissions, batch jobs, script failures and upload prerequisites", () => {
  assert.deepEqual(crawlerActionReasons(crawler(), available), { run: "", upload: "" });
  for (const pending of ["run", "upload", "stop", "pause"] as const) {
    const reasons = crawlerActionReasons(crawler(), { ...available, pending });
    assert.ok(reasons.run);
    assert.ok(reasons.upload);
  }
  const batch = crawlerActionReasons(crawler(), { ...available, maintenanceBusy: true });
  assert.ok(batch.run);
  assert.ok(batch.upload);
  assert.match(crawlerActionReasons(crawler({ uploadDriveId: "" }), available).upload, /配置上传网盘/);
  assert.match(crawlerActionReasons(crawler(), { ...available, uploadTargetAvailable: false }).upload, /目标不可用/);
  assert.equal(crawlerActionReasons(crawler({ localVideoCount: 0 }), available).upload, "", "an empty upload remains clickable");
  const brokenScript = crawlerActionReasons(crawler({ scriptError: "协议不受支持" }), available);
  assert.equal(brokenScript.run, "脚本不可用，请查看日志");
  assert.equal(brokenScript.upload, "", "existing local videos can still be uploaded");
  assert.equal(crawlerActionReasons(crawler({ paused: true }), available).run, "", "scheduled pause does not disable manual runs");
});

test("crawler admission conflicts show the server's explanation without raw JSON", async t => {
  t.mock.method(globalThis, "fetch", async () => Response.json({ ok: false, accepted: false, message: "爬虫配置正在更新" }, { status: 409 }));
  await assert.rejects(runCrawler("crawler"), error => error instanceof APIResponseError && error.message === "爬虫配置正在更新");
});
