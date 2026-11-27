import { Spinner } from "@astryxdesign/core/Spinner";

export function AdminLoading() {
  return (
    <div className="admin-loading" role="status" aria-label="加载中">
      <Spinner size="lg" aria-hidden="true" />
    </div>
  );
}
