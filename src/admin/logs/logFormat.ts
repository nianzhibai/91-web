import {
  ADMIN_LOG_COMPONENTS,
  type AdminLogComponent,
  type AdminLogEntry,
  type AdminLogLevel,
  type AdminLogSource,
} from "../api";
import type { LogStatusOption } from "./logFilters";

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

export const statusLabels: Record<LogStatusOption, string> = {
  "2xx": "200",
  "3xx": "300",
  "4xx": "400",
  "5xx": "500",
};

export function formatStatusLabel(status: string) {
  return Object.prototype.hasOwnProperty.call(statusLabels, status)
    ? statusLabels[status as LogStatusOption]
    : status;
}

export const componentLabels: Record<AdminLogComponent, string> = {
  drive: "网盘",
  scan: "扫描",
  media: "媒体生成",
  crawler: "爬虫",
  telegram: "Telegram",
  upload: "上传导入",
  catalog: "视频库",
  nightly: "定时任务",
  backup: "备份恢复",
  api: "接口服务",
  server: "系统服务",
};

const componentRank = new Map<string, number>(
  ADMIN_LOG_COMPONENTS.map((name, index) => [name, index])
);

export function formatComponentLabel(component: string) {
  const key = component.trim().toLowerCase();
  return componentRank.has(key)
    ? componentLabels[key as AdminLogComponent]
    : component;
}

export function sortLogComponents(components: readonly string[]) {
  const unique = new Map<string, string>();
  for (const item of components) {
    const trimmed = item.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!unique.has(key)) {
      unique.set(key, componentRank.has(key) ? key : trimmed);
    }
  }
  return Array.from(unique.values()).sort((a, b) => {
    const rankA = componentRank.get(a.toLowerCase());
    const rankB = componentRank.get(b.toLowerCase());
    if (rankA !== undefined && rankB !== undefined) return rankA - rankB;
    if (rankA !== undefined) return -1;
    if (rankB !== undefined) return 1;
    return a.localeCompare(b);
  });
}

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
