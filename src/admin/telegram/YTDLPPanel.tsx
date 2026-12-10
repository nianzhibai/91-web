import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Check, CheckCircle2, Circle, CircleAlert, Link2, Loader2, Trash2 } from "lucide-react";
import { Badge } from "@astryxdesign/core/Badge";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Link } from "@astryxdesign/core/Link";
import { TextArea } from "@astryxdesign/core/TextArea";
import { TextInput } from "@astryxdesign/core/TextInput";
import * as api from "../api";
import { useAdminRouteActive } from "../AdminRouteCache";
import { ConfirmModal } from "../ConfirmModal";
import { Modal } from "../Modal";
import { useAdminResource } from "../useAdminResource";
import { useToast } from "@/components/ToastContext";

const UP_TO_DATE_FEEDBACK_MS = 2000;

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

export function formatJSRuntime(runtime?: string, version?: string): string {
  const name = runtime?.trim() ?? "";
  if (!name) return "—";

  const firstLine = version?.trim().split(/\r?\n/, 1)[0]?.trim() ?? "";
  if (!firstLine) return name;

  const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // Runtimes like Deno/QuickJS echo their own name and target triple in `--version`.
  const normalized = firstLine
    .replace(new RegExp(`^${escapedName}(?:\\s+version)?(?:\\s+|$)`, "i"), "")
    .replace(/\s*\([^)]*\)\s*$/, "")
    .trim();

  return normalized ? `${name} ${normalized}` : name;
}

export function YTDLPPanel() {
  const active = useAdminRouteActive();
  const { show } = useToast();
  const statusResource = useAdminResource<api.YTDLPStatus | null>(
    (signal) => api.getYTDLPStatus(signal),
    { queryKey: "ytdlp-status", active, initialData: null, intervalMs: null },
  );
  const status = statusResource.data;
  const [busy, setBusy] = useState<"" | "check" | "update">("");
  // An available update turns the check button into the update action; an
  // up-to-date result is confirmed on the button itself, like the connection test.
  const [latestVersion, setLatestVersion] = useState("");
  const [upToDate, setUpToDate] = useState(false);
  const [cookiesOpen, setCookiesOpen] = useState(false);

  useEffect(() => {
    if (!upToDate) return;
    const timer = window.setTimeout(() => setUpToDate(false), UP_TO_DATE_FEEDBACK_MS);
    return () => window.clearTimeout(timer);
  }, [upToDate]);

  async function checkUpdate() {
    setBusy("check");
    setUpToDate(false);
    try {
      const result = await api.checkYTDLPUpdate();
      if (!result.hasUpdate) setUpToDate(true);
      else if (result.canUpdate) setLatestVersion(result.latestVersion);
      else show(`发现新版本 ${result.latestVersion}，当前安装方式不支持自动更新`, "info");
    } catch (error) {
      show(errorMessage(error, "检查更新失败"), "error");
    } finally {
      setBusy("");
    }
  }

  async function update() {
    setBusy("update");
    try {
      const result = await api.updateYTDLP();
      setLatestVersion("");
      show(result.updated ? `已更新到 ${result.currentVersion}` : "已是最新版本", "success");
      await statusResource.invalidate();
    } catch (error) {
      show(errorMessage(error, "更新失败"), "error");
    } finally {
      setBusy("");
    }
  }

  function handleCookieSaved(entry: api.YTDLPCookieEntry) {
    statusResource.setData((current) =>
      current
        ? {
            ...current,
            cookies: [
              ...current.cookies.filter((item) => item.domain !== entry.domain),
              entry,
            ].sort((left, right) => left.domain.localeCompare(right.domain)),
          }
        : current,
    );
    void statusResource.invalidate();
  }

  function handleCookieDeleted(domain: string) {
    statusResource.setData((current) =>
      current
        ? {
            ...current,
            cookies: current.cookies.filter((item) => item.domain !== domain),
          }
        : current,
    );
    void statusResource.invalidate();
  }

  const loading = !status && !statusResource.error;
  const unavailableError = !!status && !status.available && status.enabled;
  const StatusIcon = loading
    ? Loader2
    : status?.available
      ? CheckCircle2
      : unavailableError
        ? CircleAlert
        : Circle;
  const updateTarget =
    status?.available && latestVersion && latestVersion !== status.version
      ? latestVersion
      : "";
  const cookieCount = status?.cookies.length ?? 0;

  return (
    <section className="tg-panel tg-ytdlp-panel" aria-labelledby="tg-ytdlp-panel-title" aria-busy={loading}>
      <div className="tg-heading">
        <h3 id="tg-ytdlp-panel-title">
          <Link2 size={16} aria-hidden="true" />外链解析
          {status && !status.enabled && <Badge variant="neutral" label="未启用" />}
        </h3>
        {updateTarget ? (
          <Button
            variant="primary"
            size="sm"
            label={`更新到 ${updateTarget}`}
            isLoading={busy === "update"}
            isDisabled={!!busy || !status?.available}
            onClick={() => void update()}
          />
        ) : (
          <Button
            variant="secondary"
            size="sm"
            label={upToDate ? "已是最新" : "检查更新"}
            icon={upToDate ? <Check size={14} aria-hidden="true" /> : undefined}
            isLoading={busy === "check"}
            isDisabled={!!busy || !status?.available}
            onClick={() => void checkUpdate()}
          />
        )}
        <span className="sr-only" role="status" aria-live="polite">
          {upToDate ? "已是最新" : ""}
        </span>
      </div>
      {statusResource.error && (
        <div className="tg-actions">
          <Banner
            status="error"
            title={statusResource.error}
            endContent={
              <Button variant="secondary" size="sm" label="重试" onClick={() => void statusResource.refresh()} />
            }
          />
        </div>
      )}
      <p
        role="status"
        className={`tg-status ${status?.available ? "is-connected" : unavailableError ? "is-error" : ""}`}
      >
        <StatusIcon size={17} className={loading ? "tg-spin" : undefined} aria-hidden="true" />
        {loading ? "正在读取状态…" : status?.available ? "yt-dlp 可用" : "yt-dlp 不可用"}
        {status?.version && <span>{status.version}</span>}
      </p>
      {status && !status.available && status.error && (
        <p className={unavailableError ? "tg-error" : "tg-note"}>{status.error}</p>
      )}
      <dl className="tg-connection-metrics">
        <div>
          <dt>程序</dt>
          <dd title={status?.binaryPath}>{status?.binaryPath || "—"}</dd>
        </div>
        <div>
          <dt>JS 运行时</dt>
          <dd title={status?.jsRuntimePath}>
            {formatJSRuntime(status?.jsRuntime, status?.jsRuntimeVersion)}
          </dd>
        </div>
        <div>
          <dt>Cookies</dt>
          <dd className="tg-metric-action">
            {status ? (
              <Link onClick={() => setCookiesOpen(true)}>
                {cookieCount ? `${cookieCount} 个站点` : "添加"}
              </Link>
            ) : (
              "—"
            )}
          </dd>
        </div>
      </dl>
      <CookiesDialog
        open={cookiesOpen}
        cookies={status?.cookies ?? []}
        onClose={() => setCookiesOpen(false)}
        onSaved={handleCookieSaved}
        onDeleted={handleCookieDeleted}
      />
    </section>
  );
}

function CookiesDialog({
  open,
  cookies,
  onClose,
  onSaved,
  onDeleted,
}: {
  open: boolean;
  cookies: api.YTDLPCookieEntry[];
  onClose: () => void;
  onSaved: (entry: api.YTDLPCookieEntry) => void;
  onDeleted: (domain: string) => void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  // An empty list opens straight into the add form.
  const [adding, setAdding] = useState(false);
  const [domain, setDomain] = useState("");
  const [content, setContent] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const showForm = adding || cookies.length === 0;

  function resetForm() {
    setDomain("");
    setContent("");
    setError("");
  }

  function close() {
    if (saving || deleting) return;
    resetForm();
    setAdding(false);
    setPendingDelete(null);
    setDeleteError("");
    onClose();
  }

  async function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      setContent(await file.text());
      setError("");
    } catch {
      setError("无法读取所选文件");
    }
  }

  async function save() {
    setSaving(true);
    setError("");
    try {
      const saved = await api.saveYTDLPCookie(domain.trim(), content);
      onSaved(saved);
      resetForm();
      setAdding(false);
    } catch (err) {
      setError(errorMessage(err, "保存失败"));
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    const target = pendingDelete;
    setDeleting(true);
    setDeleteError("");
    try {
      await api.deleteYTDLPCookie(target);
      setPendingDelete(null);
      onDeleted(target);
    } catch (err) {
      setDeleteError(errorMessage(err, "删除失败"));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <Modal
        open={open}
        title={showForm ? "添加 Cookies" : "Cookies"}
        onClose={close}
        error={error}
        footer={
          showForm ? (
            <>
              <Button
                variant="ghost"
                label="从文件读取"
                className="tg-cookie-file"
                isDisabled={saving}
                onClick={() => fileInput.current?.click()}
              />
              <Button
                variant="secondary"
                label={cookies.length ? "返回" : "取消"}
                isDisabled={saving}
                onClick={() => {
                  resetForm();
                  if (cookies.length) setAdding(false);
                  else close();
                }}
              />
              <Button
                variant="primary"
                label="保存"
                isLoading={saving}
                isDisabled={saving || !domain.trim() || !content.trim()}
                onClick={() => void save()}
              />
            </>
          ) : (
            <>
              <Button variant="secondary" label="关闭" onClick={close} />
              <Button variant="primary" label="添加" onClick={() => setAdding(true)} />
            </>
          )
        }
      >
        {showForm ? (
          <div className="tg-cookie-editor">
            <TextInput
              label="域名"
              value={domain}
              onChange={setDomain}
              placeholder="youtube.com"
              autoComplete="off"
              hasSpellCheck={false}
              isDisabled={saving}
              width="100%"
            />
            <TextArea
              label="内容"
              value={content}
              onChange={setContent}
              placeholder="粘贴 cookies.txt"
              autoComplete="off"
              hasSpellCheck={false}
              isDisabled={saving}
              width="100%"
            />
            <input
              ref={fileInput}
              type="file"
              accept=".txt,text/plain"
              onChange={(event) => void chooseFile(event)}
              hidden
            />
          </div>
        ) : (
          <ul className="tg-cookie-list">
            {cookies.map((entry) => (
              <li key={entry.domain}>
                <strong>{entry.domain}</strong>
                <time dateTime={entry.updatedAt}>
                  {new Date(entry.updatedAt).toLocaleDateString()}
                </time>
                <IconButton
                  variant="ghost"
                  size="sm"
                  label={`删除 ${entry.domain}`}
                  tooltip="删除"
                  icon={<Trash2 size={14} aria-hidden="true" />}
                  onClick={() => {
                    setDeleteError("");
                    setPendingDelete(entry.domain);
                  }}
                />
              </li>
            ))}
          </ul>
        )}
      </Modal>
      <ConfirmModal
        open={pendingDelete !== null}
        title="删除 Cookies"
        message={`删除 ${pendingDelete ?? ""} 的 Cookies？`}
        confirmText="删除"
        hideIcon
        danger
        loading={deleting}
        error={deleteError}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void confirmDelete()}
      />
    </>
  );
}
