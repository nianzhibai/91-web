import { Switch } from "@astryxdesign/core/Switch";
import { TextInput } from "@astryxdesign/core/TextInput";
import { TelegramIcon } from "@/components/icons/TelegramIcon";
import { SettingsSection } from "./SettingsSection";
import type { SettingsDraft, VisualField } from "./configYaml";
import "@/styles/telegram.css";

type Props = {
  active: boolean;
  disabled: boolean;
  draft: SettingsDraft;
  onChange: <Field extends VisualField>(
    field: Field,
    value: SettingsDraft[Field],
  ) => void;
};

export function TelegramSettingsSection({
  active,
  disabled,
  draft,
  onChange,
}: Props) {
  const fieldDisabled = disabled || !active;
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
        </fieldset>
      </SettingsSection>
    </div>
  );
}
