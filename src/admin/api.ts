import { UnauthorizedError } from "@91/client/http";
import { client } from "../client";
import { invalidateTagsCache } from "../lib/tagsCache";
import { applyPreviewEnabled } from "../lib/previewSettings";
import { applyTelegramEnabled } from "./telegram/availability";
export * from "@91/client/admin";
export type { LoginResult, Session } from "@91/client/auth";
export type { Frontend } from "@91/client";
export { APIResponseError, UnauthorizedError, hasAPIErrorCode, isAPIErrorStatus } from "@91/client/http";
export type { Theme } from "@91/client/types";

const sessionExpiredListeners = new Set<() => void>();

/** Notifies when any admin request reports an expired session. */
export function onSessionExpired(listener: () => void) {
  sessionExpiredListeners.add(listener);
  return () => { sessionExpiredListeners.delete(listener); };
}

function reportSessionExpiry(error: unknown): never {
  if (error instanceof UnauthorizedError) {
    // The SDK message is a protocol token; callers surface this one directly.
    error.message = "登录已过期，请重新登录";
    for (const listener of sessionExpiredListeners) listener();
  }
  throw error;
}

// Every admin request funnels a 401 into one session expiry, so pages and
// hooks never need their own redirect plumbing.
function guardSession<T extends object>(methods: T): T {
  return Object.fromEntries(Object.entries(methods).map(([name, method]) => [
    name,
    typeof method === "function"
      ? (...args: unknown[]) => {
        const result = method(...args);
        return result instanceof Promise ? result.catch(reportSessionExpiry) : result;
      }
      : method,
  ])) as T;
}

const admin = guardSession(client.admin);
export const frontend = guardSession(client.frontend);

export const { login, logout, me, setupStatus, setupAdmin } = client.auth;
export const {
  checkUpdate,
  logQueryParams,
  listLogs,
  getLogsMeta,
  logStreamURL,
  downloadLogs,
  clearLogs,
  listBackups,
  createBackup,
  cancelBackup,
  deleteBackup,
  backupDownloadURL,
  beginBackupUpload,
  getBackupUpload,
  putBackupUploadChunk,
  finalizeBackupUpload,
  cancelBackupUpload,
  restoreBackup,
  listBackupTransfers,
  listBackupReceiveTransfers,
  cancelBackupReceiveTransfer,
  createBackupTransfer,
  cancelBackupTransfer,
  retryBackupTransfer,
  createBackupReceiveToken,
  listDrives,
  getDriveCredentials,
  getDriveStorage,
  getDriveSnapshot,
  subscribeDriveSnapshots,
  upsertDrive,
  deleteDrive,
  rescan,
  stopDriveTasks,
  listCrawlers,
  upsertCrawler,
  importCrawlerScriptFile,
  importCrawlerScriptURL,
  testCrawlerScript,
  runCrawler,
  uploadCrawlerVideos,
  stopCrawlerTasks,
  setCrawlerPaused,
  deleteCrawler,
  startDriveLogin,
  pollDriveLogin,
  cancelDriveLogin,
  listDriveDirChildren,
  setDriveSkipDirIds,
  setDriveGenerationParallelism,
  generateDrive,
  listVideos,
  getVideoStats,
  listBlacklist,
  removeBlacklist,
  getBlacklistSourceDeleteStatus,
  startBlacklistSourceDelete,
  previewVideoDeletion,
  deleteVideo,
  regenPreview,
  listMergedVideos,
  getMergedVideo,
  deleteMergedVideoSource,
  listDuplicateReviews,
  mergeDuplicateReview,
  dismissDuplicateReview,
  listTags,
  getSettings,
  updateSettings,
  getGPUStatus,
  probeGPU,
  getConfigYAML,
  getScanAllJobStatus,
  runScanAllJob,
  stopAllTasks,
  listUsers,
  createUser,
  deleteUser,
  banUser,
  unbanUser,
  resetPassword,
  listBannedIPs,
  unbanIP,
  getTelegramAvailability,
  getTelegramStatus,
  testTelegram,
  resumeTelegram,
  listImportJobs,
  cancelImport,
  retryImport,
  getYTDLPStatus,
  checkYTDLPUpdate,
  updateYTDLP,
  saveYTDLPCookie,
  deleteYTDLPCookie
} = admin;

/** Imports received by the Telegram bot: native videos and `yt-dlp` links, newest first. */
export async function listBotImports(limit: number, signal?: AbortSignal) {
  const lists = await Promise.all(
    (["telegram", "ytdlp"] as const).map((source) => listImportJobs({ source, limit }, signal)),
  );
  return lists
    .flat()
    .sort((left, right) => {
      const a = BigInt(left.sequence || "0");
      const b = BigInt(right.sequence || "0");
      return a === b ? 0 : a > b ? -1 : 1;
    })
    .slice(0, limit);
}

export async function createTag(label: string) {
  const result = await admin.createTag(label);
  invalidateTagsCache();
  return result;
}

export async function updateTag(...args: Parameters<typeof admin.updateTag>) {
  const result = await admin.updateTag(...args);
  invalidateTagsCache();
  return result;
}

export async function deleteTag(id: number) {
  const result = await admin.deleteTag(id);
  invalidateTagsCache();
  return result;
}

export async function updateVideo(...args: Parameters<typeof admin.updateVideo>) {
  const result = await admin.updateVideo(...args);
  invalidateTagsCache();
  return result;
}

export async function updateConfigYAML(content: string, version: string) {
  const result = await admin.updateConfigYAML(content, version);
  applyPreviewEnabled(result.settings.previewEnabled);
  applyTelegramEnabled(result.settings.telegramEnabled);
  return result;
}
