import {
  type CSSProperties,
  type KeyboardEvent,
  Fragment,
  memo,
  useEffect,
  useMemo,
  useState,
} from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import type { AdminLogEntry, AdminLogMeta } from "../api";
import { formatBytes } from "../storageFormat";
import {
  formatAttrs,
  formatComponentLabel,
  formatDurationMs,
  formatLogClock,
  formatLogDate,
  formatLogTimestamp,
  formatRawLine,
  levelLabels,
  logDateKey,
  sourceLabels,
} from "./logFormat";
import { useLogScroller } from "./useLogScroller";

const LogRow = memo(function LogRow({
  entry,
  selected,
  onSelect,
}: {
  entry: AdminLogEntry;
  selected: boolean;
  onSelect: (entry: AdminLogEntry) => void;
}) {
  const { http } = entry;
  const attrsText = http ? "" : formatAttrs(entry.attrs);

  return (
    <button
      type="button"
      className={`admin-log-row is-${entry.level}${selected ? " is-selected" : ""}`}
      data-log-entry-id={entry.id}
      aria-pressed={selected}
      onClick={() => onSelect(entry)}
    >
      <time className="admin-log-row__time" dateTime={entry.timestamp} title={formatLogTimestamp(entry.timestamp)}>
        {formatLogClock(entry.timestamp)}
      </time>
      <span className="admin-log-row__level">{levelLabels[entry.level]}</span>
      {http ? (
        <>
          <span className="admin-log-row__origin is-method">{http.method}</span>
          <span className="admin-log-row__content">
            <span className="admin-log-row__path">{http.path}</span>
          </span>
          <span className="admin-log-row__meta">
            <span className={`admin-log-status is-${Math.floor(http.status / 100)}xx`}>{http.status}</span>
            <span className="admin-log-row__duration">{formatDurationMs(http.durationMs)}</span>
          </span>
        </>
      ) : (
        <>
          <span
            className="admin-log-row__origin"
            title={entry.component || sourceLabels[entry.source]}
          >
            {entry.component ? formatComponentLabel(entry.component) : sourceLabels[entry.source]}
          </span>
          <span className="admin-log-row__content">
            {entry.message && <span className="admin-log-row__message">{entry.message}</span>}
            {entry.error && <span className="admin-log-row__error">{entry.error}</span>}
            {attrsText && <span className="admin-log-row__attrs">{attrsText}</span>}
          </span>
          <span className="admin-log-row__meta">
            {entry.stack && <span className="admin-log-row__flag">堆栈</span>}
          </span>
        </>
      )}
    </button>
  );
});

function LogRows({
  entries,
  selectedId,
  onSelect,
}: {
  entries: AdminLogEntry[];
  selectedId: number | null;
  onSelect: (entry: AdminLogEntry) => void;
}) {
  const now = new Date();
  let previousDate = "";
  return (
    <div className="admin-log-list">
      {entries.map((entry) => {
        const dateKey = logDateKey(entry.timestamp);
        const showDate = dateKey !== previousDate;
        previousDate = dateKey;
        return (
          <Fragment key={entry.id}>
            {showDate && (
              <div className="admin-log-date" role="separator">
                {formatLogDate(dateKey, now)}
              </div>
            )}
            <LogRow entry={entry} selected={entry.id === selectedId} onSelect={onSelect} />
          </Fragment>
        );
      })}
    </div>
  );
}

/** Arrow keys walk the rows; with the detail panel open they also move the selection. */
function handleRowNavigation(event: KeyboardEvent<HTMLDivElement>, followSelection: boolean) {
  if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
  const current = (event.target as HTMLElement).closest<HTMLElement>("button[data-log-entry-id]");
  if (!current) return;
  const rows = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("button[data-log-entry-id]"));
  const next = rows[rows.indexOf(current) + (event.key === "ArrowDown" ? 1 : -1)];
  if (!next) return;
  event.preventDefault();
  next.focus();
  next.scrollIntoView({ block: "nearest" });
  if (followSelection) next.click();
}

type LogStreamProps = {
  entries: AdminLogEntry[];
  meta: AdminLogMeta | null;
  viewKey: string;
  loading: boolean;
  busy: boolean;
  error: string;
  hasFilters: boolean;
  showRaw: boolean;
  hasOlder: boolean;
  loadingOlder: boolean;
  refreshing: boolean;
  viewingHistory: boolean;
  onLoadOlder: () => void;
  onReturnToLatest: () => void;
  selectedId: number | null;
  onSelect: (entry: AdminLogEntry) => void;
};

export function LogStream({
  entries,
  meta,
  viewKey,
  loading,
  busy,
  error,
  hasFilters,
  showRaw,
  hasOlder,
  loadingOlder,
  refreshing,
  viewingHistory,
  onLoadOlder,
  onReturnToLatest,
  selectedId,
  onSelect,
}: LogStreamProps) {
  const {
    viewportRef,
    visibleEntries,
    hiddenEntryCount,
    canLoadMore,
    followTail,
    handleViewportScroll,
    enableFollowTail,
  } = useLogScroller({ entries, loading, viewKey, showRawLogs: showRaw });

  // Remember the newest record seen when the reader left the tail, to count what arrived since.
  const [tailAnchorId, setTailAnchorId] = useState<number | null>(null);
  const lastId = entries.length > 0 ? entries[entries.length - 1].id : null;
  useEffect(() => {
    setTailAnchorId((current) => (followTail ? null : (current ?? lastId)));
  }, [followTail, lastId]);
  const unseenCount = useMemo(() => {
    if (tailAnchorId === null) return 0;
    let count = 0;
    for (let index = entries.length - 1; index >= 0 && entries[index].id > tailAnchorId; index -= 1) count += 1;
    return count;
  }, [entries, tailAnchorId]);

  const rawText = useMemo(() => (showRaw ? visibleEntries.map(formatRawLine).join("\n") : ""), [showRaw, visibleEntries]);
  const showReturn = viewingHistory || (!followTail && visibleEntries.length > 0);

  return (
    <section className="admin-log-stream" aria-label="日志列表">
      <div
        ref={viewportRef}
        className="admin-log-stream__viewport"
        role="log"
        aria-label="日志条目"
        aria-busy={busy}
        onScroll={handleViewportScroll}
        onKeyDown={(event) => handleRowNavigation(event, selectedId !== null)}
      >
        {hasOlder && !canLoadMore && (
          <div className="admin-log-history">
            <Button
              variant="ghost"
              size="sm"
              icon={<ChevronUp size={14} aria-hidden="true" />}
              label={loadingOlder ? "加载中" : "加载更早的日志"}
              isLoading={loadingOlder}
              isDisabled={loadingOlder || refreshing}
              onClick={onLoadOlder}
            />
          </div>
        )}
        {busy && visibleEntries.length === 0 ? (
          <div className="admin-log-placeholder" role="status">正在加载日志</div>
        ) : visibleEntries.length === 0 ? (
          !error && (
            <div className="admin-log-placeholder">
              {viewingHistory
                ? "没有更早的日志"
                : hasFilters
                  ? "没有符合当前筛选条件的日志"
                  : "当前还没有产生可显示的日志"}
            </div>
          )
        ) : (
          <>
            {canLoadMore && <div className="admin-log-load-more">向上滚动加载更多</div>}
            {showRaw ? (
              <pre className="admin-log-raw" spellCheck={false}>{rawText}</pre>
            ) : (
              <LogRows entries={visibleEntries} selectedId={selectedId} onSelect={onSelect} />
            )}
          </>
        )}
      </div>

      <div className={`admin-log-return${showReturn ? " is-visible" : ""}`} aria-hidden={!showReturn}>
        <Button
          variant="secondary"
          size="sm"
          elevation="med"
          tabIndex={showReturn ? undefined : -1}
          icon={<ChevronDown size={15} aria-hidden="true" />}
          label={unseenCount > 0 ? `${unseenCount.toLocaleString()} 条新日志` : "回到最新"}
          onClick={viewingHistory ? onReturnToLatest : enableFollowTail}
        />
      </div>

      <footer className="admin-log-statusbar">
        <span>
          显示 {visibleEntries.length.toLocaleString()}
          {hiddenEntryCount > 0 && ` / ${entries.length.toLocaleString()}`} 条
        </span>
        {meta && (
          <span className="admin-log-statusbar__store">
            <span>共 {meta.totalCount.toLocaleString()} 条</span>
            <span className="admin-log-statusbar__usage" title="日志存储占用">
              <span
                className="admin-log-statusbar__meter"
                style={{ "--usage": `${Math.min(100, (meta.storageBytes / Math.max(meta.maxStorageBytes, 1)) * 100)}%` } as CSSProperties}
                aria-hidden="true"
              />
              {formatBytes(meta.storageBytes)} / {formatBytes(meta.maxStorageBytes)}
            </span>
            <span className="admin-log-statusbar__optional">保留 {meta.retentionDays} 天</span>
            <span className="admin-log-statusbar__optional">记录级别 {levelLabels[meta.level] ?? meta.level}</span>
          </span>
        )}
      </footer>
    </section>
  );
}
