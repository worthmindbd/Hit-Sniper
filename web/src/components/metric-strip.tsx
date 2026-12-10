import {
  GlobeIcon,
  MailCheckIcon,
  MessageSquareReplyIcon,
  SendIcon,
  SquareMousePointerIcon,
  UsersIcon,
  type LucideIcon,
} from "lucide-react"

import { cn } from "@/lib/utils"

/** The pipeline's stages. Each one owns a hue and a pale wash of it. */
export type Stage =
  "leads" | "visited" | "found" | "submitted" | "replied" | "emails"

const HUE: Record<Stage, string> = {
  leads: "var(--stage-leads)",
  visited: "var(--stage-visited)",
  found: "var(--stage-found)",
  submitted: "var(--stage-submitted)",
  replied: "var(--stage-replied)",
  emails: "var(--stage-emails)",
}

const ICON: Record<Stage, LucideIcon> = {
  leads: UsersIcon,
  visited: GlobeIcon,
  found: SquareMousePointerIcon,
  submitted: SendIcon,
  replied: MessageSquareReplyIcon,
  emails: MailCheckIcon,
}

export function MetricStrip({
  children,
  className,
}: {
  children: React.ReactNode
  className?: string
}) {
  return (
    <div
      role="list"
      className={cn(
        "grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-6",
        className
      )}
    >
      {children}
    </div>
  )
}

/**
 * A stat tile: the stage's icon, its label, the count, and a trend or note
 * line underneath. Tinted with the stage hue so the row reads as a sequence.
 */
export function Metric({
  stage,
  icon,
  label,
  value,
  sub,
  rate,
  trend,
  share,
  current,
  className,
}: {
  stage: Stage
  icon?: LucideIcon
  /** @deprecated tiles no longer stagger. */
  index?: number
  label: React.ReactNode
  value: React.ReactNode
  sub?: React.ReactNode
  /** Conversion from the previous stage, e.g. "7.6%". */
  rate?: string
  /** A change worth calling out, drawn in green with an up arrow. */
  trend?: React.ReactNode
  /** 0–1: how much of the list has reached this stage. */
  share?: number
  /** The stage where work is waiting. */
  current?: boolean
  className?: string
}) {
  const Icon = icon ?? ICON[stage]
  return (
    <div
      role="listitem"
      style={{ "--hue": HUE[stage] } as React.CSSProperties}
      className={cn(
        "relative flex min-w-0 flex-col gap-3 overflow-hidden rounded-xl p-4 sm:p-5",
        "bg-[color-mix(in_oklab,var(--hue)_7%,var(--card))] shadow-[0_0_0_1px_color-mix(in_oklab,var(--hue)_16%,transparent),0_1px_2px_oklch(0.25_0.04_262/0.04)]",
        "dark:bg-[color-mix(in_oklab,var(--hue)_12%,var(--card))] dark:shadow-[0_0_0_1px_color-mix(in_oklab,var(--hue)_22%,transparent)]",
        className
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <Icon className="size-6 text-(--hue)" strokeWidth={2.1} />
        {current ? (
          <span className="stamp stamp-land h-5 px-1.5 text-[11px] text-(--hue)">
            Next
          </span>
        ) : rate ? (
          <span
            className="tabular text-xs font-medium text-muted-foreground"
            title="Conversion from the previous stage"
          >
            {rate}
          </span>
        ) : null}
      </div>
      <div className="flex min-w-0 flex-col gap-1">
        <span className="truncate text-[13px] font-medium text-foreground/75">
          {label}
        </span>
        <span className="tabular text-[26px] leading-8 font-bold tracking-[-0.03em] sm:text-[28px]">
          {value}
        </span>
      </div>
      {(trend || sub) && (
        <div className="flex min-w-0 flex-col gap-0.5 text-xs">
          {trend && (
            <span className="flex items-center gap-1 font-semibold text-success">
              {trend}
            </span>
          )}
          {sub && (
            <span className="truncate text-muted-foreground">{sub}</span>
          )}
        </div>
      )}
      {share !== undefined && (
        <div
          aria-hidden
          className="mt-auto h-1.5 overflow-hidden rounded-full bg-[color-mix(in_oklab,var(--hue)_14%,transparent)]"
        >
          <div
            className="h-full rounded-full bg-(--hue) transition-[width] duration-700 ease-out"
            style={{ width: `${Math.max(share > 0 ? 3 : 0, share * 100)}%` }}
          />
        </div>
      )}
    </div>
  )
}
