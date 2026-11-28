import {
  ArrowRightIcon,
  ClipboardCheckIcon,
  FileSpreadsheetIcon,
  GlobeIcon,
  MailIcon,
  MessageSquareReplyIcon,
  MonitorPlayIcon,
  RadarIcon,
  SendIcon,
  SquareIcon,
  TextCursorInputIcon,
} from "lucide-react"

import { Link } from "react-router"

import { JobConsole } from "@/components/job-console"
import { StackedBar } from "@/components/progress-bar"
import { StatCard } from "@/components/stat-card"
import { JobStatusBadge } from "@/components/status-badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Progress } from "@/components/ui/progress"
import { Spinner } from "@/components/ui/spinner"
import { useJobs, useStopJob, useSystem, type StartJob } from "@/hooks/queries"
import { useJobStream } from "@/hooks/use-job-stream"
import type { Campaign, Progress as JobProgress, Reason } from "@/lib/api"
import { ago, duration, num, pct } from "@/lib/format"
import { JOB_KIND, LEAD_STATUS, STATUS_ORDER, TONE_DOT } from "@/lib/status"
import { cn } from "@/lib/utils"
import { LiveStrip } from "@/pages/live"
import { statusSegments } from "@/pages/campaigns"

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
    <Card className={cn(running && "ring-brand/30")}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          {running && <Spinner className="text-brand" />}
          {running
            ? `${JOB_KIND[job.kind]} in progress`
            : `Last run: ${JOB_KIND[job.kind]}`}
        </CardTitle>
        <CardDescription>
          {running
            ? `Started ${ago(job.started_at)} · ${duration(job.started_at, null)}`
            : `${ago(job.finished_at ?? job.started_at)} · took ${duration(job.started_at, job.finished_at)}`}
        </CardDescription>
        <CardAction className="flex items-center gap-2">
          {running ? (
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
          )}
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {p && p.total > 0 && (
          <div className="flex flex-col gap-2">
            <Progress value={(p.done / p.total) * 100} className="h-1.5" />
            <div className="tabular flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span>
                <span className="font-medium text-foreground">
                  {num(p.done)}
                </span>{" "}
                / {num(p.total)} done
              </span>
              {counts.map(([k, v]) => (
                <span key={k}>
                  <span className="font-medium text-foreground">{num(v)}</span>{" "}
                  {COUNT_LABELS[k]}
                </span>
              ))}
            </div>
          </div>
        )}
        {running && <LiveStrip />}
        <JobConsole
          logs={stream.logs}
          onLead={onLead}
          className={running ? "h-72" : "h-52"}
        />
      </CardContent>
    </Card>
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
    <Card size="sm" className="bg-muted/40">
      <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-background ring-1 ring-foreground/10">
          <Icon className="size-4 text-brand" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-medium">{title}</div>
          <div className="text-sm text-muted-foreground">{text}</div>
        </div>
        {action}
      </CardContent>
    </Card>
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
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>
          {num(total)} lead{total === 1 ? "" : "s"}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col gap-2.5">
          {reasons.map((r) => (
            <li key={r.reason} className="flex flex-col gap-1">
              <div className="flex justify-between text-sm">
                <span>{r.label}</span>
                <span className="tabular text-muted-foreground">
                  {num(r.count)}
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-muted-foreground/40"
                  style={{ width: pct(r.count, total) }}
                />
              </div>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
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
      <Card>
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <FileSpreadsheetIcon />
            </EmptyMedia>
            <EmptyTitle>Import your leads</EmptyTitle>
            <EmptyDescription>
              Upload a CSV with a website column. Company, first name and
              country columns make messages more personal.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button onClick={onImport}>Upload CSV</Button>
          </EmptyContent>
        </Empty>
      </Card>
    )
  }
  return (
    <div className="flex flex-col gap-4">
      <NextStep campaign={campaign} onTab={onTab} onRun={onRun} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Visited"
          value={`${num(s.processed)} / ${num(s.total)}`}
          icon={GlobeIcon}
          sub={`${pct(s.processed, s.total)} of the list`}
        />
        <StatCard
          label="Contact forms"
          value={num(s.forms_found)}
          icon={TextCursorInputIcon}
          sub={`${pct(s.forms_found, s.processed)} of visited sites`}
        />
        <StatCard
          label="Submitted"
          value={num(s.sent)}
          icon={SendIcon}
          accent
          sub={`${num(s.by_status.sent_unconfirmed)} unconfirmed`}
        />
        <StatCard
          label="Replies"
          value={num(s.replied)}
          icon={MessageSquareReplyIcon}
          sub={
            s.sent
              ? `${s.reply_rate}% reply rate`
              : "Connect your inbox in Settings"
          }
        />
      </div>
      <RunPanel campaign={campaign} onLead={onLead} />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle>Lead status</CardTitle>
            <CardAction>
              <Button variant="ghost" size="sm" onClick={() => onTab("leads")}>
                Open <ArrowRightIcon data-icon="inline-end" />
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <StackedBar segments={statusSegments(s)} />
            <ul className="flex flex-col gap-2">
              {STATUS_ORDER.filter((k) => s.by_status[k] > 0).map((k) => (
                <li key={k} className="flex items-center gap-2 text-sm">
                  <span
                    className={cn(
                      "size-2 rounded-full",
                      TONE_DOT[LEAD_STATUS[k].tone]
                    )}
                  />
                  <span className="flex-1">{LEAD_STATUS[k].label}</span>
                  <span className="tabular text-muted-foreground">
                    {num(s.by_status[k])}
                  </span>
                </li>
              ))}
            </ul>
            <div className="flex items-center gap-2 border-t pt-3 text-sm">
              <MailIcon className="size-4 text-muted-foreground" />
              <span className="flex-1">Emails collected</span>
              <span className="tabular font-medium">{num(s.emails)}</span>
            </div>
          </CardContent>
        </Card>
        <div
          className={cn(
            "grid gap-4 lg:col-span-2",
            !!campaign.skip_reasons?.length &&
              !!campaign.fail_reasons?.length &&
              "lg:grid-cols-2"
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
          {!campaign.skip_reasons?.length && !campaign.fail_reasons?.length && (
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Skips & failures</CardTitle>
                <CardDescription>
                  Nothing skipped or failed yet. Reasons will show up here once
                  sites are visited.
                </CardDescription>
              </CardHeader>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
