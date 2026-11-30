import type * as api from "./api";

export const LOCAL_UPLOAD_SOURCE_ID = "local-upload";
export const TELEGRAM_LOCAL_SOURCE_ID = "telegram-local";
export const LOCAL_UPLOAD_SOURCE_LABEL = "本地存储";
export const TELEGRAM_LOCAL_SOURCE_LABEL = "Telegram";

export function isSpecialVideoSourceId(id: string): boolean {
  return id === LOCAL_UPLOAD_SOURCE_ID || id === TELEGRAM_LOCAL_SOURCE_ID;
}

type NamedSource = { id: string; name?: string };

export function buildVideoSourceNameMap(
  drives: readonly NamedSource[],
  crawlers: readonly NamedSource[] = []
): Map<string, string> {
  const map = new Map<string, string>();
  for (const drive of drives) {
    map.set(drive.id, drive.name || drive.id);
  }
  for (const crawler of crawlers) {
    map.set(crawler.id, crawler.name || crawler.id);
  }
  map.set(LOCAL_UPLOAD_SOURCE_ID, LOCAL_UPLOAD_SOURCE_LABEL);
  map.set(TELEGRAM_LOCAL_SOURCE_ID, TELEGRAM_LOCAL_SOURCE_LABEL);
  return map;
}

export function mergedVideoSourceOptions(
  drives: readonly api.AdminDrive[],
  crawlers: readonly api.AdminCrawler[] = [],
  includeTelegram = false
): Array<{ value: string; label: string }> {
  const options: Array<{ value: string; label: string }> = [
    { value: "", label: "全部来源" },
  ];
  for (const drive of drives) {
    if (isSpecialVideoSourceId(drive.id)) {
      continue;
    }
    options.push({ value: drive.id, label: drive.name || drive.id });
  }
  options.push({ value: LOCAL_UPLOAD_SOURCE_ID, label: LOCAL_UPLOAD_SOURCE_LABEL });
  if (includeTelegram) {
    options.push({ value: TELEGRAM_LOCAL_SOURCE_ID, label: TELEGRAM_LOCAL_SOURCE_LABEL });
  }
  for (const crawler of crawlers) {
    options.push({ value: crawler.id, label: crawler.name || crawler.id });
  }
  return options;
}
