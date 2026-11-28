import { Badge } from "@/components/ui/badge"
import type { JobStatus, LeadStatus } from "@/lib/api"
import {
  JOB_STATUS,
  LEAD_STATUS,
  TONE_CLASS,
  TONE_DOT,
  type Tone,
} from "@/lib/status"
import { cn } from "@/lib/utils"

export function ToneBadge({
  tone,
  children,
  dot = true,
  className,
}: {
  tone: Tone
  children: React.ReactNode
  dot?: boolean
  className?: string
}) {
  return (
    <Badge
      variant="secondary"
      className={cn(
        "gap-1.5 border-transparent font-medium",
        TONE_CLASS[tone],
        className
      )}
    >
      {dot && <span className={cn("size-1.5 rounded-full", TONE_DOT[tone])} />}
      {children}
    </Badge>
  )
}

export function StatusBadge({ status }: { status: LeadStatus }) {
  const s = LEAD_STATUS[status]
  return <ToneBadge tone={s.tone}>{s.label}</ToneBadge>
}

export function JobStatusBadge({ status }: { status: JobStatus }) {
  const s = JOB_STATUS[status]
  return (
    <ToneBadge
      tone={s.tone}
      className={cn(
        status === "running" && "[&>span:first-child]:animate-pulse"
      )}
    >
      {s.label}
    </ToneBadge>
  )
}
