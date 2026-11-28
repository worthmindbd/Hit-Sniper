const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" })
const nf = new Intl.NumberFormat("en")

export function num(n: number | undefined | null): string {
  return nf.format(n ?? 0)
}

export function pct(part: number, whole: number): string {
  if (!whole) return "0%"
  const v = (part / whole) * 100
  return `${v < 10 && v > 0 ? v.toFixed(1) : Math.round(v)}%`
}

export function ago(iso: string | null | undefined): string {
  if (!iso) return "—"
  const diff = (new Date(iso).getTime() - Date.now()) / 1000
  const abs = Math.abs(diff)
  if (abs < 45) return "just now"
  if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute")
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), "hour")
  if (abs < 86400 * 30) return rtf.format(Math.round(diff / 86400), "day")
  return new Date(iso).toLocaleDateString()
}

export function dateTime(iso: string | null | undefined): string {
  if (!iso) return "—"
  return new Date(iso).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  })
}

export function clock(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  })
}

export function duration(start: string, end: string | null): string {
  const s = Math.max(
    0,
    ((end ? new Date(end) : new Date()).getTime() - new Date(start).getTime()) /
      1000
  )
  if (s < 60) return `${Math.round(s)}s`
  if (s < 3600) return `${Math.floor(s / 60)}m ${Math.round(s % 60)}s`
  return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`
}

export function shortUrl(url: string | null | undefined): string {
  if (!url) return ""
  return url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")
}
