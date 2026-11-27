import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { AdminEmptyVisual } from "@/admin/AdminEmptyVisual";

type Props = {
  hasContent: boolean;
  displayedPage?: number;
  onRetry: () => void;
  emptyClassName?: string;
};

export function ListingLoadError({
  hasContent,
  displayedPage,
  onRetry,
  emptyClassName = "",
}: Props) {
  if (hasContent) {
    return (
      <div className="listing-load-error" role="alert">
        <Banner
          status="error"
          title={
            displayedPage
              ? `视频列表加载失败，当前仍显示第 ${displayedPage} 页`
              : "视频列表加载失败，当前仍显示旧内容"
          }
          endContent={
            <Button label="重试" variant="secondary" size="sm" onClick={onRetry} />
          }
        />
      </div>
    );
  }

  return (
    <div
      className={`listing-load-error-empty${emptyClassName ? ` ${emptyClassName}` : ""}`}
      role="alert"
    >
      <AdminEmptyVisual variant="no-results" text="视频列表加载失败" />
      <Button label="重新加载" variant="secondary" size="sm" onClick={onRetry} />
    </div>
  );
}
