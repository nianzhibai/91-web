import type { ReactNode } from "react";
import { Link } from "react-router";
import { InternationalizationProvider } from "@astryxdesign/core/i18n";
import { LinkProvider } from "@astryxdesign/core/Link";
import zhCN from "@astryxdesign/core/locales/zh-CN.generated.js";
import { Theme } from "@astryxdesign/core/theme";
import { useCurrentTheme } from "@/lib/useCurrentTheme";
import { site91Theme } from "./site-91";

const ASTRYX_MESSAGES = { "zh-CN": zhCN };

type SiteThemeProviderProps = {
  children: ReactNode;
};

/**
 * Wraps the application in the Astryx Theme, zh-CN locale catalog, and
 * LinkProvider, synchronized with `<html data-theme>` and `/api/settings/theme`.
 */
export function SiteThemeProvider({ children }: SiteThemeProviderProps) {
  const mode = useCurrentTheme();

  return (
    <InternationalizationProvider locale="zh-CN" messages={ASTRYX_MESSAGES}>
      <Theme theme={site91Theme} mode={mode}>
        <LinkProvider component={Link}>{children}</LinkProvider>
      </Theme>
    </InternationalizationProvider>
  );
}
