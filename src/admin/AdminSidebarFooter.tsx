import { useEffect, useState } from "react";
import { Home, LogOut, Moon, RefreshCw, Sun } from "lucide-react";
import { IconButton } from "@astryxdesign/core/IconButton";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { applyTheme, getCurrentTheme, isTheme, type Theme } from "@/lib/theme";
import * as api from "./api";
import { useToast } from "@/components/ToastContext";

type AdminSidebarFooterProps = {
  checkingUpdate: boolean;
  loggingOut: boolean;
  onCheckUpdate: () => void;
  onLogout: () => void;
};

/**
 * 侧边栏底部的后台通用操作：全站主题、返回主站、检查更新和退出登录。
 * 它们与具体页面无关，固定在导航下方，桌面侧栏与移动抽屉共用同一份结构。
 */
export function AdminSidebarFooter({
  checkingUpdate,
  loggingOut,
  onCheckUpdate,
  onLogout,
}: AdminSidebarFooterProps) {
  const { show } = useToast();
  const [activeTheme, setActiveTheme] = useState<Theme>(getCurrentTheme());
  const [loadingTheme, setLoadingTheme] = useState(true);
  const [savingTheme, setSavingTheme] = useState(false);

  useEffect(() => {
    let mounted = true;
    api
      .getSettings()
      .then((settings) => {
        if (!mounted || !isTheme(settings.theme)) return;
        setActiveTheme(settings.theme);
        applyTheme(settings.theme);
      })
      .catch(() => {
        // 启动时同步主题失败不阻塞后台，其余操作仍可正常使用。
      })
      .finally(() => {
        if (mounted) setLoadingTheme(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  async function handleThemeSelect(next: Theme) {
    if (next === activeTheme || loadingTheme || savingTheme) return;

    const previous = activeTheme;
    setActiveTheme(next);
    applyTheme(next);
    setSavingTheme(true);

    try {
      const response = await api.updateSettings({ theme: next });
      const savedTheme = isTheme(response.theme) ? response.theme : next;
      setActiveTheme(savedTheme);
      applyTheme(savedTheme);
      show("主题已更新，全站访客将看到新主题", "success");
    } catch (error) {
      setActiveTheme(previous);
      applyTheme(previous);
      show(error instanceof Error ? error.message : "保存失败", "error");
    } finally {
      setSavingTheme(false);
    }
  }

  return (
    <div className="admin-sidebar__footer">
      <div className="admin-sidebar__theme" aria-busy={loadingTheme || savingTheme}>
        <SegmentedControl
          label="全站主题"
          size="sm"
          layout="fill"
          value={activeTheme}
          onChange={(next) => {
            if (isTheme(next)) void handleThemeSelect(next);
          }}
        >
          <SegmentedControlItem value="dark" label="暗色" icon={<Moon size={14} aria-hidden="true" />} />
          <SegmentedControlItem value="light" label="亮色" icon={<Sun size={14} aria-hidden="true" />} />
        </SegmentedControl>
      </div>

      <div className="admin-sidebar__actions">
        <IconButton
          href="/"
          variant="ghost"
          size="sm"
          className="admin-sidebar__action"
          label="返回主站"
          tooltip="返回主站"
          icon={<Home size={16} aria-hidden="true" />}
        />
        <IconButton
          variant="ghost"
          size="sm"
          className="admin-sidebar__action"
          onClick={onCheckUpdate}
          isLoading={checkingUpdate}
          label={checkingUpdate ? "正在检查更新" : "检查更新"}
          tooltip={checkingUpdate ? "正在检查更新" : "检查更新"}
          icon={<RefreshCw size={16} aria-hidden="true" />}
        />
        <IconButton
          variant="ghost"
          size="sm"
          className="admin-sidebar__action admin-sidebar__action--danger"
          onClick={onLogout}
          isLoading={loggingOut}
          label={loggingOut ? "正在退出" : "退出登录"}
          tooltip={loggingOut ? "正在退出" : "退出登录"}
          icon={<LogOut size={16} aria-hidden="true" />}
        />
      </div>
    </div>
  );
}
