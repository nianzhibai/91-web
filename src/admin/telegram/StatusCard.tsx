import type { ReactNode } from "react";
import { CheckCircle2, Circle, CircleAlert, Loader2, type LucideIcon } from "lucide-react";
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import type { useAdminResource } from "../useAdminResource";

type StatusCardProps = {
  id: string;
  title: string;
  icon: LucideIcon;
  className?: string;
  badge?: string;
  action: ReactNode;
  resource: Pick<ReturnType<typeof useAdminResource>, "ready" | "loading" | "refreshing" | "error" | "refresh">;
  tone: "connected" | "error" | "pending" | "idle";
  label: string;
  errorLabel?: string;
  meta?: string;
  children: ReactNode;
};

const icons = { connected: CheckCircle2, error: CircleAlert, pending: Loader2, idle: Circle };

/**
 * A service status card. A failed status read replaces the status itself, so
 * the card never shows an error next to a stale state.
 */
export function StatusCard({
  id, title, icon: Icon, className, badge, action, resource, tone, label, errorLabel, meta, children,
}: StatusCardProps) {
  const { ready, loading, refreshing, error } = resource;
  const reading = loading || refreshing;
  if (error) {
    tone = "error";
    label = errorLabel ?? (ready ? "状态刷新失败" : "状态读取失败");
  } else if (!ready) {
    tone = "pending";
    label = "正在读取状态…";
  }
  const StatusIcon = icons[tone];
  return (
    <section className={`tg-panel tg-service-card${className ? ` ${className}` : ""}`} aria-labelledby={id}>
      <div className="tg-heading">
        <h3 id={id}>
          <Icon size={16} aria-hidden="true" />{title}
          {badge && <Badge variant="neutral" label={badge} />}
        </h3>
        {error ? (
          <Button
            variant="secondary"
            size="sm"
            label="重试"
            isLoading={reading}
            isDisabled={reading}
            onClick={() => void resource.refresh()}
          />
        ) : action}
      </div>
      <div
        className={`tg-status${tone === "connected" ? " is-connected" : tone === "error" ? " is-error" : ""}`}
        role={error ? "alert" : "status"}
      >
        <StatusIcon size={17} className={tone === "pending" ? "tg-spin" : undefined} aria-hidden="true" />
        {label}
        {tone !== "error" && meta && <span>{meta}</span>}
      </div>
      {children}
    </section>
  );
}
