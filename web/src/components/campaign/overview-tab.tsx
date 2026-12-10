import {
  ArrowRightIcon,
  ClipboardCheckIcon,
  FileSpreadsheetIcon,
  MailIcon,
  MonitorPlayIcon,
  RadarIcon,
  SendIcon,
  SquareIcon,
} from "lucide-react"

import { Link } from "react-router"

import { JobConsole } from "@/components/job-console"
import { StackedBar } from "@/components/progress-bar"
import { Panel } from "@/components/panel"
import {
  JobStatusBadge,
  StatusGlyph,
  leadGlyph,
} from "@/components/status-badge"
import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Progress } from "@/components/ui/progress"
import { useJobs, useStopJob, useSystem, type StartJob } from "@/hooks/queries"
import { useJobStream } from "@/hooks/use-job-stream"
import type { Campaign, Progress as JobProgress, Reason } from "@/lib/api"
import { ago, duration, num, pct } from "@/lib/format"
import { JOB_KIND, LEAD_STATUS, STATUS_ORDER, TONE_TEXT } from "@/lib/status"
import { cn } from "@/lib/utils"
import { LiveStrip } from "@/pages/live"
import { statusSegments } from "@/pages/campaigns"
import { Pipeline } from "@/pages/dashboard"

type Tab = "overview" | "leads" | "review" | "emails" | "activity" | "settings"

const COUNT_LABELS: Record<string, string> = {
  forms: "forms found",
  email_only: "email only",
  skipped: "skipped",
  errors: "errors",
  sent: "sent",
  unconfirmed: "unconfirmed",
  failed: "failed",
  filled: "filled",
  replies: "replies",
  opt_outs: "opt-outs",
}

function RunPanel({
  campaign,
  onLead,
}: {
  campaign: Campaign
  onLead: (id: number) => void
}) {
  const { data: sys } = useSystem()
  const { data: jobs } = useJobs(campaign.id)
  const stop = useStopJob()
  const live = sys?.job?.campaign_id === campaign.id ? sys.job : null
  const latest = live ?? jobs?.[0] ?? null
  const stream = useJobStream(latest?.id ?? null)
  if (!latest) return null

  const job = stream.job ?? latest
  const p = (stream.progress ?? job.progress ?? job.stats) as
    JobProgress | undefined
  const running = !!live
  const counts = Object.entries(p ?? {}).filter(
    ([k, v]) => COUNT_LABELS[k] && v
  ) as [string, number][]

  return (
    <Panel
      live={running}
      title={
        <>
          {running ? (
            <span className="size-2 signal-pulse rounded-full bg-brand" />
          ) : null}
          {running
            ? `${JOB_KIND[job.kind]} in progress`
            : `Last run · ${JOB_KIND[job.kind]}`}
        </>
      }
      description={
        <span>
          {running
            ? `started ${ago(job.started_at)} · ${duration(job.started_at, null)}`
            : `${ago(job.finished_at ?? job.started_at)} · took ${duration(job.started_at, job.finished_at)}`}
        </span>
      }
      actions={
        running ? (
          <>
            <Button size="sm" variant="ghost" asChild>
              <Link to="/live">
                <MonitorPlayIcon data-icon="inline-start" /> Watch live
              </Link>
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={stop.isPending}
              onClick={() => stop.mutate(job.id)}
            >
              <SquareIcon data-icon="inline-start" /> Stop
            </Button>
          </>
        ) : (
          <JobStatusBadge status={job.status} />
        )
      }
      flush
      bodyClassName="flex flex-col"
    >
      {((p && p.total > 0) || running) && (
        <div className="flex flex-col gap-3 p-4">
          {p && p.total > 0 && (
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <span>
                  <span className="tabular text-[13px] text-foreground">
                    {num(p.done)}
                  </span>
                  <span className="tabular">/{num(p.total)}</span> done
                </span>
                {counts.map(([k, v]) => (
                  <span key={k}>
                    <span className="tabular text-foreground">{num(v)}</span>{" "}
                    {COUNT_LABELS[k]}
                  </span>
                ))}
                <span className="tabular ml-auto">{pct(p.done, p.total)}</span>
              </div>
              <Progress
                value={(p.done / p.total) * 100}
                className={cn("h-[3px]", !running && "*:bg-foreground/45")}
              />
            </div>
          )}
          {running && <LiveStrip />}
        </div>
      )}
      <JobConsole
        logs={stream.logs}
        onLead={onLead}
        className={cn("border-t", running ? "h-72" : "h-52")}
      />
    </Panel>
  )
}

function NextStep({
  campaign,
  onTab,
  onRun,
}: {
  campaign: Campaign
  onTab: (t: Tab) => void
  onRun: (b: StartJob) => void
}) {
  const { data: sys } = useSystem()
  const s = campaign.stats
  const busy = !!sys?.job
  const approval = campaign.settings.message.require_approval
  const toReview = approval ? s.by_status.ready - s.approved_ready : 0

  let step: {
    icon: typeof RadarIcon
    title: string
    text: string
    action: React.ReactNode
  } | null = null
  if (s.by_status.pending > 0) {
    step = {
      icon: RadarIcon,
      title: `${num(s.by_status.pending)} leads waiting to be visited`,
      text: "Hit-Sniper will open each website, look for a contact form and email addresses, and write a message. Nothing is sent yet.",
      action: (
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => onRun({ kind: "prepare", limit: 10 })}
          >
            Try 10 first
          </Button>
          <Button
            size="sm"
            disabled={busy}
            onClick={() => onRun({ kind: "prepare" })}
          >
            <RadarIcon data-icon="inline-start" /> Find contacts
          </Button>
        </div>
      ),
    }
  } else if (toReview > 0) {
    step = {
      icon: ClipboardCheckIcon,
      title: `${num(toReview)} message${toReview === 1 ? "" : "s"} to review`,
      text: "Read and edit each message before it's sent. Approve the good ones; reject the rest.",
      action: (
        <Button size="sm" onClick={() => onTab("review")}>
          Start reviewing <ArrowRightIcon data-icon="inline-end" />
        </Button>
      ),
    }
  } else if ((approval ? s.approved_ready : s.by_status.ready) > 0) {
    step = {
      icon: SendIcon,
      title: `${num(approval ? s.approved_ready : s.by_status.ready)} forms ready to submit`,
      text: "Do a dry run first to check the screenshots, then send.",
      action: (
        <Button
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={() => onRun({ kind: "dry_run", limit: 5 })}
        >
          Dry run 5
        </Button>
      ),
    }
  }
  if (!step || sys?.job?.campaign_id === campaign.id) return null
  const { title, text, action } = step
  const Icon = step.icon
  return (
    <div className="flex flex-col gap-3 rounded-[10px] surface px-4 py-3 sm:flex-row sm:items-center">
      <Icon className="size-4 shrink-0 text-muted-foreground max-sm:hidden" />
      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-semibold">
          <span className="mr-2 text-[11px] font-medium text-muted-foreground">
            Next
          </span>
          {title}
        </div>
        <div className="text-xs text-muted-foreground">{text}</div>
      </div>
      {action}
    </div>
  )
}

function Reasons({
  title,
  reasons,
  total,
}: {
  title: string
  reasons?: Reason[]
  total: number
}) {
  if (!reasons?.length) return null
  return (
    <Panel
      title={title}
      actions={
        <span className="tabular text-[11px] text-muted-foreground">
          {num(total)} lead{total === 1 ? "" : "s"}
        </span>
      }
      flush
    >
      <ul className="divide-y">
        {reasons.map((r) => (
          <li
            key={r.reason}
            className="grid grid-cols-[minmax(0,1fr)_5rem_3.5rem] items-center gap-3 px-4 py-2 text-[13px]"
          >
            <span className="truncate">{r.label}</span>
            <span className="h-[3px] overflow-hidden rounded-full bg-muted">
              <span
                className="block h-full rounded-full bg-foreground/45"
                style={{ width: pct(r.count, total) }}
              />
            </span>
            <span className="tabular text-right text-muted-foreground">
              {num(r.count)}
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  )
}

export function OverviewTab({
  campaign,
  onImport,
  onLead,
  onTab,
  onRun,
}: {
  campaign: Campaign
  onImport: () => void
  onLead: (id: number) => void
  onTab: (t: Tab) => void
  onRun: (b: StartJob) => void
}) {
  const s = campaign.stats
  if (s.total === 0) {
    return (
      <Empty className="rounded-[10px] surface">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <FileSpreadsheetIcon />
          </EmptyMedia>
          <EmptyTitle>Import your leads</EmptyTitle>
          <EmptyDescription>
            Upload a CSV with a website column. Company, first name and country
            columns make messages more personal.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button onClick={onImport}>Upload CSV</Button>
        </EmptyContent>
      </Empty>
    )
  }
  const hasReasons =
    !!campaign.skip_reasons?.length || !!campaign.fail_reasons?.length
  return (
    <div className="flex flex-col gap-5">
      <NextStep campaign={campaign} onTab={onTab} onRun={onRun} />
      <Pipeline stats={s} />
      <RunPanel campaign={campaign} onLead={onLead} />
      <div className="grid min-w-0 gap-5 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <Panel
          title="Lead status"
          actions={
            <Button
              variant="ghost"
              size="xs"
              className="text-muted-foreground"
              onClick={() => onTab("leads")}
            >
              Open leads <ArrowRightIcon data-icon="inline-end" />
            </Button>
          }
          bodyClassName="flex flex-col gap-3"
        >
          <StackedBar segments={statusSegments(s)} />
          <ul className="flex flex-col">
            {STATUS_ORDER.filter((k) => s.by_status[k] > 0).map((k) => (
              <li
                key={k}
                className="flex items-center gap-2.5 py-1 text-[13px]"
              >
                <StatusGlyph
                  glyph={leadGlyph(k)}
                  className={TONE_TEXT[LEAD_STATUS[k].tone]}
                />
                <span className="flex-1">{LEAD_STATUS[k].label}</span>
                <span className="tabular text-muted-foreground">
                  {num(s.by_status[k])}
                </span>
              </li>
            ))}
          </ul>
          <div className="flex items-center gap-2.5 border-t pt-3 text-[13px]">
            <MailIcon className="size-3.5 text-muted-foreground" />
            <span className="flex-1">Emails collected</span>
            <span className="tabular">{num(s.emails)}</span>
          </div>
        </Panel>
        <div
          className={cn(
            "grid min-w-0 content-start gap-5",
            !!campaign.skip_reasons?.length &&
              !!campaign.fail_reasons?.length &&
              "xl:grid-cols-2"
          )}
        >
          <Reasons
            title="Why leads were skipped"
            reasons={campaign.skip_reasons}
            total={s.by_status.skipped}
          />
          <Reasons
            title="Why submissions failed"
            reasons={campaign.fail_reasons}
            total={s.by_status.failed}
          />
          {!hasReasons && (
            <Panel title="Skips & failures">
              <p className="text-sm text-muted-foreground">
                Nothing skipped or failed yet. Reasons show up here once sites
                are visited.
              </p>
            </Panel>
          )}
        </div>
      </div>
    </div>
  )
}
