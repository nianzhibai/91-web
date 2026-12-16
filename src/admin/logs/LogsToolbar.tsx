import type { Ref } from "react";
import { Code2, Maximize2, Minimize2, Search } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { IconButton } from "@astryxdesign/core/IconButton";
import { MultiSelector } from "@astryxdesign/core/MultiSelector";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { Selector } from "@astryxdesign/core/Selector";
import { TextInput } from "@astryxdesign/core/TextInput";
import { ToggleButton } from "@astryxdesign/core/ToggleButton";
import { Token } from "@astryxdesign/core/Token";
import { MOBILE_NAV_QUERY, useMediaQuery } from "@/lib/responsive";
import type { AdminLogLevel, AdminLogMethod } from "../api";
import {
  formatComponentLabel,
  formatStatusLabel,
  levelLabels,
  sortLogComponents,
  sourceLabels,
  statusLabels,
} from "./logFormat";
import {
  emptyLogFilters,
  hasActiveLogFilters,
  hasSelectorLogFilters,
  levelOptions,
  type LogFilters,
  methodOptions,
  statusOptions,
  withLogSource,
} from "./logFilters";

/**
 * The in-list "all" option resets a selector. An unfiltered selector holds
 * `""`, which matches no option, so its trigger shows the muted filter name,
 * just like the empty level MultiSelector.
 */
const ALL = "all";
const SEARCH_MAX_LENGTH = 200;

function truncate(value: string, max = 24) {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

type LogsToolbarProps = {
  filters: LogFilters;
  onFiltersChange: (filters: LogFilters) => void;
  search: string;
  onSearchChange: (search: string) => void;
  components: string[];
  showRaw: boolean;
  onShowRawChange: (showRaw: boolean) => void;
  focusMode: boolean;
  focusButtonRef: Ref<HTMLButtonElement>;
  onFocusModeToggle: () => void;
};

export function LogsToolbar({
  filters,
  onFiltersChange,
  search,
  onSearchChange,
  components,
  showRaw,
  onShowRawChange,
  focusMode,
  focusButtonRef,
  onFocusModeToggle,
}: LogsToolbarProps) {
  // Phones already read the selector values; only the pivot, which has no
  // selector, keeps a token there, and "clear" joins the selectors once any
  // selector filter is active.
  const compact = useMediaQuery(MOBILE_NAV_QUERY);
  const filtersActive = hasActiveLogFilters(filters);
  const hasSelectorFilters = hasSelectorLogFilters(filters);
  const showActiveRow = compact ? Boolean(filters.pivot) : filtersActive;
  const update = (patch: Partial<LogFilters>) => onFiltersChange({ ...filters, ...patch });
  const clearFilters = () => onFiltersChange({ ...emptyLogFilters, source: filters.source });
  const componentOptions = sortLogComponents([...components, ...filters.components]);

  return (
    <div className="admin-log-toolbar">
      <div className="admin-log-toolbar__row">
        <SegmentedControl
          label="日志来源"
          size="sm"
          value={filters.source || ALL}
          onChange={(next) =>
            onFiltersChange(withLogSource(filters, next === "app" || next === "http" ? next : ""))
          }
        >
          <SegmentedControlItem value={ALL} label="全部" />
          <SegmentedControlItem value="app" label={sourceLabels.app} />
          <SegmentedControlItem value="http" label={sourceLabels.http} />
        </SegmentedControl>

        <div className="admin-log-toolbar__search">
          <TextInput
            type="search"
            size="sm"
            label="搜索日志"
            isLabelHidden
            value={search}
            placeholder="搜索消息、路径、ID…"
            startIcon={<Search size={15} aria-hidden="true" />}
            hasClear
            width="100%"
            onChange={(next) => onSearchChange(next.slice(0, SEARCH_MAX_LENGTH))}
          />
        </div>

        <div className="admin-log-toolbar__filters">
          <MultiSelector
            label="级别"
            isLabelHidden
            size="sm"
            variant="secondary"
            placeholder="级别"
            options={levelOptions.map((level) => ({ value: level, label: levelLabels[level] }))}
            value={filters.levels}
            formatValue={(items) => items.map((item) => item.label).join("、")}
            triggerDisplay="labels"
            onChange={(next) => update({ levels: levelOptions.filter((level) => next.includes(level)) })}
          />

          {filters.source === "app" && (
            <MultiSelector
              label="组件"
              isLabelHidden
              size="sm"
              variant="secondary"
              placeholder="组件"
              presentation="adaptive"
              hasSearch={componentOptions.length > 10}
              searchPlaceholder="搜索组件…"
              emptyText="暂无可选组件"
              emptySearchText="没有匹配的组件"
              options={componentOptions.map((name) => ({
                value: name,
                label: formatComponentLabel(name),
              }))}
              value={filters.components}
              formatValue={(items) =>
                items.length <= 2
                  ? items.map((item) => item.label).join("、")
                  : `${items[0].label}、${items[1].label} +${items.length - 2}`
              }
              triggerDisplay="labels"
              onChange={(next) =>
                update({ components: componentOptions.filter((name) => next.includes(name)) })
              }
            />
          )}

          {/* Same order as the row reads: level, method, then status. */}
          {filters.source === "http" && (
            <>
              <Selector
                label="请求方法"
                isLabelHidden
                size="sm"
                variant="secondary"
                placeholder="方法"
                value={filters.method}
                options={[
                  { value: ALL, label: "全部方法" },
                  ...methodOptions.map((method) => ({ value: method, label: method })),
                ]}
                onChange={(next) => update({ method: next === ALL ? "" : (next as AdminLogMethod) })}
              />
              <Selector
                label="状态码"
                isLabelHidden
                size="sm"
                variant="secondary"
                placeholder="状态码"
                value={filters.status}
                options={[
                  { value: ALL, label: "全部状态码" },
                  ...statusOptions.map((status) => ({ value: status, label: statusLabels[status] })),
                ]}
                onChange={(next) => update({ status: next === ALL ? "" : next })}
              />
            </>
          )}

          {compact && hasSelectorFilters && (
            <Button variant="ghost" size="sm" label="清除" onClick={clearFilters} />
          )}
        </div>

        <div className="admin-log-toolbar__view">
          <ToggleButton
            size="sm"
            isIconOnly
            icon={<Code2 size={15} aria-hidden="true" />}
            label="原始文本"
            isPressed={showRaw}
            onPressedChange={onShowRawChange}
          />
          <IconButton
            ref={focusButtonRef}
            variant="ghost"
            size="sm"
            className="admin-log-focus-toggle"
            aria-pressed={focusMode}
            icon={focusMode ? <Minimize2 size={15} aria-hidden="true" /> : <Maximize2 size={15} aria-hidden="true" />}
            label={focusMode ? "退出专注模式" : "专注模式"}
            tooltip={focusMode ? "退出专注模式（Esc）" : "专注模式"}
            onClick={onFocusModeToggle}
          />
        </div>
      </div>

      {showActiveRow && (
        <div className="admin-log-toolbar__active" aria-label="已选筛选条件">
          {filters.pivot && (
            <Token
              size="sm"
              color="blue"
              label={`${filters.pivot.key}：${truncate(filters.pivot.value)}`}
              description={filters.pivot.value}
              onRemove={() => update({ pivot: null })}
            />
          )}
          {!compact && filters.levels.length > 0 && (
            <Token
              size="sm"
              label={`级别：${filters.levels.map((level: AdminLogLevel) => levelLabels[level]).join("、")}`}
              onRemove={() => update({ levels: [] })}
            />
          )}
          {!compact && filters.components.length > 0 && (
            <Token
              size="sm"
              label={`组件：${filters.components.map(formatComponentLabel).join("、")}`}
              onRemove={() => update({ components: [] })}
            />
          )}
          {!compact && filters.method && (
            <Token size="sm" label={`方法：${filters.method}`} onRemove={() => update({ method: "" })} />
          )}
          {!compact && filters.status && (
            <Token size="sm" label={`状态码：${formatStatusLabel(filters.status)}`} onRemove={() => update({ status: "" })} />
          )}
          {!compact && <Button variant="ghost" size="sm" label="清除全部" onClick={clearFilters} />}
        </div>
      )}
    </div>
  );
}
