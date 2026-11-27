import {
  useCallback,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Banner } from "@astryxdesign/core/Banner";
import * as api from "./api";
import { AdminPageActions } from "./AdminPageActions";
import { ConfirmModal } from "./ConfirmModal";
import { useToast } from "@/components/ToastContext";
import { useNativeBackHandler } from "@/lib/useNativeBack";
import { copyTextToClipboard } from "../lib/clipboard";
import {
  useAdminRouteActive,
  useAdminRouteRevalidation,
} from "./AdminRouteCache";
import { LogDetailPanel } from "./logs/LogDetailPanel";
import {
  emptyLogFilters,
  filterRuntimeLogEntries,
  hasActiveLogFilters,
  type LogFilters,
  type LogPivot,
  toAdminLogFilters,
  withLogPivot,
  withLogSource,
} from "./logs/logFilters";
import { LogsHeaderActions } from "./logs/LogsHeaderActions";
import { LogStream } from "./logs/LogStream";
import { LogsToolbar } from "./logs/LogsToolbar";
import { useRuntimeLogs } from "./logs/useRuntimeLogs";

const AUTO_REFRESH_STORAGE_KEY = "admin.logs.autoRefresh";
const FOCUS_MODE_CLASS = "admin-logs-focus";
const SEARCH_DEBOUNCE_MS = 250;
const EMPTY_LOG_ENTRIES: api.AdminLogEntry[] = [];

function initialAutoRefreshPreference() {
  if (typeof window === "undefined") return true;
  try {
    const stored = window.localStorage.getItem(AUTO_REFRESH_STORAGE_KEY);
    return stored === null ? true : stored === "true";
  } catch {
    return true;
  }
}

export function LogsPage() {
  const { show } = useToast();
  const routeActive = useAdminRouteActive();

  const [filters, setFilters] = useState<LogFilters>(emptyLogFilters);
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search.trim());
  const [serverSearch, setServerSearch] = useState(deferredSearch);
  useEffect(() => {
    const timer = window.setTimeout(() => setServerSearch(deferredSearch), SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [deferredSearch]);

  const [showRaw, setShowRaw] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(initialAutoRefreshPreference);
  const [focusMode, setFocusMode] = useState(false);
  const focusActive = focusMode && routeActive;
  const focusButtonRef = useRef<HTMLButtonElement>(null);
  const [selected, setSelected] = useState<api.AdminLogEntry | null>(null);
  const [downloading, setDownloading] = useState(false);
  const downloadControllerRef = useRef<AbortController | null>(null);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [clearing, setClearing] = useState(false);

  const apiFilters = useMemo(() => toAdminLogFilters(filters, serverSearch), [filters, serverSearch]);
  const {
    snapshot,
    meta,
    loading,
    refreshing,
    error,
    reload,
    resetAfterClear,
    loadingOlder,
    viewingHistory,
    streamStatus,
    loadOlder,
  } = useRuntimeLogs({ autoRefresh: autoRefresh && routeActive, filters: apiFilters });
  useAdminRouteRevalidation(() => {
    void reload();
  });

  const searchPending = search.trim() !== deferredSearch || deferredSearch !== serverSearch;
  const busy = loading || refreshing || loadingOlder || searchPending;
  const bufferedEntries = snapshot?.entries ?? EMPTY_LOG_ENTRIES;
  const matchingEntries = useMemo(
    () => filterRuntimeLogEntries(bufferedEntries, filters, deferredSearch),
    [bufferedEntries, filters, deferredSearch]
  );
  const viewKey = `${JSON.stringify(filters)}\u0000${deferredSearch}\u0000${viewingHistory ? snapshot?.entries[0]?.id : "latest"}`;
  const hasFilters = hasActiveLogFilters(filters) || Boolean(filters.source || deferredSearch);

  useEffect(() => () => downloadControllerRef.current?.abort(), []);

  useEffect(() => {
    try {
      window.localStorage.setItem(AUTO_REFRESH_STORAGE_KEY, String(autoRefresh));
    } catch {
      // Storage availability does not affect the active page session.
    }
  }, [autoRefresh]);

  // Focus mode collapses the admin sidebar; the stylesheet owns the transition.
  useLayoutEffect(() => {
    if (!focusActive) return;
    document.documentElement.classList.add(FOCUS_MODE_CLASS);
    return () => document.documentElement.classList.remove(FOCUS_MODE_CLASS);
  }, [focusActive]);

  const closeDetail = useCallback(() => setSelected(null), []);
  useNativeBackHandler(selected !== null, closeDetail);

  // Astryx resolves Escape for its menus, selectors, and dialogs on `document`
  // and marks the press handled; listening on `window` runs after it, so the
  // page only reacts to presses no overlay claimed.
  useEffect(() => {
    if (!routeActive || (!selected && !focusActive)) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (selected) {
        setSelected(null);
      } else {
        setFocusMode(false);
        focusButtonRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [focusActive, routeActive, selected]);

  const selectEntry = useCallback((entry: api.AdminLogEntry) => {
    setSelected((current) => (current?.id === entry.id ? null : entry));
  }, []);

  function followPivot(pivot: LogPivot) {
    setSearch("");
    setServerSearch("");
    setFilters(withLogPivot(pivot));
  }

  function handleShowRawChange(next: boolean) {
    setShowRaw(next);
    if (next) setSelected(null);
  }

  function filterComponent(component: string) {
    setFilters((current) => ({ ...withLogSource(current, "app"), component }));
  }

  async function copyText(text: string, successMessage: string) {
    if (await copyTextToClipboard(text)) {
      show(successMessage, "success");
      return;
    }
    show("复制失败，请检查浏览器剪贴板权限", "error");
  }

  function handleLiveClick() {
    if (viewingHistory) {
      void reload();
      return;
    }
    setAutoRefresh((value) => !value);
  }

  async function exportLogs(format: api.AdminLogExportFormat) {
    if (downloading) return;
    const controller = new AbortController();
    downloadControllerRef.current = controller;
    setDownloading(true);
    try {
      const blob = await api.downloadLogs({ ...apiFilters, format }, controller.signal);
      const blobURL = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = blobURL;
      link.download = `runtime-logs-${new Date().toISOString().replace(/[:.]/g, "-")}.${format === "jsonl" ? "jsonl" : "log"}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(blobURL), 1000);
      show("日志已导出", "success");
    } catch (downloadError) {
      if (!controller.signal.aborted) {
        show(downloadError instanceof Error ? downloadError.message : "日志导出失败", "error");
      }
    } finally {
      downloadControllerRef.current = null;
      if (!controller.signal.aborted) setDownloading(false);
    }
  }

  async function clearRuntimeLogs() {
    if (clearing) return;
    setClearing(true);
    try {
      await api.clearLogs();
      resetAfterClear();
      setSelected(null);
      setClearConfirmOpen(false);
      show("日志已清空", "success");
    } catch (clearError) {
      show(clearError instanceof Error ? clearError.message : "日志清空失败", "error");
    } finally {
      setClearing(false);
    }
  }

  const writeHealth = meta?.writeHealth;

  return (
    <>
      <div className="admin-page admin-logs-page">
        <AdminPageActions>
          <LogsHeaderActions
            autoRefresh={autoRefresh}
            viewingHistory={viewingHistory}
            streamStatus={streamStatus}
            onLiveClick={handleLiveClick}
            refreshing={loading || refreshing || clearing}
            onRefresh={() => void reload()}
            downloading={downloading}
            exportDisabled={loading || downloading || clearing || searchPending}
            onExport={(format) => void exportLogs(format)}
            clearDisabled={clearing || (meta ? meta.totalCount === 0 : bufferedEntries.length === 0)}
            onClear={() => setClearConfirmOpen(true)}
          />
        </AdminPageActions>

        {error && (
          <div className="admin-log-alert" role="alert">
            <Banner status="error" title="日志刷新失败" description={error} />
          </div>
        )}
        {writeHealth?.lastError && (
          <div className="admin-log-alert" role="alert">
            <Banner
              status="error"
              title="日志持久化写入异常"
              description={
                writeHealth.droppedWrites > 0
                  ? `${writeHealth.lastError}（已丢弃 ${writeHealth.droppedWrites} 条）`
                  : writeHealth.lastError
              }
            />
          </div>
        )}

        <LogsToolbar
          filters={filters}
          onFiltersChange={setFilters}
          search={search}
          onSearchChange={setSearch}
          components={meta?.components ?? []}
          showRaw={showRaw}
          onShowRawChange={handleShowRawChange}
          focusMode={focusActive}
          focusButtonRef={focusButtonRef}
          onFocusModeToggle={() => setFocusMode((value) => !value)}
        />

        <div className="admin-log-workspace">
          <LogStream
            entries={matchingEntries}
            meta={meta}
            viewKey={viewKey}
            loading={loading}
            busy={busy}
            error={error}
            hasFilters={hasFilters}
            showRaw={showRaw}
            hasOlder={Boolean(snapshot?.hasMore)}
            loadingOlder={loadingOlder}
            refreshing={refreshing}
            viewingHistory={viewingHistory}
            onLoadOlder={() => void loadOlder()}
            onReturnToLatest={() => void reload()}
            selectedId={selected?.id ?? null}
            onSelect={selectEntry}
          />
          <LogDetailPanel
            entry={selected}
            onClose={closeDetail}
            onPivot={followPivot}
            onComponent={filterComponent}
            onCopy={(text, message) => void copyText(text, message)}
          />
        </div>
      </div>

      <ConfirmModal
        open={clearConfirmOpen}
        title="清空日志"
        message="确定要清空全部运行日志吗？此操作无法撤销。"
        confirmText="清空"
        danger
        hideIcon
        modalClassName="admin-modal--logs-clear"
        loading={clearing}
        onCancel={() => setClearConfirmOpen(false)}
        onConfirm={() => void clearRuntimeLogs()}
      />
    </>
  );
}
