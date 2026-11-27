import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";

export type ResourceFailure = {
  /** Prefix such as "标签更新失败"; omitted when the error explains itself. */
  label?: string;
  error: string | null | undefined | false;
  retry: () => unknown;
};

/** Inline banners for background reads that failed while older data stays visible. */
export function ResourceErrorBanners({ failures }: { failures: ResourceFailure[] }) {
  return (
    <>
      {failures.map(({ label, error, retry }, index) => error ? (
        <div className="admin-detail-error" role="alert" key={index}>
          <Banner
            status="error"
            title={label ? `${label}：${error}` : error}
            endContent={
              <Button
                variant="secondary"
                size="sm"
                label="重试"
                onClick={() => void retry()}
              />
            }
          />
        </div>
      ) : null)}
    </>
  );
}
