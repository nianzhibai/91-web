/** Compact K/M/B count notation: 999, 1.2K, 329K, 1.1M. */
export function formatCount(n: number | undefined): string {
  if (n === undefined || n === null || !Number.isFinite(n) || n < 0) return "0";
  const compact = (value: number, unit: string) =>
    value >= 100
      ? `${Math.floor(value)}${unit}`
      : `${(Math.floor(value * 10) / 10).toFixed(1).replace(/\.0$/, "")}${unit}`;
  if (n < 1000) return String(Math.floor(n));
  if (n < 1_000_000) return compact(n / 1000, "K");
  if (n < 1_000_000_000) return compact(n / 1_000_000, "M");
  return compact(n / 1_000_000_000, "B");
}

/** Shared compact K/M/B count formatter for card metadata. */
export function formatViewCount(n: number | undefined): string {
  return formatCount(n);
}

/** Normalize the API's minute-based duration for video card time badges. */
export function formatVideoDuration(value: string): string {
  const match = /^(?:(\d+):)?(\d+):([0-5]\d)$/.exec(value);
  if (!match) return value;

  const totalSeconds = Number(match[1] ?? 0) * 3600 + Number(match[2]) * 60 + Number(match[3]);
  if (!Number.isSafeInteger(totalSeconds)) return value;

  // Compact clock format: 0:33, 7:01, 1:30:15.
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor(totalSeconds / 60) % 60;
  const seconds = String(totalSeconds % 60).padStart(2, "0");
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}`
    : `${minutes}:${seconds}`;
}

const BYTE_UNITS = ["B", "KB", "MB", "GB", "TB"] as const;

/** Human-readable byte size using unified B/KB/MB/GB/TB units (1024 base). */
export function formatBytes(bytes: number | undefined): string {
  if (bytes === undefined || !Number.isFinite(bytes) || bytes <= 0) return "0 B";

  let value = bytes;
  let unitIndex = 0;

  while (value >= 1024 && unitIndex < BYTE_UNITS.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }

  if (unitIndex === 0) return `${Math.round(value)} ${BYTE_UNITS[unitIndex]}`;
  const rounded = Number(value.toFixed(1));
  return `${rounded} ${BYTE_UNITS[unitIndex]}`;
}

const pad2 = (value: number) => String(value).padStart(2, "0");

/**
 * Compact Chinese timestamp for activity lists: 刚刚, 5 分钟前, 3 小时前,
 * 昨天 09:11, 12/08 09:11, 2025/12/08. Returns "" for missing or zero dates.
 */
export function formatRecentTime(value: string | undefined, now = new Date()): string {
  if (!value || value.startsWith("0001-")) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  const elapsedMinutes = Math.floor((now.getTime() - date.getTime()) / 60_000);
  if (elapsedMinutes >= 0 && elapsedMinutes < 1) return "刚刚";
  if (elapsedMinutes >= 1 && elapsedMinutes < 60) return `${elapsedMinutes} 分钟前`;
  if (elapsedMinutes >= 60 && elapsedMinutes < 6 * 60) return `${Math.floor(elapsedMinutes / 60)} 小时前`;

  const clock = `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
  const startOfDay = (day: Date) => new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime();
  const dayDelta = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);
  if (dayDelta === 0) return `今天 ${clock}`;
  if (dayDelta === 1) return `昨天 ${clock}`;
  const monthDay = `${pad2(date.getMonth() + 1)}/${pad2(date.getDate())}`;
  if (date.getFullYear() === now.getFullYear()) return `${monthDay} ${clock}`;
  return `${date.getFullYear()}/${monthDay}`;
}
