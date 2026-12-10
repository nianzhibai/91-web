import { defineTheme } from "@astryxdesign/core/theme";
import { neutralTheme } from "@astryxdesign/theme-neutral/built";

const SYSTEM_SANS_FALLBACKS =
  'BlinkMacSystemFont, "SF Pro Text", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "HarmonyOS Sans SC", "MiSans", "Noto Sans SC", "Noto Sans CJK SC", "Hiragino Sans GB", "Microsoft YaHei UI", "Microsoft YaHei", "Helvetica Neue", Arial, sans-serif';

/**
 * 91-web custom Astryx theme extending @astryxdesign/theme-neutral.
 *
 * Keeps Neutral's quiet structure, Lucide icon registry, spacing, and motion
 * while aligning surface, canvas, border, and monochrome accent tokens to
 * 91-web's zinc dark/light palettes and system CJK font stack.
 */
export const siteTheme = defineTheme({
  name: "site-91",
  extends: neutralTheme,

  typography: {
    scale: { base: 14, ratio: 1.2 },
    body: {
      family: "-apple-system",
      fallbacks: SYSTEM_SANS_FALLBACKS,
    },
    heading: {
      family: "-apple-system",
      fallbacks: SYSTEM_SANS_FALLBACKS,
      weights: { 3: "bold", 4: "bold" },
    },
    code: {
      family: "ui-monospace",
      fallbacks:
        '"SF Mono", "Cascadia Code", "JetBrains Mono", Menlo, Consolas, monospace',
    },
  },

  tokens: {
    // Surfaces & Canvas (light, dark)
    "--color-background-body": ["#f7f7f8", "#0c0c0e"],
    "--color-background-surface": ["#ffffff", "#151518"],
    "--color-background-card": ["#ffffff", "#151518"],
    "--color-background-popover": ["#ffffff", "#1e1e22"],
    "--color-background-muted": ["#f1f1f3", "#1e1e22"],

    // Monochrome primary accent (near-black in light, near-white in dark)
    "--color-accent": ["#18181b", "#f4f4f5"],
    "--color-accent-muted": ["rgba(24, 24, 27, 0.07)", "rgba(244, 244, 245, 0.1)"],
    "--color-on-accent": ["#ffffff", "#0c0c0e"],
    "--color-text-accent": ["#18181b", "#f4f4f5"],
    "--color-icon-accent": ["#18181b", "#f4f4f5"],

    // Neutral & Overlays
    "--color-neutral": ["rgba(9, 9, 11, 0.06)", "rgba(244, 244, 245, 0.08)"],
    "--color-overlay": ["rgba(9, 9, 11, 0.4)", "rgba(6, 6, 8, 0.66)"],
    "--color-overlay-hover": ["rgba(9, 9, 11, 0.045)", "rgba(244, 244, 245, 0.06)"],
    "--color-overlay-pressed": ["rgba(9, 9, 11, 0.08)", "rgba(244, 244, 245, 0.1)"],

    // Text & Icons
    "--color-text-primary": ["#09090b", "#f4f4f5"],
    "--color-text-secondary": ["#5f5f69", "#a1a1aa"],
    "--color-text-disabled": ["#a1a1aa", "#5c5c64"],
    "--color-icon-primary": ["#09090b", "#f4f4f5"],
    "--color-icon-secondary": ["#5f5f69", "#a1a1aa"],
    "--color-icon-disabled": ["#a1a1aa", "#5c5c64"],

    // Borders & Skeleton
    "--color-border": ["rgba(9, 9, 11, 0.1)", "rgba(244, 244, 245, 0.1)"],
    "--color-border-emphasized": ["rgba(9, 9, 11, 0.18)", "rgba(244, 244, 245, 0.18)"],
    "--color-skeleton": ["#e6e6e9", "#222227"],

    // Status tones aligned with existing site palette
    "--color-success": ["#16794f", "#5fcf9c"],
    "--color-success-muted": ["rgba(22, 121, 79, 0.09)", "rgba(95, 207, 156, 0.12)"],
    "--color-text-success": ["#16794f", "#5fcf9c"],
    "--color-on-success-muted": ["#16794f", "#8fd6b7"],

    "--color-warning": ["#96620f", "#e8b765"],
    "--color-warning-muted": ["rgba(150, 98, 15, 0.09)", "rgba(232, 183, 101, 0.12)"],
    "--color-text-warning": ["#96620f", "#e8b765"],
    "--color-on-warning-muted": ["#7a5a22", "#e8b765"],
    // The light warning tone is a dark amber, so solid warning surfaces need
    // light text like the other status tones (the default assumes a pale yellow).
    "--color-on-warning": ["#ffffff", "#111111"],

    "--color-error": ["#c42a43", "#f2727f"],
    "--color-error-muted": ["rgba(196, 42, 67, 0.08)", "rgba(242, 114, 127, 0.12)"],
    "--color-text-error": ["#c42a43", "#f2727f"],
    "--color-on-error-muted": ["#c42a43", "#f2727f"],

    "--color-info": ["#2f62b3", "#7fb0f5"],
    "--color-info-muted": ["rgba(47, 98, 179, 0.09)", "rgba(127, 176, 245, 0.12)"],
    "--color-text-info": ["#2f62b3", "#7fb0f5"],
    "--color-on-info-muted": ["#2f62b3", "#7fb0f5"],
  },

  components: {
    badge: {
      base: {
        // Use the actually rendered font's line-box metrics instead of a fixed
        // Latin-derived leading so CJK labels stay vertically centered inside
        // the fixed-height pill without clipping.
        lineHeight: "normal",
      },
    },
  },
});
