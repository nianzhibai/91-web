import type {
  AdminLogEntry,
  AdminLogFilters,
  AdminLogLevel,
  AdminLogMethod,
  AdminLogSource,
} from "../api";

/** Correlation IDs the backend can filter on exactly. */
export const pivotKeys = ["requestId", "taskId", "driveId", "videoId"] as const;
export type LogPivotKey = (typeof pivotKeys)[number];
export type LogPivot = { key: LogPivotKey; value: string };

export type LogFilters = {
  source: AdminLogSource | "";
  levels: AdminLogLevel[];
  /** App records only. */
  components: string[];
  /** HTTP records only: `2xx`…`5xx`. */
  status: string;
  /** HTTP records only. */
  method: AdminLogMethod | "";
  pivot: LogPivot | null;
};

export const emptyLogFilters: LogFilters = {
  source: "",
  levels: [],
  components: [],
  status: "",
  method: "",
  pivot: null,
};

/**
 * Most severe first, so the records people filter for lead both lists, and the
 * lists line up: HTTP requests log 5xx as ERROR and 4xx as WARN.
 */
export const levelOptions: AdminLogLevel[] = ["error", "warn", "info", "debug"];
export const statusOptions = ["5xx", "4xx", "3xx", "2xx"] as const;
export const methodOptions: AdminLogMethod[] = ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"];

/** Switching source drops the filters that only apply to the other source. */
export function withLogSource(filters: LogFilters, source: LogFilters["source"]): LogFilters {
  return {
    ...filters,
    source,
    components: source === "app" ? filters.components : [],
    status: source === "http" ? filters.status : "",
    method: source === "http" ? filters.method : "",
  };
}

/** Following a correlation ID shows every related record, so it replaces the other filters. */
export function withLogPivot(pivot: LogPivot): LogFilters {
  return { ...emptyLogFilters, pivot };
}

/** Filters set through the toolbar selectors. */
export function hasSelectorLogFilters(filters: LogFilters) {
  return Boolean(filters.levels.length || filters.components.length || filters.status || filters.method);
}

export function hasActiveLogFilters(filters: LogFilters) {
  return hasSelectorLogFilters(filters) || Boolean(filters.pivot);
}

export function toAdminLogFilters(filters: LogFilters, query: string): AdminLogFilters {
  return {
    source: filters.source || undefined,
    level: filters.levels.length ? filters.levels : undefined,
    component: filters.components.length ? filters.components : undefined,
    status: filters.status || undefined,
    method: filters.method || undefined,
    ...(filters.pivot ? { [filters.pivot.key]: filters.pivot.value } : {}),
    query,
  };
}

function matchesStatus(status: number | undefined, filter: string) {
  if (!filter) return true;
  if (status === undefined) return false;
  if (/^[2-5]xx$/i.test(filter)) return Math.floor(status / 100) === Number(filter[0]);
  return status === Number(filter);
}

function searchableText(entry: AdminLogEntry) {
  return [
    entry.timestamp,
    entry.source,
    entry.level,
    entry.http?.method,
    entry.http?.status,
    entry.http?.path,
    entry.http?.route,
    entry.http?.remote,
    entry.http?.bytes,
    entry.requestId,
    entry.taskId,
    entry.component,
    entry.driveId,
    entry.videoId,
    entry.fileId,
    entry.stage,
    entry.error,
    entry.stack,
    entry.message,
    entry.attrs ? JSON.stringify(entry.attrs) : undefined,
  ]
    .filter((value) => value !== undefined)
    .join(" ")
    .toLowerCase();
}

/**
 * Applies the server-side filters to the local buffer so live records and
 * pending searches match what the next server query will return.
 */
export function filterRuntimeLogEntries(entries: AdminLogEntry[], filters: LogFilters, query: string) {
  const needle = query.trim().toLowerCase();
  const components = filters.components.map((item) => item.trim().toLowerCase()).filter(Boolean);
  return entries.filter((entry) => {
    if (filters.source && entry.source !== filters.source) return false;
    if (filters.levels.length && !filters.levels.includes(entry.level)) return false;
    if (components.length && !components.includes((entry.component ?? "").toLowerCase())) return false;
    if (filters.method && entry.http?.method !== filters.method) return false;
    if (filters.status && !matchesStatus(entry.http?.status, filters.status)) return false;
    if (filters.pivot && entry[filters.pivot.key] !== filters.pivot.value) return false;
    return !needle || searchableText(entry).includes(needle);
  });
}
