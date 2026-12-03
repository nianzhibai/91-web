import { type ReactNode, useEffect, useState } from "react";
import { Braces, Copy, ListFilter, X } from "lucide-react";
import { IconButton } from "@astryxdesign/core/IconButton";
import { CopyButton } from "@/components/CopyButton";
import type { AdminLogEntry } from "../api";
import { formatBytes } from "../storageFormat";
import {
  contextKeys,
  formatAttrValue,
  formatComponentLabel,
  formatDurationMs,
  formatLogTimestamp,
  formatRawLine,
  levelLabels,
  sourceLabels,
} from "./logFormat";
import { type LogPivot, pivotKeys } from "./logFilters";

function isPivotKey(key: string): key is LogPivot["key"] {
  return (pivotKeys as readonly string[]).includes(key);
}

function Field({ name, children, action }: { name: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="admin-log-field">
      <dt>{name}</dt>
      <dd>
        <span className="admin-log-field__value">{children}</span>
        {action}
      </dd>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="admin-log-detail__section">
      <h3>{title}</h3>
      {children}
    </section>
  );
}

function DetailContent({
  entry,
  onPivot,
  onComponent,
}: {
  entry: AdminLogEntry;
  onPivot: (pivot: LogPivot) => void;
  onComponent: (component: string) => void;
}) {
  const { http } = entry;
  const context = contextKeys.filter((key) => entry[key]);
  const attrs = entry.attrs ? Object.keys(entry.attrs).sort() : [];

  return (
    <>
      {http ? (
        <Section title="请求">
          <p className="admin-log-detail__request">
            <span className="admin-log-row__origin is-method">{http.method}</span>
            <span>{http.path}</span>
          </p>
          <dl className="admin-log-fields">
            <Field name="状态码">
              <span className={`admin-log-status is-${Math.floor(http.status / 100)}xx`}>{http.status}</span>
            </Field>
            <Field name="耗时">{formatDurationMs(http.durationMs)}</Field>
            <Field name="响应大小">{formatBytes(http.bytes)}</Field>
            {http.remote && <Field name="客户端">{http.remote}</Field>}
            {http.route && http.route !== http.path && <Field name="路由">{http.route}</Field>}
          </dl>
        </Section>
      ) : (
        <Section title="消息">
          <p className="admin-log-detail__message">{entry.message || "（无消息）"}</p>
          {entry.error && <p className="admin-log-detail__error">{entry.error}</p>}
        </Section>
      )}

      {context.length > 0 && (
        <Section title="关联字段">
          <dl className="admin-log-fields">
            {context.map((key) => {
              const value = entry[key]!;
              const filter = isPivotKey(key)
                ? { label: `只看此 ${key} 的日志`, run: () => onPivot({ key, value }) }
                : key === "component"
                  ? { label: "只看此组件的日志", run: () => onComponent(value) }
                  : null;
              const displayValue =
                key === "component" && formatComponentLabel(value) !== value
                  ? `${formatComponentLabel(value)} (${value})`
                  : value;
              return (
                <Field
                  key={key}
                  name={key}
                  action={
                    filter && (
                      <IconButton
                        variant="ghost"
                        size="sm"
                        className="admin-log-field__action"
                        icon={<ListFilter size={14} aria-hidden="true" />}
                        label={filter.label}
                        tooltip={filter.label}
                        onClick={filter.run}
                      />
                    )
                  }
                >
                  {displayValue}
                </Field>
              );
            })}
          </dl>
        </Section>
      )}

      {attrs.length > 0 && (
        <Section title="附加字段">
          <dl className="admin-log-fields">
            {attrs.map((key) => (
              <Field key={key} name={key}>{formatAttrValue(entry.attrs![key])}</Field>
            ))}
          </dl>
        </Section>
      )}

      {entry.stack && (
        <Section title="错误堆栈">
          <pre className="admin-log-detail__stack">{entry.stack}</pre>
        </Section>
      )}
    </>
  );
}

type LogDetailPanelProps = {
  entry: AdminLogEntry | null;
  onClose: () => void;
  onPivot: (pivot: LogPivot) => void;
  onComponent: (component: string) => void;
};

/**
 * Stays mounted with the last record while it closes so the panel can slide
 * out instead of vanishing.
 */
export function LogDetailPanel({ entry, onClose, onPivot, onComponent }: LogDetailPanelProps) {
  const [shown, setShown] = useState(entry);
  useEffect(() => {
    if (entry) setShown(entry);
  }, [entry]);
  const open = entry !== null;
  const current = entry ?? shown;

  return (
    <>
      <button
        type="button"
        className={`admin-log-detail-backdrop${open ? " is-open" : ""}`}
        aria-label="关闭日志详情"
        tabIndex={-1}
        onClick={onClose}
      />
      <aside className={`admin-log-detail${open ? " is-open" : ""}`} aria-label="日志详情" inert={!open}>
        {current && (
          <div className="admin-log-detail__inner">
            <header className="admin-log-detail__header">
              <div className="admin-log-detail__heading">
                <span className={`admin-log-level is-${current.level}`}>{levelLabels[current.level]}</span>
                <span className="admin-log-detail__source">{sourceLabels[current.source]}</span>
                <time dateTime={current.timestamp}>{formatLogTimestamp(current.timestamp)}</time>
              </div>
              <IconButton
                variant="ghost"
                size="sm"
                icon={<X size={16} aria-hidden="true" />}
                label="关闭详情"
                tooltip="关闭（Esc）"
                onClick={onClose}
              />
            </header>

            <div className="admin-log-detail__body">
              <DetailContent entry={current} onPivot={onPivot} onComponent={onComponent} />
            </div>

            <footer className="admin-log-detail__footer">
              <CopyButton
                key={`text-${current.id}`}
                variant="secondary"
                size="sm"
                icon={<Copy size={14} aria-hidden="true" />}
                label="复制文本"
                text={() => formatRawLine(current)}
              />
              <CopyButton
                key={`json-${current.id}`}
                variant="secondary"
                size="sm"
                icon={<Braces size={14} aria-hidden="true" />}
                label="复制 JSON"
                text={() => JSON.stringify(current, null, 2)}
              />
            </footer>
          </div>
        )}
      </aside>
    </>
  );
}
