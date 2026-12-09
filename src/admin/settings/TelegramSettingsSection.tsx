import { useRef, useState, type KeyboardEvent } from "react";
import {
  NumberInput,
  type NumberInputEntryError,
} from "@astryxdesign/core/NumberInput";
import { Selector } from "@astryxdesign/core/Selector";
import { Switch } from "@astryxdesign/core/Switch";
import { TextInput } from "@astryxdesign/core/TextInput";
import { TelegramIcon } from "@/components/icons/TelegramIcon";
import { SettingsSection } from "./SettingsSection";
import type { SettingsDraft, VisualField } from "./configYaml";
import {
  MAX_YTDLP_CONCURRENCY,
  MAX_YTDLP_DURATION_SECONDS,
  MAX_YTDLP_FILE_SIZE_BYTES,
  MAX_YTDLP_PLAYLIST_ITEMS,
  MIN_YTDLP_CONCURRENCY,
  MIN_YTDLP_DURATION_SECONDS,
  MIN_YTDLP_PLAYLIST_ITEMS,
} from "./ytdlpYaml";
import "@/styles/telegram.css";

const YTDLP_HEIGHT_PRESETS = [
  { value: 0, label: "不限" },
  { value: 720, label: "720p" },
  { value: 1080, label: "1080p" },
  { value: 1440, label: "1440p" },
  { value: 2160, label: "2160p（4K）" },
];

function ytdlpHeightOptions(current: number) {
  const options = YTDLP_HEIGHT_PRESETS.map(({ value, label }) => ({
    value: String(value),
    label,
  }));
  if (!YTDLP_HEIGHT_PRESETS.some(({ value }) => value === current)) {
    options.push({ value: String(current), label: `${current}p` });
  }
  return options;
}

const YTDLP_CONCURRENCY_OPTIONS = Array.from(
  { length: MAX_YTDLP_CONCURRENCY - MIN_YTDLP_CONCURRENCY + 1 },
  (_, index) => {
    const value = MIN_YTDLP_CONCURRENCY + index;
    return { value: String(value), label: `${value} 个任务` };
  },
);

function ytdlpConcurrencyOptions(current: number) {
  if (YTDLP_CONCURRENCY_OPTIONS.some(({ value }) => value === String(current))) {
    return YTDLP_CONCURRENCY_OPTIONS;
  }
  return [
    ...YTDLP_CONCURRENCY_OPTIONS,
    { value: String(current), label: `${current} 个任务` },
  ];
}

function roundDisplayDecimal(value: number, digits: number) {
  return Number(value.toFixed(digits));
}

type Props = {
  active: boolean;
  disabled: boolean;
  draft: SettingsDraft;
  inputResetKey?: number;
  onEntryErrorChange?: (
    field: VisualField,
    error: NumberInputEntryError | null,
  ) => void;
  onChange: <Field extends VisualField>(
    field: Field,
    value: SettingsDraft[Field],
  ) => void;
};

export function TelegramSettingsSection({
  active,
  disabled,
  draft,
  inputResetKey = 0,
  onEntryErrorChange,
  onChange,
}: Props) {
  const fieldDisabled = disabled || !active;
  const [entryErrors, setEntryErrors] = useState<
    Partial<Record<VisualField, NumberInputEntryError>>
  >({});
  const entryErrorsRef = useRef<
    Partial<Record<VisualField, NumberInputEntryError>>
  >({});

  function handleEntryError(
    field: VisualField,
    error: NumberInputEntryError | null,
  ) {
    const next = { ...entryErrorsRef.current };
    if (error === null) delete next[field];
    else next[field] = error;
    entryErrorsRef.current = next;
    setEntryErrors(next);
    onEntryErrorChange?.(field, error);
  }

  function preventInvalidEnter(field: VisualField) {
    return (event: KeyboardEvent<HTMLInputElement>) => {
      if (event.key === "Enter" && entryErrorsRef.current[field]) {
        event.preventDefault();
      }
    };
  }
  return (
    <div className="admin-telegram-settings" hidden={!active}>
      <SettingsSection
        id="config-telegram"
        index="03"
        icon={<TelegramIcon size={16} />}
        title="Telegram"
        description="管理机器人连接与视频接收"
      >
        <fieldset disabled={fieldDisabled}>
          <div className="tg-enable-row">
            <div>
              <span id="telegram-enabled-label">启用 Telegram</span>
            </div>
            <Switch
              label="启用 Telegram"
              isLabelHidden
              value={draft.telegramEnabled}
              isDisabled={fieldDisabled}
              onChange={(next) => onChange("telegramEnabled", next)}
            />
          </div>
          <section
            className="tg-setting-group"
            aria-labelledby="tg-credentials-title"
          >
            <h3 id="tg-credentials-title">机器人凭据</h3>
            <div className="tg-fields tg-fields--thirds">
              <TextInput
                label="API ID"
                inputMode="numeric"
                isDisabled={fieldDisabled}
                value={draft.telegramApiId ? String(draft.telegramApiId) : ""}
                onChange={(next) => onChange("telegramApiId", Number(next))}
                placeholder="从 my.telegram.org 获取"
                width="100%"
              />
              <TextInput
                label="API Hash"
                type="text"
                autoComplete="off"
                hasSpellCheck={false}
                isDisabled={fieldDisabled}
                value={draft.telegramApiHash}
                onChange={(next) => onChange("telegramApiHash", next)}
                placeholder="32 位 API Hash"
                width="100%"
              />
              <TextInput
                label="Bot Token"
                type="text"
                autoComplete="off"
                hasSpellCheck={false}
                isDisabled={fieldDisabled}
                value={draft.telegramBotToken}
                onChange={(next) => onChange("telegramBotToken", next)}
                placeholder="填写 BotFather 提供的 Token"
                width="100%"
              />
            </div>
          </section>
          <section
            className="tg-setting-group"
            aria-labelledby="tg-connection-title"
          >
            <h3 id="tg-connection-title">连接设置</h3>
            <div className="tg-fields tg-fields--thirds">
              <TextInput
                label="Telegram 连接代理（选填）"
                isDisabled={fieldDisabled}
                value={draft.telegramConnectionProxy}
                onChange={(next) => onChange("telegramConnectionProxy", next)}
                placeholder="如 socks5h://127.0.0.1:1080 或 http://127.0.0.1:7890"
                autoComplete="off"
                hasSpellCheck={false}
                width="100%"
              />
            </div>
          </section>
          <section
            className="tg-setting-group"
            aria-labelledby="tg-access-title"
          >
            <h3 id="tg-access-title">接收设置</h3>
            <div className="tg-fields tg-fields--thirds">
              <div className="tg-field--single-line">
                <TextInput
                  label="允许的用户 ID（机器人仅接收指定用户发送的视频）"
                  isDisabled={fieldDisabled}
                  value={draft.telegramAllowedUserIds}
                  onChange={(next) => onChange("telegramAllowedUserIds", next)}
                  placeholder="123456789, 987654321"
                  width="100%"
                />
              </div>
              <TextInput
                label="站点地址（选填）"
                type="url"
                isDisabled={fieldDisabled}
                value={draft.telegramSiteBaseUrl}
                onChange={(next) => onChange("telegramSiteBaseUrl", next)}
                placeholder="https://video.example.com"
                width="100%"
              />
            </div>
          </section>
          <section
            className="tg-setting-group"
            aria-labelledby="tg-download-title"
          >
            <h3 id="tg-download-title">下载设置</h3>
            <div className="tg-fields tg-fields--thirds">
              <TextInput
                label="视频与会话目录（选填）"
                isDisabled={fieldDisabled}
                value={draft.telegramStorageDirectory}
                onChange={(next) => onChange("telegramStorageDirectory", next)}
                placeholder="默认使用数据目录下的 telegram/"
                width="100%"
              />
              <TextInput
                label="单个视频下载并发路数"
                inputMode="numeric"
                isDisabled={fieldDisabled}
                value={String(draft.telegramDownloadThreads)}
                onChange={(next) => onChange("telegramDownloadThreads", Number(next))}
                width="100%"
              />
            </div>
            <div className="tg-fields tg-fields--thirds">
              <TextInput
                label="文件上限（GiB）"
                inputMode="decimal"
                isDisabled={fieldDisabled}
                value={String(draft.telegramMaxFileSizeBytes / 1024 ** 3)}
                onChange={(next) =>
                  onChange(
                    "telegramMaxFileSizeBytes",
                    Math.round(Number(next) * 1024 ** 3),
                  )
                }
                width="100%"
              />
              <TextInput
                label="待处理任务上限"
                inputMode="numeric"
                isDisabled={fieldDisabled}
                value={String(draft.telegramMaxPendingJobs)}
                onChange={(next) => onChange("telegramMaxPendingJobs", Number(next))}
                width="100%"
              />
              <TextInput
                label="获取超时（秒）"
                inputMode="numeric"
                isDisabled={fieldDisabled}
                value={String(draft.telegramFetchTimeoutSeconds)}
                onChange={(next) =>
                  onChange("telegramFetchTimeoutSeconds", Number(next))
                }
                width="100%"
              />
            </div>
          </section>
          <section
            className="tg-setting-group"
            aria-labelledby="tg-ytdlp-title"
          >
            <h3 id="tg-ytdlp-title">外链解析</h3>
            <div className="tg-switch-rows">
              <div className="tg-switch-row">
                <span>启用 yt-dlp</span>
                <Switch
                  label="启用 yt-dlp"
                  isLabelHidden
                  value={draft.ytdlpEnabled}
                  isDisabled={fieldDisabled}
                  onChange={(next) => onChange("ytdlpEnabled", next)}
                />
              </div>
              <div className="tg-switch-row">
                <span>接收外部视频链接</span>
                <Switch
                  label="接收外部视频链接"
                  isLabelHidden
                  value={draft.telegramAcceptExternalLinks}
                  isDisabled={fieldDisabled}
                  onChange={(next) => onChange("telegramAcceptExternalLinks", next)}
                />
              </div>
              <div className="tg-switch-row">
                <span>使用原站封面</span>
                <Switch
                  label="使用原站封面"
                  isLabelHidden
                  value={draft.ytdlpUseSourceThumbnail}
                  isDisabled={fieldDisabled}
                  onChange={(next) => onChange("ytdlpUseSourceThumbnail", next)}
                />
              </div>
            </div>
            <div className="tg-fields tg-fields--thirds">
              <Selector
                label="最高分辨率"
                value={String(draft.ytdlpMaxHeight)}
                options={ytdlpHeightOptions(draft.ytdlpMaxHeight)}
                isDisabled={fieldDisabled}
                onChange={(next) => onChange("ytdlpMaxHeight", Number(next))}
                width="100%"
              />
              <Selector
                label="同时下载"
                value={String(draft.ytdlpConcurrency)}
                options={ytdlpConcurrencyOptions(draft.ytdlpConcurrency)}
                isDisabled={fieldDisabled}
                onChange={(next) => onChange("ytdlpConcurrency", Number(next))}
                width="100%"
              />
              <TextInput
                label="下载代理"
                isDisabled={fieldDisabled}
                value={draft.ytdlpProxy}
                onChange={(next) => onChange("ytdlpProxy", next)}
                placeholder="留空直连"
                autoComplete="off"
                hasSpellCheck={false}
                width="100%"
              />
            </div>
            <div className="tg-fields tg-fields--thirds">
              <NumberInput
                key={`ytdlp-max-file-size-${inputResetKey}`}
                label="文件上限（GiB）"
                min={0.01}
                max={MAX_YTDLP_FILE_SIZE_BYTES / 1024 ** 3}
                step={0.5}
                isWheelEnabled={false}
                isDisabled={fieldDisabled}
                value={roundDisplayDecimal(draft.ytdlpMaxFileSizeBytes / 1024 ** 3, 3)}
                status={
                  entryErrors.ytdlpMaxFileSizeBytes
                    ? { type: "error", message: "请输入有效数字" }
                    : undefined
                }
                onEntryErrorChange={(error) =>
                  handleEntryError("ytdlpMaxFileSizeBytes", error)
                }
                onKeyDown={preventInvalidEnter("ytdlpMaxFileSizeBytes")}
                onChange={(next) =>
                  onChange(
                    "ytdlpMaxFileSizeBytes",
                    Math.max(1, Math.round(next * 1024 ** 3)),
                  )
                }
                width="100%"
              />
              <NumberInput
                key={`ytdlp-max-duration-${inputResetKey}`}
                label="时长上限（分钟）"
                min={MIN_YTDLP_DURATION_SECONDS / 60}
                max={MAX_YTDLP_DURATION_SECONDS / 60}
                step={10}
                isWheelEnabled={false}
                isDisabled={fieldDisabled}
                value={roundDisplayDecimal(draft.ytdlpMaxDurationSeconds / 60, 2)}
                status={
                  entryErrors.ytdlpMaxDurationSeconds
                    ? { type: "error", message: "请输入有效数字" }
                    : undefined
                }
                onEntryErrorChange={(error) =>
                  handleEntryError("ytdlpMaxDurationSeconds", error)
                }
                onKeyDown={preventInvalidEnter("ytdlpMaxDurationSeconds")}
                onChange={(next) =>
                  onChange(
                    "ytdlpMaxDurationSeconds",
                    Math.max(1, Math.round(next * 60)),
                  )
                }
                width="100%"
              />
              <NumberInput
                key={`ytdlp-max-playlist-items-${inputResetKey}`}
                label="合集展开上限"
                min={MIN_YTDLP_PLAYLIST_ITEMS}
                max={MAX_YTDLP_PLAYLIST_ITEMS}
                isIntegerOnly
                isWheelEnabled={false}
                isDisabled={fieldDisabled}
                value={draft.ytdlpMaxPlaylistItems}
                status={
                  entryErrors.ytdlpMaxPlaylistItems
                    ? { type: "error", message: "请输入正整数" }
                    : undefined
                }
                onEntryErrorChange={(error) =>
                  handleEntryError("ytdlpMaxPlaylistItems", error)
                }
                onKeyDown={preventInvalidEnter("ytdlpMaxPlaylistItems")}
                onChange={(next) => onChange("ytdlpMaxPlaylistItems", next)}
                width="100%"
              />
            </div>
          </section>
        </fieldset>
      </SettingsSection>
    </div>
  );
}
