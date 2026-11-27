import type { AdminLogEntry, AdminLogLevel, AdminLogSource } from "../api";

export const levelLabels: Record<AdminLogLevel, string> = {
  debug: "DEBUG",
  info: "INFO",
  warn: "WARN",
  error: "ERROR",
};

export const sourceLabels: Record<AdminLogSource, string> = {
  app: "应用",
  http: "访问",
};

/** Correlation fields every record may carry, in display order. */
export const contextKeys = ["requestId", "taskId", "driveId", "videoId", "fileId", "component", "stage"] as const;
export type LogContextKey = (typeof contextKeys)[number];

const pad = (value: number, length = 2) => String(value).padStart(length, "0");

function parseTimestamp(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Local calendar day of a record, used to group rows under date dividers. */
export function logDateKey(value: string) {
  const date = parseTimestamp(value);
  if (!date) return "";
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function formatLogDate(dateKey: string, now = new Date()) {
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (dateKey === logDateKey(now.toISOString())) return "今天";
  if (dateKey === logDateKey(yesterday.toISOString())) return "昨天";
  return dateKey;
}

export function formatLogClock(value: string) {
  const date = parseTimestamp(value);
  if (!date) return value;
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}`;
}

export function formatLogTimestamp(value: string) {
  const date = parseTimestamp(value);
  if (!date) return value;
  return `${logDateKey(value)} ${formatLogClock(value)}`;
}

export function formatDurationMs(ms: number) {
  if (!Number.isFinite(ms) || ms < 0) return "-";
  if (ms < 1) return `${Math.round(ms * 1000)}µs`;
  if (ms < 1000) return `${ms.toFixed(ms < 10 ? 2 : 1)}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
}

export function formatAttrValue(value: unknown) {
  if (typeof value === "string") return value;
  return JSON.stringify(value) ?? String(value);
}

/** `key=value` pairs in key order; strings containing spaces are quoted. */
export function formatAttrs(attrs?: Record<string, unknown>) {
  if (!attrs) return "";
  return Object.keys(attrs)
    .sort()
    .map((key) => {
      const value = attrs[key];
      const rendered = typeof value === "string" && !/\s/.test(value) ? value : JSON.stringify(value);
      return `${key}=${rendered}`;
    })
    .join(" ");
}

/** One plain-text line per record, shared by raw view and copy. */
export function formatRawLine(entry: AdminLogEntry) {
  const parts = [formatLogTimestamp(entry.timestamp), `[${levelLabels[entry.level]}]`, `[${entry.source}]`];
  if (entry.http) {
    const { method, path, status, bytes, durationMs, remote } = entry.http;
    parts.push(`${method} ${path} ${status} ${bytes}B ${formatDurationMs(durationMs)}`);
    if (remote) parts.push(`remote=${remote}`);
  }
  for (const key of contextKeys) {
    if (entry[key]) parts.push(`${key}=${JSON.stringify(entry[key])}`);
  }
  if (entry.message) parts.push(entry.message);
  const attrsText = formatAttrs(entry.attrs);
  if (attrsText) parts.push(attrsText);
  if (entry.error) parts.push(`error=${entry.error}`);
  const line = parts.join(" ");
  return entry.stack ? `${line}\n${entry.stack}` : line;
}
