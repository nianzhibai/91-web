import type { ReactNode } from "react";
import { Link } from "react-router";
import { LinkProvider } from "@astryxdesign/core/Link";
import { Theme } from "@astryxdesign/core/theme";
import { useCurrentTheme } from "@/lib/useCurrentTheme";
import { site91Theme } from "./site-91";

type SiteThemeProviderProps = {
  children: ReactNode;
};

/**
 * Wraps the application in the Astryx Theme and LinkProvider, synchronized
 * with `<html data-theme>` and `/api/settings/theme`.
 */
export function SiteThemeProvider({ children }: SiteThemeProviderProps) {
  const mode = useCurrentTheme();

  return (
    <Theme theme={site91Theme} mode={mode}>
      <LinkProvider component={Link}>{children}</LinkProvider>
    </Theme>
  );
}
