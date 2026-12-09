import type { Document } from "yaml";
import { readSectionDraft } from "./sectionYaml";

// Defaults and bounds mirror backend/internal/config/ytdlp.go; keep in sync.
// Only the common fields are visual; paths, format and impersonation stay in
// the source editor.
export const YTDLP_DEFAULTS = {
  ytdlpEnabled: false,
  ytdlpProxy: "",
  ytdlpMaxHeight: 1080,
  ytdlpMaxFileSizeBytes: 4 * 1024 ** 3,
  ytdlpMaxDurationSeconds: 14400,
  ytdlpMaxPlaylistItems: 10,
  ytdlpConcurrency: 1,
  ytdlpUseSourceThumbnail: true,
};

export const MIN_YTDLP_CONCURRENCY = 1;
export const MAX_YTDLP_CONCURRENCY = 3;
export const MAX_YTDLP_FILE_SIZE_BYTES = 16 * 1024 ** 3;
export const MIN_YTDLP_DURATION_SECONDS = 60;
export const MAX_YTDLP_DURATION_SECONDS = 86400;
export const MIN_YTDLP_PLAYLIST_ITEMS = 1;
export const MAX_YTDLP_PLAYLIST_ITEMS = 50;

export type YTDLPDraft = typeof YTDLP_DEFAULTS;
export type YTDLPField = keyof YTDLPDraft;

export const YTDLP_YAML_KEYS: Record<YTDLPField, string> = {
  ytdlpEnabled: "enabled",
  ytdlpProxy: "proxy",
  ytdlpMaxHeight: "max_height",
  ytdlpMaxFileSizeBytes: "max_file_size_bytes",
  ytdlpMaxDurationSeconds: "max_duration",
  ytdlpMaxPlaylistItems: "max_playlist_items",
  ytdlpConcurrency: "concurrency",
  ytdlpUseSourceThumbnail: "use_source_thumbnail",
};
export const YTDLP_FIELDS = Object.keys(YTDLP_YAML_KEYS) as YTDLPField[];

// The backend replaces a zero with its default for these limits.
const ZERO_MEANS_DEFAULT = new Set<YTDLPField>([
  "ytdlpMaxFileSizeBytes",
  "ytdlpMaxDurationSeconds",
  "ytdlpMaxPlaylistItems",
  "ytdlpConcurrency",
]);

export function ytdlpDraftFromDocument(document: Document): YTDLPDraft {
  return readSectionDraft(document, "ytdlp", YTDLP_DEFAULTS, YTDLP_YAML_KEYS, (field, value, key) => {
    if (typeof YTDLP_DEFAULTS[field] !== "number") return undefined;
    if (typeof value !== "number" || !Number.isSafeInteger(value)) {
      throw new Error(`ytdlp.${key} 必须为整数`);
    }
    if (value === 0 && ZERO_MEANS_DEFAULT.has(field)) {
      return YTDLP_DEFAULTS[field];
    }
    if (field === "ytdlpConcurrency") {
      if (value < MIN_YTDLP_CONCURRENCY || value > MAX_YTDLP_CONCURRENCY) {
        throw new Error(
          `ytdlp.concurrency 必须是 ${MIN_YTDLP_CONCURRENCY}-${MAX_YTDLP_CONCURRENCY} 之间的整数`,
        );
      }
      return value;
    }
    if (value < 0) {
      throw new Error(`ytdlp.${key} 不能为负数`);
    }
    return value;
  });
}
