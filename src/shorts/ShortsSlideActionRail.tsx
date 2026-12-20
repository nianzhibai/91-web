import { Link } from "react-router";
import { CaretDownIcon } from "@phosphor-icons/react/dist/csr/CaretDown";
import { CaretUpIcon } from "@phosphor-icons/react/dist/csr/CaretUp";
import { EyeSlashIcon } from "@phosphor-icons/react/dist/csr/EyeSlash";
import { ShareFatIcon } from "@phosphor-icons/react/dist/csr/ShareFat";
import { ThumbsDownIcon } from "@phosphor-icons/react/dist/csr/ThumbsDown";
import { ThumbsUpIcon } from "@phosphor-icons/react/dist/csr/ThumbsUp";
import { sourceKindFromLabel } from "@/lib/driveKinds";
import type { VideoReaction } from "@/lib/videoReaction";
import { SHORTS_ACTION_SHORTCUTS } from "./controlShortcuts";
import { ShortsTooltip } from "./ShortsTooltip";
import { getDriveShortName } from "./shortsFormat";

type ShortsSlideActionRailProps = {
  detailPath: string;
  sourceLabel?: string;
  isDesktop: boolean;
  isActive: boolean;
  reaction: VideoReaction;
  likeCount: number;
  isSharing: boolean;
  canHide: boolean;
  isMarkedHidden: boolean;
  canGoPrevious: boolean;
  canGoNext: boolean;
  onRouteClick: (event: React.MouseEvent<HTMLAnchorElement>, destination: string) => void;
  onLikeClick: (event: React.MouseEvent<HTMLButtonElement>) => void;
  onDislikeClick: (event: React.MouseEvent<HTMLButtonElement>) => void;
  onShareClick: (event: React.MouseEvent<HTMLButtonElement>) => void;
  onHideClick: (event: React.MouseEvent<HTMLButtonElement>) => void;
  onStep: (direction: -1 | 1) => void;
};

export function ShortsSlideActionRail({
  detailPath,
  sourceLabel,
  isDesktop,
  isActive,
  reaction,
  likeCount,
  isSharing,
  canHide,
  isMarkedHidden,
  canGoPrevious,
  canGoNext,
  onRouteClick,
  onLikeClick,
  onDislikeClick,
  onShareClick,
  onHideClick,
  onStep,
}: ShortsSlideActionRailProps) {
  const isLiked = reaction === "like";
  const isDisliked = reaction === "dislike";
  const resolvedSource = sourceLabel || "本地";
  const driveKind = sourceKindFromLabel(resolvedSource);
  return (
    <div className="shorts-slide__sidebar">
      <aside
        className="shorts-slide__actions"
        onClick={(e) => e.stopPropagation()}
      >
        <ShortsTooltip label="来源" shortcut={SHORTS_ACTION_SHORTCUTS.source} placement="left" enabled={isDesktop}>
          <Link
            to={detailPath}
            className="shorts-drive-badge"
            data-drive-kind={driveKind || undefined}
            aria-label="来源"
            aria-keyshortcuts={SHORTS_ACTION_SHORTCUTS.source}
            data-shorts-shortcut={SHORTS_ACTION_SHORTCUTS.source}
            onClick={(event) => onRouteClick(event, detailPath)}
          >
            <span className="shorts-drive-badge__text">
              {getDriveShortName(resolvedSource)}
            </span>
          </Link>
        </ShortsTooltip>

        <ShortsTooltip
          label={isLiked ? "取消点赞" : "点赞"}
          shortcut={SHORTS_ACTION_SHORTCUTS.like}
          placement="left"
          enabled={isDesktop}
          anchorIcon
        >
          <button
            type="button"
            data-shorts-like=""
            className={`shorts-slide__action ${isLiked ? "is-liked" : ""}`}
            aria-label={isLiked ? "取消点赞" : "点赞"}
            aria-keyshortcuts={SHORTS_ACTION_SHORTCUTS.like}
            aria-pressed={isLiked}
            onClick={onLikeClick}
          >
            <ThumbsUpIcon size={30} weight="fill" aria-hidden="true" />
            <span className="shorts-slide__action-label">
              {likeCount > 0 ? likeCount.toLocaleString("zh-CN") : "点赞"}
            </span>
          </button>
        </ShortsTooltip>

        <ShortsTooltip
          label={isDisliked ? "取消点踩" : "点踩"}
          shortcut={SHORTS_ACTION_SHORTCUTS.dislike}
          placement="left"
          enabled={isDesktop}
          anchorIcon
        >
          <button
            type="button"
            data-shorts-dislike=""
            data-shorts-no-swipe=""
            className={`shorts-slide__action ${isDisliked ? "is-disliked" : ""}`}
            aria-label={isDisliked ? "取消点踩" : "点踩"}
            aria-keyshortcuts={SHORTS_ACTION_SHORTCUTS.dislike}
            aria-pressed={isDisliked}
            onClick={onDislikeClick}
          >
            <ThumbsDownIcon size={30} weight="fill" aria-hidden="true" />
            <span className="shorts-slide__action-label">点踩</span>
          </button>
        </ShortsTooltip>

        <ShortsTooltip
          label="分享"
          shortcut={SHORTS_ACTION_SHORTCUTS.share}
          placement="left"
          enabled={isDesktop}
          disabled={isSharing}
          anchorIcon
        >
          <button
            type="button"
            className="shorts-slide__action"
            aria-label="分享"
            aria-keyshortcuts={SHORTS_ACTION_SHORTCUTS.share}
            data-shorts-shortcut={SHORTS_ACTION_SHORTCUTS.share}
            aria-busy={isSharing}
            disabled={isSharing}
            onClick={onShareClick}
          >
            <ShareFatIcon size={30} weight="fill" aria-hidden="true" />
            <span className="shorts-slide__action-label">分享</span>
          </button>
        </ShortsTooltip>

        {canHide && (
          <ShortsTooltip
            label="隐藏"
            shortcut={SHORTS_ACTION_SHORTCUTS.hide}
            placement="left"
            enabled={isDesktop}
            disabled={isMarkedHidden}
            anchorIcon
          >
            <button
              type="button"
              className="shorts-slide__action shorts-slide__action--subtle"
              aria-label="隐藏"
              aria-keyshortcuts={SHORTS_ACTION_SHORTCUTS.hide}
              data-shorts-shortcut={SHORTS_ACTION_SHORTCUTS.hide}
              disabled={isMarkedHidden}
              onClick={onHideClick}
            >
              <EyeSlashIcon size={30} weight="fill" aria-hidden="true" />
              <span className="shorts-slide__action-label">隐藏</span>
            </button>
          </ShortsTooltip>
        )}
      </aside>

      <nav className="shorts-slide__pager" aria-label="切换短视频">
        <button
          type="button"
          aria-label="上一条视频"
          disabled={!isActive || !canGoPrevious}
          onClick={(event) => {
            event.stopPropagation();
            onStep(-1);
          }}
        >
          <CaretUpIcon size={18} aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="下一条视频"
          disabled={!isActive || !canGoNext}
          onClick={(event) => {
            event.stopPropagation();
            onStep(1);
          }}
        >
          <CaretDownIcon size={18} aria-hidden="true" />
        </button>
      </nav>
    </div>
  );
}
