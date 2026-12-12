import { useEffect, useState } from "react";
import { Navigate } from "react-router";
import {
  Check,
  CheckCircle2,
  CircleAlert,
  Circle,
  Loader2,
  Clock3,
  HardDrive,
  History,
  Link2,
  Radio,
  RotateCw,
  UserRound,
} from "lucide-react";
import { Badge, type BadgeVariant } from "@astryxdesign/core/Badge";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Selector } from "@astryxdesign/core/Selector";
import * as api from "./api";
import { AdminPagination } from "./AdminPagination";
import { useAdminRouteActive } from "./AdminRouteCache";
import { useToast } from "@/components/ToastContext";
import { TelegramIcon } from "@/components/icons/TelegramIcon";
import { formatBytes } from "./storageFormat";
import { formatRecentTime } from "@/lib/format";
import { importStageLabel } from "./telegram/config";
import { useTelegramAvailability } from "./telegram/useTelegramAvailability";
import { useTelegramStatus } from "./telegram/TelegramStatusProvider";
import { useAdminResource } from "./useAdminResource";
import { TelegramUploadSettings } from "./telegram/TelegramUploadSettings";
import { YTDLPPanel } from "./telegram/YTDLPPanel";
import "@/styles/telegram.css";

const RECENT_IMPORT_LIMIT = 32;
const IMPORT_PAGE_SIZE = 8;
const activeImportStates = new Set([
  "queued",
  "downloading",
  "validating",
  "saving",
]);

const stateLabels: Record<string, string> = {
  disabled: "未启用",
  connecting: "连接中",
  connected: "连接正常",
  error: "连接异常",
  needs_reconnect: "等待恢复接收",
};
const dateLabel = (value?: string) =>
  !value || value.startsWith("0001-")
    ? "尚无记录"
    : new Date(value).toLocaleString();

function telegramJobBadgeVariant(state: string): BadgeVariant {
  if (state === "completed") return "success";
  if (state === "failed") return "error";
  if (activeImportStates.has(state)) return "info";
  return "neutral";
}

const TEST_PASSED_FEEDBACK_MS = 2000;

export function TelegramPage() {
  const active = useAdminRouteActive();
  const { enabled, error } = useTelegramAvailability();
  if (enabled === false) {
    return active ? (
      <Navigate to="/admin/settings?section=telegram" replace />
    ) : null;
  }
  if (enabled === null) {
    if (!error) return null;
    return (
      <div className="admin-page telegram-page">
        <Banner
          status="error"
          title={error}
          endContent={
            <Button
              href="/admin/settings?section=telegram"
              variant="secondary"
              size="sm"
              label="前往 Telegram 配置"
            />
          }
        />
      </div>
    );
  }
  return <TelegramWorkspace />;
}

function TelegramWorkspace() {
  const active = useAdminRouteActive();
  const { show } = useToast();
  const statusResource = useTelegramStatus();
  // source=telegram already includes the yt-dlp links the bot received.
  const jobsResource = useAdminResource((signal) => api.listTelegramImports(RECENT_IMPORT_LIMIT, signal), {
    queryKey: "telegram-imports", active, initialData: [],
    intervalMs: (items) => items.some((job) => activeImportStates.has(job.state)) ? 5000 : 15_000,
  });
  const status = statusResource.data;
  const jobs = jobsResource.data.slice(0, RECENT_IMPORT_LIMIT);
  const loading = jobsResource.loading;
  const error = jobsResource.error;
  const [filter, setFilter] = useState("");
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState("");
  // A passing test changes nothing on screen, so the button itself confirms it.
  const [testPassed, setTestPassed] = useState(false);
  useEffect(() => {
    if (!testPassed) return;
    const timer = window.setTimeout(() => setTestPassed(false), TEST_PASSED_FEEDBACK_MS);
    return () => window.clearTimeout(timer);
  }, [testPassed]);

  const filteredJobs = jobs.filter(
    (job) =>
      !filter ||
      (filter === "active"
        ? activeImportStates.has(job.state)
        : job.state === filter),
  );
  const totalPages = Math.max(1, Math.ceil(filteredJobs.length / IMPORT_PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageStart = (currentPage - 1) * IMPORT_PAGE_SIZE;
  const pagedJobs = filteredJobs.slice(pageStart, pageStart + IMPORT_PAGE_SIZE);

  useEffect(() => {
    setPage((current) => Math.min(current, totalPages));
  }, [totalPages]);

  async function run(name: string, action: () => Promise<void>, target: "status" | "jobs" = "status") {
    setBusy(name);
    try {
      await action();
      await (target === "jobs" ? jobsResource : statusResource).invalidate();
      return true;
    } catch (err) {
      show(err instanceof Error ? err.message : "操作失败", "error");
      return false;
    } finally {
      setBusy("");
    }
  }
  const connection = status?.connection;
  const connectionError =
    !!connection &&
    ["error", "conflict", "needs_reconnect"].includes(connection.state);
  const connecting = !connection || connection.state === "connecting";
  const StatusIcon =
    connection?.state === "connected"
      ? CheckCircle2
      : connectionError
        ? CircleAlert
        : connecting
          ? Loader2
          : Circle;

  return (
    <div className="admin-page telegram-page">
      {[statusResource, jobsResource].map((resource, index) => resource.error && (
        <div className="tg-actions" key={index}>
          <Banner
            status="error"
            title={resource.error}
            endContent={
              <Button variant="secondary" size="sm" label="重试" onClick={() => void resource.refresh()} />
            }
          />
        </div>
      ))}
      <div className="tg-overview">
        <section className="tg-panel" aria-labelledby="tg-connection">
          <div className="tg-heading">
            <h3 id="tg-connection">
              <Radio size={16} aria-hidden="true" />连接状态
            </h3>
            <Button
              variant="secondary"
              size="sm"
              isLoading={busy === "test"}
              isDisabled={!!busy || !connection?.enabled}
              icon={testPassed ? <Check size={14} aria-hidden="true" /> : undefined}
              label={testPassed ? "连接正常" : "测试连接"}
              onClick={async () => {
                setTestPassed(false);
                const passed = await run("test", async () => {
                  await api.testTelegram();
                });
                setTestPassed(passed);
              }}
            />
            <span className="sr-only" role="status" aria-live="polite">
              {testPassed ? "连接正常" : ""}
            </span>
          </div>
          <p
            role="status"
            className={`tg-status ${connection?.state === "connected" ? "is-connected" : connectionError ? "is-error" : ""}`}
          >
            <StatusIcon
              size={17}
              className={connecting ? "tg-spin" : undefined}
              aria-hidden="true"
            />
            {connection
              ? (stateLabels[connection.state] ?? connection.state)
              : "正在读取状态…"}
            {connection?.username && <span>@{connection.username}</span>}
          </p>
          <dl className="tg-connection-metrics">
            <div>
              <dt>最近连接</dt>
              <dd>{dateLabel(connection?.lastConnected)}</dd>
            </div>
            <div>
              <dt>最近消息</dt>
              <dd>{dateLabel(connection?.lastMessage)}</dd>
            </div>
            <div>
              <dt>存储可用</dt>
              <dd>
                {connection ? formatBytes(connection.cacheAvailableBytes) : "—"}
              </dd>
            </div>
          </dl>
          {!!connection?.notificationFailures && (
            <p className="tg-note">
              有 {connection.notificationFailures}{" "}
              条结果通知发送失败，视频保存结果不受影响。
            </p>
          )}
          {connection?.state === "needs_reconnect" && (
            <div className="tg-actions tg-panel-footer">
              <Button
                variant="secondary"
                size="sm"
                isDisabled={!!busy}
                isLoading={busy === "resume"}
                label="恢复接收"
                onClick={() =>
                  void run("resume", async () => {
                    await api.resumeTelegram();
                  })
                }
              />
            </div>
          )}
        </section>
        <YTDLPPanel />
      </div>
      <TelegramUploadSettings />
      <section className="tg-panel" aria-labelledby="tg-jobs">
        <div className="tg-heading">
          <h3 id="tg-jobs">
            <History size={16} aria-hidden="true" />最近导入
          </h3>
          <Selector
            label="任务状态"
            isLabelHidden
            size="sm"
            value={filter}
            options={[
              { value: "", label: "全部状态" },
              { value: "active", label: "处理中" },
              { value: "completed", label: "已保存" },
              { value: "failed", label: "失败" },
            ]}
            onChange={(next) => {
              setFilter(next);
              setPage(1);
            }}
          />
        </div>
        {loading ? (
          <p className="tg-empty" role="status">
            正在加载记录…
          </p>
        ) : (
          !filteredJobs.length &&
          !error && (
            <div className="tg-empty">
              <p>{filter ? "暂无记录" : "暂无导入记录"}</p>
            </div>
          )
        )}
        <div className="tg-jobs" hidden={loading}>
          {pagedJobs.map((job) => {
            const isLink = job.sourceKind === "ytdlp";
            const SourceIcon = isLink ? Link2 : TelegramIcon;
            const createdAt = formatRecentTime(job.createdAt);
            const transferring =
              job.state === "downloading" && job.totalBytes > 0 && job.bytesDownloaded > 0;
            const percent = transferring
              ? Math.min(100, Math.max(0, (job.bytesDownloaded / job.totalBytes) * 100))
              : 0;
            return (
              <article key={job.id} className="tg-job">
                <div className="tg-job-source" aria-hidden="true">
                  <SourceIcon size={isLink ? 18 : 20} />
                </div>
                <div className="tg-job-body">
                  <div className="tg-job-head">
                    <h4 className="tg-job-title" title={job.title || undefined}>
                      {job.title || "未命名视频"}
                    </h4>
                    <Badge
                      variant={telegramJobBadgeVariant(job.state)}
                      label={importStageLabel(job)}
                    />
                  </div>
                  <ul className="tg-job-meta">
                    <li className="tg-job-origin">
                      {isLink ? job.sourceLabel || "外部链接" : "Telegram"}
                    </li>
                    {job.totalBytes > 0 && !transferring && (
                      <li>
                        <HardDrive size={13} aria-hidden="true" />
                        {formatBytes(job.totalBytes)}
                      </li>
                    )}
                    {createdAt && (
                      <li>
                        <Clock3 size={13} aria-hidden="true" />
                        <time dateTime={job.createdAt} title={dateLabel(job.createdAt)}>
                          {createdAt}
                        </time>
                      </li>
                    )}
                    {job.senderId && (
                      <li title="发送者 Telegram ID">
                        <UserRound size={13} aria-hidden="true" />
                        {job.senderId}
                      </li>
                    )}
                    {job.retryCount > 0 && (
                      <li className="tg-job-retry">
                        <RotateCw size={13} aria-hidden="true" />
                        已重试 {job.retryCount} 次
                      </li>
                    )}
                  </ul>
                  {transferring && (
                    <div className="tg-job-progress">
                      <div
                        className="tg-job-progress-track"
                        role="progressbar"
                        aria-label="下载进度"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={Math.round(percent)}
                      >
                        <span style={{ width: `${percent}%` }} />
                      </div>
                      <span>
                        {formatBytes(job.bytesDownloaded)} / {formatBytes(job.totalBytes)}
                      </span>
                    </div>
                  )}
                  {job.error && (
                    <p className="tg-job-error">
                      <CircleAlert size={14} aria-hidden="true" />
                      <span>{job.error}</span>
                    </p>
                  )}
                </div>
                {(job.videoHref || job.canCancel || job.canRetry) && (
                  <div className="tg-job-actions">
                    {job.videoHref && (
                      <Button
                        href={job.videoHref}
                        variant="secondary"
                        size="sm"
                        label="打开视频"
                      />
                    )}
                    {job.canCancel && (
                      <Button
                        variant="secondary"
                        size="sm"
                        label="取消"
                        isDisabled={!!busy}
                        isLoading={busy === job.id}
                        onClick={() =>
                          void run(job.id, async () => {
                            await api.cancelImport(job.id);
                          }, "jobs")
                        }
                      />
                    )}
                    {job.canRetry && (
                      <Button
                        variant="secondary"
                        size="sm"
                        label="重试"
                        isDisabled={!!busy}
                        isLoading={busy === job.id}
                        onClick={() =>
                          void run(job.id, async () => {
                            await api.retryImport(job.id);
                          }, "jobs")
                        }
                      />
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>
      {totalPages > 1 && (
        <AdminPagination
          page={currentPage}
          totalPages={totalPages}
          total={filteredJobs.length}
          itemLabel="记录"
          pending={loading}
          onPage={setPage}
        />
      )}
    </div>
  );
}
