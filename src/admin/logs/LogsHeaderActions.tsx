import { Download, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { DropdownMenu } from "@astryxdesign/core/DropdownMenu";
import { MoreMenu } from "@astryxdesign/core/MoreMenu";
import { StatusDot } from "@astryxdesign/core/StatusDot";
import { MOBILE_NAV_QUERY, useMediaQuery } from "@/lib/responsive";
import type { AdminLogExportFormat } from "../api";
import type { LogStreamStatus } from "./useRuntimeLogs";

type LiveState = {
  label: string;
  tooltip: string;
  variant: "success" | "warning" | "accent" | "neutral";
  pulsing?: boolean;
};

function liveState(autoRefresh: boolean, viewingHistory: boolean, status: LogStreamStatus): LiveState {
  if (viewingHistory) return { label: "历史记录", tooltip: "正在查看更早的日志，点击回到最新", variant: "neutral" };
  if (!autoRefresh) return { label: "已暂停", tooltip: "实时更新已暂停，点击继续", variant: "neutral" };
  if (status === "live") return { label: "实时", tooltip: "正在实时接收新日志，点击暂停", variant: "success", pulsing: true };
  if (status === "reconnecting") return { label: "重连中", tooltip: "实时连接中断，正在重连；点击暂停", variant: "warning" };
  return { label: "连接中", tooltip: "正在连接实时日志；点击暂停", variant: "accent" };
}

type LogsHeaderActionsProps = {
  autoRefresh: boolean;
  viewingHistory: boolean;
  streamStatus: LogStreamStatus;
  onLiveClick: () => void;
  refreshing: boolean;
  onRefresh: () => void;
  downloading: boolean;
  exportDisabled: boolean;
  onExport: (format: AdminLogExportFormat) => void;
  clearDisabled: boolean;
  onClear: () => void;
};

export function LogsHeaderActions({
  autoRefresh,
  viewingHistory,
  streamStatus,
  onLiveClick,
  refreshing,
  onRefresh,
  downloading,
  exportDisabled,
  onExport,
  clearDisabled,
  onClear,
}: LogsHeaderActionsProps) {
  const live = liveState(autoRefresh, viewingHistory, streamStatus);
  // Phones keep the title and every action on one line.
  const compact = useMediaQuery(MOBILE_NAV_QUERY);

  return (
    <div className="admin-page__actions admin-log-header-actions">
      <Button
        variant="ghost"
        size="sm"
        className="admin-log-live"
        tooltip={live.tooltip}
        icon={<StatusDot variant={live.variant} label={live.label} isPulsing={live.pulsing} />}
        label={live.label}
        onClick={onLiveClick}
      />
      <DropdownMenu
        button={{
          variant: "secondary",
          size: "sm",
          label: downloading ? "导出中" : "导出",
          icon: <Download size={15} aria-hidden="true" />,
          isIconOnly: compact,
          isLoading: downloading,
          isDisabled: exportDisabled,
        }}
        alignment="end"
        items={[
          {
            label: "文本 (.log)",
            description: "按当前筛选导出全部匹配日志",
            onClick: () => onExport("text"),
          },
          {
            label: "JSON Lines (.jsonl)",
            description: "保留完整结构化字段",
            onClick: () => onExport("jsonl"),
          },
        ]}
      />
      <MoreMenu
        label="更多日志操作"
        variant="secondary"
        size="sm"
        alignment="end"
        items={[
          {
            label: "刷新",
            icon: <RefreshCw size={15} aria-hidden="true" />,
            isDisabled: refreshing,
            onClick: onRefresh,
          },
          { type: "divider" },
          {
            label: "清空日志",
            icon: <Trash2 size={15} aria-hidden="true" />,
            variant: "destructive",
            isDisabled: clearDisabled,
            onClick: onClear,
          },
        ]}
      />
    </div>
  );
}
