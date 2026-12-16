import { Heading } from "@astryxdesign/core/Heading";
import type { VideoDetail } from "@/types";
import { formatCount } from "@/lib/format";
import { EyeFilledIcon } from "./icons/EyeFilledIcon";
import { CalendarFilledIcon } from "./icons/CalendarFilledIcon";

type Props = {
  video: VideoDetail;
};

/**
 * Video detail title and metadata header.
 *
 * Layout:
 * - Title: positioned above metadata via CSS `order: -1` (up to 2 lines, 3 on mobile)
 * - Meta: source pill, followed by view count and publish date
 */
export function VideoMetaHeader({ video }: Props) {
  const source = (video.sourceLabel ?? "").trim();
  const published = (video.publishedAt ?? "").trim();

  return (
    <header className="vd-header">
      <div className="vd-header__row">
        <ul className="vd-meta" aria-label="视频信息">
          {source && <li className="vd-meta__chip">{source}</li>}
          <li
            className="vd-meta__chip vd-meta__chip--plain"
            aria-label={`${formatCount(video.views)} 次观看`}
          >
            <EyeFilledIcon size={15} />
            <strong>{formatCount(video.views)}</strong>
          </li>
          {published && (
            <li className="vd-meta__chip vd-meta__chip--plain">
              <CalendarFilledIcon size={13} />
              {published}
            </li>
          )}
        </ul>
      </div>

      <Heading level={1} className="vd-header__title">
        {video.title}
      </Heading>
    </header>
  );
}
