import type { ReactNode } from "react";
import { IconContext } from "@phosphor-icons/react/dist/lib/context";

// Limit Phosphor icon defaults to public pages, including portaled overlays.
const PUBLIC_ICON_DEFAULTS = { weight: "bold", "aria-hidden": true } as const;

export function PublicIconProvider({ children }: { children: ReactNode }) {
  return <IconContext value={PUBLIC_ICON_DEFAULTS}>{children}</IconContext>;
}
