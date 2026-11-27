import type { Dispatch, SetStateAction } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Text } from "@astryxdesign/core/Text";

type AdminPaginationProps = {
  page: number;
  totalPages: number;
  total: number;
  itemLabel: string;
  pending?: boolean;
  onPage: Dispatch<SetStateAction<number>>;
};

/** Shared compact pagination for admin list pages. */
export function AdminPagination({
  page,
  totalPages,
  total,
  itemLabel,
  pending = false,
  onPage,
}: AdminPaginationProps) {
  return (
    <nav className="admin-table-pagination admin-list-pagination" aria-label={`${itemLabel}列表分页`}>
      <Button
        variant="secondary"
        size="sm"
        className="admin-list-pagination__button"
        label="上一页"
        onClick={() => onPage(Math.max(1, page - 1))}
        isDisabled={pending || page <= 1}
      />
      <Text type="supporting" color="secondary" className="admin-list-pagination__info" aria-live="polite">
        第 {page} / {totalPages} 页 · 共 {total} 个{itemLabel}
      </Text>
      <Button
        variant="secondary"
        size="sm"
        className="admin-list-pagination__button"
        label="下一页"
        onClick={() => onPage(Math.min(totalPages, page + 1))}
        isDisabled={pending || page >= totalPages}
      />
    </nav>
  );
}
