import { useId } from "react";
import { ArrowLeft, CircleAlert, CloudOff, RefreshCw } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { IconButton } from "@astryxdesign/core/IconButton";

type DriveDetailUnavailableProps = {
  notFound: boolean;
  retrying: boolean;
  onBack: () => void;
  onRetry: () => void;
};

export function DriveDetailUnavailable({ notFound, retrying, onBack, onRetry }: DriveDetailUnavailableProps) {
  const titleId = useId();
  const Icon = notFound ? CloudOff : CircleAlert;

  return (
    <section className="admin-page admin-drives-page">
      <header className="admin-drive-detail__header-bar">
        <IconButton
          variant="ghost"
          size="sm"
          className="admin-drive-detail__back-btn"
          onClick={onBack}
          label="返回网盘列表"
          tooltip="返回网盘列表"
          icon={<ArrowLeft size={16} aria-hidden="true" />}
        />
        <Heading level={1} className="admin-drive-detail__title">网盘详情</Heading>
      </header>

      <div className="admin-drive-unavailable">
        <Card
          className={`admin-drive-unavailable__card${notFound ? "" : " is-error"}`}
          padding={6}
        >
          <div
            role={notFound ? "status" : "alert"}
            aria-labelledby={titleId}
            aria-busy={retrying || undefined}
          >
            <span className="admin-drive-unavailable__icon" aria-hidden="true">
              <Icon size={28} strokeWidth={1.6} />
            </span>
            <h2 id={titleId} className="admin-drive-unavailable__title">
              {notFound ? "网盘不存在" : "网盘数据加载失败"}
            </h2>
            <div className="admin-drive-unavailable__actions">
              {!notFound && (
                <Button
                  variant="primary"
                  size="sm"
                  icon={<RefreshCw size={14} className={retrying ? "admin-spin" : undefined} aria-hidden="true" />}
                  label={retrying ? "加载中…" : "重新加载"}
                  isLoading={retrying}
                  isDisabled={retrying}
                  onClick={onRetry}
                />
              )}
              <Button
                variant={notFound ? "primary" : "secondary"}
                size="sm"
                label="返回网盘列表"
                onClick={onBack}
              />
            </div>
          </div>
        </Card>
      </div>
    </section>
  );
}
