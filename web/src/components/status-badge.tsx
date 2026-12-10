import type { JobStatus, LeadStatus } from "@/lib/api"
import { JOB_STATUS, LEAD_STATUS, TONE_TEXT, type Tone } from "@/lib/status"
import { cn } from "@/lib/utils"

/**
 * Status marks. State is carried by the shape of the mark (outline, partial,
 * filled, struck), with hue as a second channel, so it still reads in
 * greyscale or for colour-blind operators.
 */
export type Glyph =
  | "pending"
  | "ready"
  | "partial"
  | "done"
  | "failed"
  | "skipped"
  | "error"
  | "email"
  | "live"
  | "stopped"

const LEAD_GLYPH: Record<LeadStatus, Glyph> = {
  pending: "pending",
  ready: "ready",
  email_only: "email",
  sent: "done",
  sent_unconfirmed: "partial",
  failed: "failed",
  skipped: "skipped",
  error: "error",
}

const JOB_GLYPH: Record<JobStatus, Glyph> = {
  running: "live",
  completed: "done",
  stopped: "stopped",
  failed: "failed",
  interrupted: "partial",
}

export function StatusGlyph({
  glyph,
  className,
}: {
  glyph: Glyph
  className?: string
}) {
  if (glyph === "live") {
    return (
      <span
        aria-hidden
        className={cn(
          "inline-block size-2 shrink-0 signal-pulse rounded-full bg-brand",
          className
        )}
      />
    )
  }
  return (
    <svg
      viewBox="0 0 14 14"
      aria-hidden
      className={cn("size-3.5 shrink-0", className)}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      {glyph === "pending" && (
        <circle cx="7" cy="7" r="5.25" strokeDasharray="2.2 2.2" />
      )}
      {glyph === "ready" && (
        <>
          <circle cx="7" cy="7" r="5.25" />
          <circle cx="7" cy="7" r="2" fill="currentColor" stroke="none" />
        </>
      )}
      {glyph === "partial" && (
        <>
          <circle cx="7" cy="7" r="5.25" />
          <path d="M7 1.75a5.25 5.25 0 0 1 0 10.5Z" fill="currentColor" />
        </>
      )}
      {glyph === "done" && (
        <>
          <circle cx="7" cy="7" r="6" fill="currentColor" stroke="none" />
          <path
            d="m4.4 7.2 1.8 1.8 3.4-3.6"
            className="stroke-background"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
      {glyph === "failed" && (
        <>
          <circle cx="7" cy="7" r="6" fill="currentColor" stroke="none" />
          <path
            d="m5 5 4 4M9 5 5 9"
            className="stroke-background"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </>
      )}
      {glyph === "skipped" && (
        <>
          <circle cx="7" cy="7" r="5.25" />
          <path d="M3.3 10.7 10.7 3.3" />
        </>
      )}
      {glyph === "stopped" && (
        <>
          <circle cx="7" cy="7" r="5.25" />
          <rect
            x="5"
            y="5"
            width="4"
            height="4"
            rx="0.5"
            fill="currentColor"
            stroke="none"
          />
        </>
      )}
      {glyph === "error" && (
        <>
          <path
            d="M7 1.6 12.8 12H1.2Z"
            fill="currentColor"
            stroke="currentColor"
            strokeLinejoin="round"
            strokeWidth="1.2"
          />
          <path
            d="M7 5.6v2.6M7 10v.05"
            className="stroke-background"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </>
      )}
      {glyph === "email" && (
        <path
          d="M7 1.6 12.4 7 7 12.4 1.6 7Z"
          strokeLinejoin="round"
          fill="currentColor"
          fillOpacity="0.18"
        />
      )}
    </svg>
  )
}

/** Quiet tag: neutral chip, the glyph carries the state. */
export function ToneBadge({
  tone,
  glyph,
  children,
  className,
  dot = true,
}: {
  tone: Tone
  glyph?: Glyph
  children: React.ReactNode
  className?: string
  dot?: boolean
}) {
  return (
    <span
      className={cn(
        "inline-flex h-5 w-fit shrink-0 items-center gap-1.5 rounded-[5px] border bg-[color-mix(in_oklch,var(--foreground)_3%,transparent)] px-1.5 text-[11px] font-medium whitespace-nowrap text-foreground/85",
        className
      )}
    >
      {glyph ? (
        <StatusGlyph glyph={glyph} className={cn("size-3", TONE_TEXT[tone])} />
      ) : dot ? (
        <span
          aria-hidden
          className={cn("size-1.5 rounded-full bg-current", TONE_TEXT[tone])}
        />
      ) : null}
      {children}
    </span>
  )
}

export function StatusBadge({ status }: { status: LeadStatus }) {
  const s = LEAD_STATUS[status]
  return (
    <ToneBadge tone={s.tone} glyph={LEAD_GLYPH[status]}>
      {s.label}
    </ToneBadge>
  )
}

/** Inline status, no chip: for dense rows and legends. */
export function StatusLabel({
  status,
  className,
}: {
  status: LeadStatus
  className?: string
}) {
  const s = LEAD_STATUS[status]
  return (
    <span className={cn("inline-flex items-center gap-1.5", className)}>
      <StatusGlyph glyph={LEAD_GLYPH[status]} className={TONE_TEXT[s.tone]} />
      {s.label}
    </span>
  )
}

export function leadGlyph(status: LeadStatus): Glyph {
  return LEAD_GLYPH[status]
}

export function JobStatusBadge({ status }: { status: JobStatus }) {
  const s = JOB_STATUS[status]
  return (
    <ToneBadge
      tone={status === "running" ? "brand" : s.tone}
      glyph={JOB_GLYPH[status]}
    >
      {s.label}
    </ToneBadge>
  )
}
