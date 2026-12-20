import {
  ChangeEvent,
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useBlocker } from "react-router";
import { CloudArrowUpIcon } from "@phosphor-icons/react/dist/csr/CloudArrowUp";
import { FileVideoIcon } from "@phosphor-icons/react/dist/csr/FileVideo";
import { LinkIcon } from "@phosphor-icons/react/dist/csr/Link";
import { XIcon } from "@phosphor-icons/react/dist/csr/X";
import { Badge, type BadgeVariant } from "@astryxdesign/core/Badge";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Field } from "@astryxdesign/core/Field";
import { ProgressBar } from "@astryxdesign/core/ProgressBar";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { TextInput } from "@astryxdesign/core/TextInput";
import { ToggleButton } from "@astryxdesign/core/ToggleButton";
import { AppShell } from "@/components/AppShell";
import { SectionHeader } from "@/components/SectionHeader";
import {
  cancelRemoteUpload,
  createRemoteUpload,
  fetchRemoteUploads,
  fetchUploadTags,
  type RemoteUploadJob,
  type RemoteUploadState,
} from "@/data/videos";
import { uploadVideoWithProgress, type UploadProgress } from "@/data/uploadVideo";
import { formatBytes } from "@/lib/format";
import { COMPACT_MOBILE_QUERY, useMediaQuery } from "@/lib/responsive";
import { defaultUploadTitleFromFileName } from "@/lib/uploadTitle";
import type { VideoItem } from "@/types";

const ACTIVE_REMOTE_STATES = new Set<RemoteUploadState>([
  "queued",
  "downloading",
  "validating",
  "saving",
]);
const REMOTE_STATE_LABELS: Record<RemoteUploadState, string> = {
  queued: "排队中",
  downloading: "下载中",
  validating: "校验中",
  saving: "入库中",
  completed: "已完成",
  failed: "失败",
  canceled: "已取消",
};

const REMOTE_STATE_BADGE_VARIANTS: Record<RemoteUploadState, BadgeVariant> = {
  queued: "neutral",
  downloading: "info",
  validating: "info",
  saving: "info",
  completed: "success",
  failed: "error",
  canceled: "neutral",
};

type UploadMode = "local" | "remote";

const LEAVE_DURING_UPLOAD_PROMPT = "视频仍在上传，离开页面会取消上传。确定离开吗？";

export default function UploadPage() {
  const compactMobile = useMediaQuery(COMPACT_MOBILE_QUERY);
  const [mode, setMode] = useState<UploadMode>("local");
  const [file, setFile] = useState<File | null>(null);
  const [remoteURL, setRemoteURL] = useState("");
  const [title, setTitle] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [uploadTagOptions, setUploadTagOptions] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<UploadProgress | null>(null);
  // Remounting the input clears its value so the same file can be picked again.
  const [fileInputKey, setFileInputKey] = useState(0);
  const uploadAbortRef = useRef<AbortController | null>(null);
  const [error, setError] = useState("");
  const [uploaded, setUploaded] = useState<VideoItem | null>(null);
  const [submittedJob, setSubmittedJob] = useState<RemoteUploadJob | null>(null);
  const [jobs, setJobs] = useState<RemoteUploadJob[]>([]);
  const [jobsLoading, setJobsLoading] = useState(true);
  const [jobsError, setJobsError] = useState("");
  const [cancelingIDs, setCancelingIDs] = useState<Set<string>>(new Set());
  const [pageVisible, setPageVisible] = useState(
    () => document.visibilityState !== "hidden"
  );

  useEffect(() => {
    document.title = "上传视频";
  }, []);

  const uploadTagsRequestRef = useRef(0);

  const refreshUploadTags = useCallback(async () => {
    const requestId = ++uploadTagsRequestRef.current;
    try {
      const availableTags = await fetchUploadTags();
      if (uploadTagsRequestRef.current !== requestId) return;
      const options = availableTags.map((tag) => tag.label);
      const availableLabels = new Set(options);
      setUploadTagOptions(options);
      setTags((current) => current.filter((tag) => availableLabels.has(tag)));
    } catch {
      // Keep any previously loaded tag options when a background refresh fails.
    }
  }, []);

  useEffect(() => {
    void refreshUploadTags();
    return () => {
      uploadTagsRequestRef.current += 1;
    };
  }, [refreshUploadTags]);

  const refreshJobs = useCallback(async () => {
    try {
      const nextJobs = await fetchRemoteUploads(20);
      setJobs(Array.isArray(nextJobs) ? nextJobs : []);
      setJobsError("");
    } catch (refreshError) {
      setJobsError(
        refreshError instanceof Error ? refreshError.message : "任务列表加载失败"
      );
    } finally {
      setJobsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshJobs();
  }, [refreshJobs]);

  useEffect(() => {
    function handleVisibilityChange() {
      const visible = document.visibilityState !== "hidden";
      setPageVisible(visible);
      if (visible) {
        void refreshJobs();
        void refreshUploadTags();
      }
    }
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [refreshJobs, refreshUploadTags]);

  // A local upload lives in this page's request; leaving cancels it.
  const localUploading = saving && mode === "local";
  useEffect(() => () => uploadAbortRef.current?.abort(), []);
  useEffect(() => {
    if (!localUploading) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [localUploading]);
  const leaveBlocker = useBlocker(localUploading);
  useEffect(() => {
    if (leaveBlocker.state !== "blocked") return;
    if (window.confirm(LEAVE_DURING_UPLOAD_PROMPT)) leaveBlocker.proceed();
    else leaveBlocker.reset();
  }, [leaveBlocker]);

  const hasActiveJobs = jobs.some((job) => ACTIVE_REMOTE_STATES.has(job.state));

  useEffect(() => {
    if (!pageVisible || !hasActiveJobs) return;
    const intervalID = window.setInterval(() => {
      if (document.visibilityState !== "hidden") {
        void refreshJobs();
      }
    }, 2000);
    return () => window.clearInterval(intervalID);
  }, [hasActiveJobs, pageVisible, refreshJobs]);

  const remoteURLValid = useMemo(() => isValidRemoteVideoURL(remoteURL), [remoteURL]);
  const submitDisabled =
    saving || (mode === "local" ? !file : !remoteURLValid);

  function changeMode(nextMode: UploadMode) {
    if (nextMode === mode || saving) return;
    setMode(nextMode);
    setFile(null);
    setRemoteURL("");
    setTitle("");
    setError("");
    setUploaded(null);
    setSubmittedJob(null);
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const nextFile = event.target.files?.[0] ?? null;
    setFile(nextFile);
    setTitle(nextFile ? defaultUploadTitleFromFileName(nextFile.name) : "");
    setUploaded(null);
    setSubmittedJob(null);
    setError("");
  }

  function toggleTag(tag: string) {
    setTags((current) =>
      current.includes(tag)
        ? current.filter((item) => item !== tag)
        : [...current, tag]
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitDisabled) return;
    setSaving(true);
    setError("");
    setUploaded(null);
    setSubmittedJob(null);
    const controller = new AbortController();
    uploadAbortRef.current = controller;
    try {
      if (mode === "local" && file) {
        setUploadProgress({ loaded: 0, total: file.size });
        const video = await uploadVideoWithProgress(
          { file, title, tags },
          { signal: controller.signal, onProgress: setUploadProgress }
        );
        setUploaded(video);
        setFile(null);
        setFileInputKey((key) => key + 1);
      } else if (mode === "remote") {
        const job = await createRemoteUpload({ url: remoteURL, title, tags });
        setSubmittedJob(job);
        setJobs((current) => [
          job,
          ...current.filter((item) => item.id !== job.id),
        ].slice(0, 20));
        setRemoteURL("");
      }
      setTitle("");
      setTags([]);
    } catch (submitError) {
      if (controller.signal.aborted) return;
      setError(
        submitError instanceof Error
          ? submitError.message
          : mode === "remote"
            ? "创建直链任务失败"
            : "上传失败，请检查文件格式后重试"
      );
    } finally {
      if (uploadAbortRef.current === controller) uploadAbortRef.current = null;
      if (!controller.signal.aborted) {
        setSaving(false);
        setUploadProgress(null);
      }
    }
  }

  function cancelLocalUpload() {
    uploadAbortRef.current?.abort();
    uploadAbortRef.current = null;
    setSaving(false);
    setUploadProgress(null);
  }

  async function handleCancel(jobID: string) {
    setCancelingIDs((current) => new Set(current).add(jobID));
    try {
      const updated = await cancelRemoteUpload(jobID);
      setJobs((current) =>
        current.map((item) => (item.id === updated.id ? updated : item))
      );
      setJobsError("");
      void refreshJobs();
    } catch (cancelError) {
      setJobsError(
        cancelError instanceof Error ? cancelError.message : "取消任务失败"
      );
    } finally {
      setCancelingIDs((current) => {
        const next = new Set(current);
        next.delete(jobID);
        return next;
      });
    }
  }

  return (
    <AppShell>
      <div className="container page-section upload-page">
        <SectionHeader title="上传视频" />
        <Card className="upload-panel" padding={5}>
          <form className="upload-panel__form" onSubmit={handleSubmit}>
            <div className="upload-mode-switch">
              <SegmentedControl
                label="上传方式"
                size="md"
                layout={compactMobile ? "fill" : "hug"}
                value={mode}
                isDisabled={saving}
                onChange={(next) => changeMode(next as UploadMode)}
              >
                <SegmentedControlItem value="local" label="本地文件" />
                <SegmentedControlItem value="remote" label="视频直链" />
              </SegmentedControl>
            </div>

            {mode === "local" ? (
              <label
                key="local-upload-file"
                className={`upload-drop${file ? " has-file" : ""}`}
              >
                <input
                  key={fileInputKey}
                  type="file"
                  disabled={saving}
                  accept="video/*,.avi,.mkv,.mov,.mp4,.webm"
                  onChange={handleFileChange}
                />
                <span className="upload-drop__icon">
                  {file ? <FileVideoIcon size={26} /> : <CloudArrowUpIcon size={26} />}
                </span>
                <span className="upload-drop__title">
                  {file ? file.name : "点击选择视频文件"}
                </span>
                {file ? (
                  <span className="upload-drop__hint">
                    {`${formatBytes(file.size)} · 点击更换`}
                  </span>
                ) : null}
              </label>
            ) : (
              <div key="remote-upload-url" className="upload-field upload-remote-url">
                <TextInput
                  type="url"
                  inputMode="url"
                  label="视频直链"
                  startIcon={<LinkIcon size={18} aria-hidden="true" />}
                  value={remoteURL}
                  onChange={(nextValue) => {
                    setRemoteURL(nextValue);
                    setError("");
                    setSubmittedJob(null);
                  }}
                  placeholder="https://example.com/video.mp4"
                  autoComplete="url"
                  isRequired
                />
              </div>
            )}

            <div className="upload-field">
              <TextInput
                label="视频名"
                value={title}
                onChange={(nextValue) => setTitle(nextValue.slice(0, 120))}
                placeholder={
                  mode === "local"
                    ? "选择文件后自动填入"
                    : "可选，留空时从远程文件名生成"
                }
              />
            </div>

            {uploadTagOptions.length > 0 ? (
              <Field
                label="标签"
                inputID="upload-tags"
                labelID="upload-tags-label"
                isGroupLabel
              >
                <div
                  id="upload-tags"
                  className="upload-tags"
                  role="group"
                  aria-labelledby="upload-tags-label"
                >
                  {uploadTagOptions.map((tag) => {
                    const active = tags.includes(tag);
                    return (
                      <ToggleButton
                        key={tag}
                        className={`tag-chip${active ? " is-active" : ""}`}
                        size="sm"
                        label={tag}
                        isPressed={active}
                        onPressedChange={() => toggleTag(tag)}
                      />
                    );
                  })}
                </div>
              </Field>
            ) : null}

            {error ? <Banner status="error" title={error} /> : null}
            {uploaded ? (
              <Banner
                status="success"
                title="上传完成"
                endContent={
                  <Button
                    href={uploaded.href}
                    label={`查看 ${uploaded.title}`}
                    variant="secondary"
                    size="sm"
                  />
                }
              />
            ) : null}
            {submittedJob ? (
              <Banner
                status="success"
                title="任务已加入后台队列，关闭页面不会中断下载"
              />
            ) : null}

            {localUploading && uploadProgress ? (
              <UploadProgressBar progress={uploadProgress} />
            ) : null}

            <div className="upload-actions">
              {localUploading ? (
                <Button
                  type="button"
                  variant="secondary"
                  icon={<XIcon size={15} aria-hidden="true" />}
                  label="取消上传"
                  onClick={cancelLocalUpload}
                />
              ) : null}
              <Button
                type="submit"
                variant="primary"
                isDisabled={submitDisabled}
                isLoading={saving}
                label={
                  saving
                    ? mode === "remote"
                      ? "创建中"
                      : "上传中"
                    : mode === "remote"
                      ? "创建任务"
                      : "上传"
                }
              />
            </div>
          </form>
        </Card>

        <section
          className="remote-upload-section"
          aria-labelledby="remote-upload-jobs"
          hidden={mode !== "remote"}
        >
          <SectionHeader title="直链任务" />
          <div id="remote-upload-jobs" className="remote-upload-list">
            {jobsError ? <Banner status="error" title={jobsError} /> : null}
            {jobsLoading && jobs.length === 0 ? (
              <div className="remote-upload-empty">正在加载任务…</div>
            ) : null}
            {!jobsLoading && jobs.length === 0 ? (
              <div className="remote-upload-empty">暂无直链任务</div>
            ) : null}
            {jobs.map((job) => {
              const canceling = cancelingIDs.has(job.id);
              const percent =
                job.totalBytes > 0
                  ? Math.min(100, Math.max(0, (job.bytesDownloaded / job.totalBytes) * 100))
                  : null;
              return (
                <Card
                  key={job.id}
                  className={`remote-upload-job is-${job.state}`}
                  padding={4}
                >
                  <div className="remote-upload-job__main">
                    <div className="remote-upload-job__heading">
                      <strong>{job.title || job.sourceLabel}</strong>
                      <Badge
                        variant={REMOTE_STATE_BADGE_VARIANTS[job.state]}
                        label={
                          job.cancelRequested
                            ? "正在取消"
                            : REMOTE_STATE_LABELS[job.state]
                        }
                      />
                    </div>
                    {job.title ? (
                      <div className="remote-upload-job__source">
                        {job.sourceLabel}
                      </div>
                    ) : null}
                    <div className="remote-upload-job__meta">
                      <span className="remote-upload-job__progress-copy">
                        {progressLabel(job, percent)}
                      </span>
                      <time dateTime={job.createdAt}>
                        {formatJobTime(job.createdAt)}
                      </time>
                    </div>
                    {percent !== null && ACTIVE_REMOTE_STATES.has(job.state) ? (
                      <ProgressBar
                        label={job.title || job.sourceLabel}
                        isLabelHidden
                        value={Math.round(percent)}
                        max={100}
                      />
                    ) : null}
                    {job.error ? (
                      <div className="remote-upload-job__error">{job.error}</div>
                    ) : null}
                  </div>
                  <div className="remote-upload-job__actions">
                    {job.canCancel ? (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        icon={<XIcon size={15} aria-hidden="true" />}
                        isDisabled={canceling}
                        isLoading={canceling}
                        label={canceling ? "取消中" : "取消"}
                        onClick={() => void handleCancel(job.id)}
                      />
                    ) : null}
                    {job.state === "completed" && job.videoHref ? (
                      <Button
                        href={job.videoHref}
                        variant="secondary"
                        size="sm"
                        label="查看视频"
                      />
                    ) : null}
                  </div>
                </Card>
              );
            })}
          </div>
        </section>
      </div>
    </AppShell>
  );
}

function UploadProgressBar({ progress }: { progress: UploadProgress }) {
  const percent = progress.total > 0
    ? Math.min(100, (progress.loaded / progress.total) * 100)
    : 0;
  return (
    <div className="upload-progress">
      <ProgressBar
        label="上传进度"
        isLabelHidden
        value={Math.round(percent)}
        max={100}
      />
      <span className="upload-progress__copy">
        {percent >= 100
          ? "上传完成，正在入库…"
          : `${percent.toFixed(1)}% · ${formatBytes(progress.loaded)} / ${formatBytes(progress.total)}`}
      </span>
    </div>
  );
}

function isValidRemoteVideoURL(value: string): boolean {
  try {
    const parsed = new URL(value.trim());
    if (
      (parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
      !parsed.hostname ||
      parsed.username ||
      parsed.password
    ) {
      return false;
    }
    return !parsed.pathname.toLowerCase().endsWith(".m3u8");
  } catch {
    return false;
  }
}

function progressLabel(
  job: RemoteUploadJob,
  percent: number | null
): string {
  if (job.state === "queued") return "等待前序任务完成";
  if (job.state === "validating") return "正在确认视频流与文件格式";
  if (job.state === "saving") return "正在写入视频库并创建媒体任务";
  if (job.state === "canceled") return "任务已取消，临时文件已清理";
  if (job.state === "failed") return formatBytes(job.bytesDownloaded);
  if (job.state === "completed") {
    return `${formatBytes(job.bytesDownloaded)} · 下载和入库完成`;
  }
  if (percent === null) {
    return `${formatBytes(job.bytesDownloaded)} · 远程大小未知`;
  }
  return `${percent.toFixed(1)}% · ${formatBytes(job.bytesDownloaded)} / ${formatBytes(job.totalBytes)}`;
}

function formatJobTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}
