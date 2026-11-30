import type { DriveKind } from "@91/client/admin";

export type { DriveKind };

export type DriveKindMeta = {
  label: string;
  abbr: string;
  shortName: string;
  matchTokens: readonly string[];
};

/**
 * Display order for storage drive kinds across forms and source selectors.
 */
export const DRIVE_KIND_ORDER = [
  "p115",
  "p123",
  "pikpak",
  "guangyapan",
  "onedrive",
  "googledrive",
  "quark",
  "wopan",
  "yun139",
  "webdav",
  "localstorage",
] as const satisfies readonly DriveKind[];

type MissingOrderedDriveKinds = Exclude<DriveKind, (typeof DRIVE_KIND_ORDER)[number]>;
const _assertAllDriveKindsOrdered: [MissingOrderedDriveKinds] extends [never] ? true : never = true;
void _assertAllDriveKindsOrdered;

/**
 * Canonical drive kind metadata exhaustively typed against `@91/client/admin`'s `DriveKind`.
 */
export const DRIVE_KIND_META = {
  quark: {
    label: "夸克网盘",
    abbr: "Qk",
    shortName: "Quak",
    matchTokens: ["夸克", "quark"],
  },
  p115: {
    label: "115 网盘",
    abbr: "115",
    shortName: "115",
    matchTokens: ["115", "p115"],
  },
  p123: {
    label: "123网盘",
    abbr: "123",
    shortName: "123",
    matchTokens: ["123", "p123"],
  },
  pikpak: {
    label: "PikPak",
    abbr: "Pk",
    shortName: "PikP",
    matchTokens: ["pikpak"],
  },
  wopan: {
    label: "联通网盘",
    abbr: "Wo",
    shortName: "联通网盘",
    matchTokens: ["沃盘", "wopan", "联通"],
  },
  yun139: {
    label: "移动网盘",
    abbr: "139",
    shortName: "移动",
    matchTokens: ["移动", "yun139"],
  },
  guangyapan: {
    label: "光鸭网盘",
    abbr: "GY",
    shortName: "光鸭",
    matchTokens: ["光鸭", "guangyapan", "guangya"],
  },
  onedrive: {
    label: "OneDrive",
    abbr: "OD",
    shortName: "OD",
    matchTokens: ["onedrive", "one drive"],
  },
  googledrive: {
    label: "Google Drive",
    abbr: "GD",
    shortName: "GD",
    matchTokens: ["google drive", "googledrive", "谷歌云盘", "谷歌网盘"],
  },
  webdav: {
    label: "WebDAV",
    abbr: "WD",
    shortName: "WebDAV",
    matchTokens: ["webdav", "web dav"],
  },
  localstorage: {
    label: "本地存储",
    abbr: "Lo",
    shortName: "本地",
    matchTokens: ["本地", "localstorage", "local storage"],
  },
} as const satisfies Record<DriveKind, DriveKindMeta>;

export const DRIVE_KIND_ABBR = Object.fromEntries(
  DRIVE_KIND_ORDER.map((kind) => [kind, DRIVE_KIND_META[kind].abbr])
) as Record<DriveKind, string>;

export const DRIVE_KIND_LABEL = Object.fromEntries(
  DRIVE_KIND_ORDER.map((kind) => [kind, DRIVE_KIND_META[kind].label])
) as Record<DriveKind, string>;

export function driveKindAbbr(kind: string): string {
  const explicit = DRIVE_KIND_ABBR[kind as DriveKind];
  if (explicit) return explicit;

  const trimmed = kind.trim();
  if (!trimmed) return "??";
  const compact = trimmed.replace(/[^a-zA-Z0-9]+/g, "");
  return (compact || trimmed).slice(0, 2).toUpperCase();
}

/**
 * Infers the canonical `DriveKind` from a backend-supplied `sourceLabel`
 * (either localized Chinese label or English kind). Returns `""` if unmatched.
 */
export function sourceKindFromLabel(label: string): DriveKind | "" {
  const value = label.toLowerCase();
  for (const kind of DRIVE_KIND_ORDER) {
    if (DRIVE_KIND_META[kind].matchTokens.some((token) => value.includes(token))) {
      return kind;
    }
  }
  return "";
}
