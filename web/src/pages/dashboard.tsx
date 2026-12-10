import {
  ArrowRightIcon,
  ArrowUpIcon,
  BarChart3Icon,
  FolderPlusIcon,
  MailCheckIcon,
  MonitorIcon,
  MonitorPlayIcon,
  SendIcon,
  TargetIcon,
  UsersIcon,
  WrenchIcon,
} from "lucide-react"
import { useState } from "react"
import { Link, useNavigate } from "react-router"
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Label,
  Pie,
  PieChart,
  XAxis,
  YAxis,
} from "recharts"

import { LeadSheet } from "@/components/lead-sheet"
import { Metric, MetricStrip } from "@/components/metric-strip"
import { NewCampaignDialog } from "@/components/new-campaign-dialog"
import { PageHeader } from "@/components/page-header"
import { Panel } from "@/components/panel"
import { StackedBar } from "@/components/progress-bar"
import { StatusGlyph, ToneBadge } from "@/components/status-badge"
import { Button } from "@/components/ui/button"
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { useDashboard, useLive, useSystem } from "@/hooks/queries"
import { useLiveFrames } from "@/hooks/use-live-frames"
import type { Activity, Dashboard, RecentLead, Stats } from "@/lib/api"
import { ago, num, pct } from "@/lib/format"
import { REASONS, type Tone } from "@/lib/status"
import { statusSegments } from "@/pages/campaigns"

/* ------------------------------------------------------------------ setup */

function SetupStrip() {
  const { data: sys } = useSystem()
  if (!sys) return null
  const todo = sys.checks.filter(
    (c) => !c.ok && (c.required || c.key === "gemini")
  )
  if (todo.length === 0) return null
  const done = sys.checks.filter((c) => c.ok).length
  return (
    <section className="flex flex-col gap-4 rounded-xl border border-warning/30 bg-[color-mix(in_oklab,var(--warning)_7%,var(--card))] p-4 sm:flex-row sm:items-center sm:p-5">
      <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-warning/15 text-warning">
        <WrenchIcon className="size-5" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h2 className="flex items-center gap-2 text-[15px] font-semibold">
          Finish setting up
          <span className="tabular text-xs font-medium text-muted-foreground">
            {done} of {sys.checks.length} done
          </span>
        </h2>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted-foreground">
          {todo.map((c) => (
            <li key={c.key} className="flex items-center gap-1.5">
              <StatusGlyph
                glyph="pending"
                className={c.required ? "text-warning" : "text-faint"}
              />
              <span className="text-foreground">{c.label}</span>
              {!c.required && <span className="text-xs">(optional)</span>}
            </li>
          ))}
        </ul>
      </div>
      <Button variant="outline" asChild className="shrink-0">
        <Link to="/settings">
          Open settings <ArrowRightIcon data-icon="inline-end" />
        </Link>
      </Button>
    </section>
  )
}

/* ------------------------------------------------------------- pipeline */

/** Lead list to conversation, one tile per stage. Used on campaign pages. */
export function Pipeline({ stats: s }: { stats: Stats }) {
  const found = s.forms_found + s.by_status.email_only
  const share = (v: number) => (s.total ? v / s.total : 0)
  // Where work is waiting: unvisited leads, then messages ready to send, then replies.
  const next =
    s.by_status.pending > 0
      ? "visited"
      : s.by_status.ready > 0
        ? "submitted"
        : s.sent > 0
          ? "replied"
          : null
  return (
    <MetricStrip>
      <Metric
        stage="leads"
        label="Leads"
        value={num(s.total)}
        share={1}
        sub={`${num(s.by_status.pending)} waiting`}
      />
      <Metric
        stage="visited"
        current={next === "visited"}
        label="Visited"
        value={num(s.processed)}
        rate={pct(s.processed, s.total)}
        share={share(s.processed)}
        sub={`${num(s.by_status.skipped)} skipped · ${num(s.by_status.error)} errors`}
      />
      <Metric
        stage="found"
        label="Form or email"
        value={num(found)}
        rate={pct(found, s.processed)}
        share={share(found)}
        sub={`${num(s.forms_found)} forms · ${num(s.by_status.email_only)} email only`}
      />
      <Metric
        stage="submitted"
        current={next === "submitted"}
        label="Submitted"
        value={num(s.sent)}
        rate={pct(s.sent, s.forms_found)}
        share={share(s.sent)}
        sub={`${num(s.by_status.ready)} ready · ${num(s.by_status.failed)} failed`}
      />
      <Metric
        stage="replied"
        current={next === "replied"}
        label="Replied"
        value={num(s.replied)}
        rate={pct(s.replied, s.sent)}
        share={share(s.replied)}
        sub={s.opted_out ? `${num(s.opted_out)} opted out` : "No opt-outs"}
      />
      <Metric
        stage="emails"
        label="Emails"
        value={num(s.emails)}
        sub={`from ${num(s.with_email)} site${s.with_email === 1 ? "" : "s"}`}
      />
    </MetricStrip>
  )
}

/* ----------------------------------------------------------- stat tiles */

function sum(days: Activity[], key: "sent" | "replied") {
  return days.reduce((a, d) => a + d[key], 0)
}

function StatTiles({ data }: { data: Dashboard }) {
  const s = data.stats
  // The activity series ends today, so its 7th-last day starts this week.
  const weekStart = data.activity.at(-7)?.date
  const newThisWeek = weekStart
    ? data.campaigns.filter(
        (c) =>
          new Date(c.created_at).getTime() >=
          new Date(weekStart + "T00:00").getTime()
      ).length
    : 0
  const thisWeek = sum(data.activity.slice(-7), "sent")
  const lastWeek = sum(data.activity.slice(-14, -7), "sent")
  const change = lastWeek > 0 ? ((thisWeek - lastWeek) / lastWeek) * 100 : null
  const sendTrend =
    thisWeek > 0
      ? change === null
        ? `${num(thisWeek)} this week`
        : change > 0
          ? `+${change.toFixed(1)}% vs last week`
          : null
      : null
  return (
    <MetricStrip className="grid-cols-2 sm:grid-cols-2 xl:grid-cols-4">
      <Metric
        stage="leads"
        icon={SendIcon}
        label="Total campaigns"
        value={num(data.campaigns.length)}
        trend={
          newThisWeek > 0 && (
            <>
              <ArrowUpIcon className="size-3.5" />+{newThisWeek} this week
            </>
          )
        }
        sub={newThisWeek > 0 ? undefined : "None new this week"}
      />
      <Metric
        stage="submitted"
        icon={UsersIcon}
        label="Leads"
        value={num(s.total)}
        sub={`${num(s.processed)} visited · ${pct(s.processed, s.total)}`}
      />
      <Metric
        stage="emails"
        icon={MailCheckIcon}
        label="Emails found"
        value={num(s.emails)}
        sub={`from ${num(s.with_email)} site${s.with_email === 1 ? "" : "s"}`}
      />
      <Metric
        stage="found"
        icon={TargetIcon}
        label="Submissions"
        value={num(s.sent)}
        trend={
          sendTrend && (
            <>
              <ArrowUpIcon className="size-3.5" />
              {sendTrend}
            </>
          )
        }
        sub={`${num(s.replied)} replies · ${s.reply_rate}% reply rate`}
      />
    </MetricStrip>
  )
}

/* ---------------------------------------------------- campaign activity */

const activityConfig = {
  sent: { label: "Submitted", color: "var(--chart-1)" },
  replied: { label: "Replies", color: "var(--chart-2)" },
} satisfies ChartConfig

const RANGES = {
  "7": "Last 7 days",
  "14": "Last 14 days",
  "30": "Last 30 days",
}

function ActivityPanel({ activity }: { activity: Activity[] }) {
  const [range, setRange] = useState<keyof typeof RANGES>("7")
  const days = activity.slice(-Number(range))
  const sent = sum(days, "sent")
  const replied = sum(days, "replied")
  const weekly = range === "7"
  const label = (d: string) =>
    new Date(d + "T00:00").toLocaleDateString(
      undefined,
      weekly ? { weekday: "short" } : { month: "short", day: "numeric" }
    )
  return (
    <Panel
      title="Campaign activity"
      icon={BarChart3Icon}
      actions={
        <Select
          value={range}
          onValueChange={(v) => setRange(v as keyof typeof RANGES)}
        >
          <SelectTrigger size="sm" aria-label="Date range" className="w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="end">
            {Object.entries(RANGES).map(([k, v]) => (
              <SelectItem key={k} value={k}>
                {v}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      }
      bodyClassName="flex flex-col gap-3 px-2 pt-1 pb-3 sm:px-3"
    >
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 px-3 text-[13px] text-muted-foreground">
        <span className="flex items-center gap-2">
          <span className="size-2.5 rounded-full bg-(--chart-1)" />
          Submitted
          <span className="tabular font-semibold text-foreground">
            {num(sent)}
          </span>
        </span>
        <span className="flex items-center gap-2">
          <span className="size-2.5 rounded-full bg-(--chart-2)" />
          Replies
          <span className="tabular font-semibold text-foreground">
            {num(replied)}
          </span>
        </span>
      </div>
      <div className="relative">
        <ChartContainer
          config={activityConfig}
          className="aspect-auto h-64 w-full"
        >
          <AreaChart data={days} margin={{ left: -12, right: 12, top: 12 }}>
            <defs>
              <linearGradient id="fill-sent" x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="0%"
                  stopColor="var(--color-sent)"
                  stopOpacity={0.28}
                />
                <stop
                  offset="100%"
                  stopColor="var(--color-sent)"
                  stopOpacity={0.02}
                />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="var(--grid-line)" />
            <XAxis
              dataKey="date"
              tickLine={false}
              axisLine={false}
              tickMargin={10}
              padding={{ left: 12, right: 12 }}
              minTickGap={weekly ? 0 : 24}
              tickFormatter={label}
            />
            <YAxis
              allowDecimals={false}
              tickLine={false}
              axisLine={false}
              width={44}
              tickFormatter={(v: number) =>
                v >= 1000 ? `${(v / 1000).toFixed(v % 1000 ? 1 : 0)}k` : `${v}`
              }
            />
            <ChartTooltip
              cursor={{ stroke: "var(--color-sent)", strokeDasharray: "4 4" }}
              content={
                <ChartTooltipContent
                  labelFormatter={(d) =>
                    new Date(String(d) + "T00:00").toLocaleDateString(
                      undefined,
                      { weekday: "short", month: "short", day: "numeric" }
                    )
                  }
                />
              }
            />
            <Area
              dataKey="sent"
              type="monotone"
              stroke="var(--color-sent)"
              strokeWidth={2.5}
              fill="url(#fill-sent)"
              dot={{ r: 3.5, fill: "var(--card)", strokeWidth: 2 }}
              activeDot={{ r: 5.5, strokeWidth: 2, stroke: "var(--card)" }}
            />
            <Area
              dataKey="replied"
              type="monotone"
              stroke="var(--color-replied)"
              strokeWidth={2}
              fill="transparent"
              dot={false}
              activeDot={{ r: 4.5, strokeWidth: 2, stroke: "var(--card)" }}
            />
          </AreaChart>
        </ChartContainer>
        {sent + replied === 0 && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1 pb-8 text-center">
            <p className="rounded-md bg-card/90 px-2 text-[13px] font-medium">
              Nothing sent in this period
            </p>
            <p className="max-w-xs rounded-md bg-card/90 px-2 text-xs text-pretty text-muted-foreground">
              Approve messages in a campaign’s Review queue, then send.
            </p>
          </div>
        )}
      </div>
    </Panel>
  )
}

/* ------------------------------------------------------ campaign status */

const STATUS_SLICES = [
  { key: "running", label: "Running", color: "var(--chart-1)" },
  { key: "progress", label: "In progress", color: "var(--chart-3)" },
  { key: "completed", label: "Completed", color: "var(--chart-2)" },
  { key: "new", label: "Not started", color: "var(--chart-5)" },
] as const

type SliceKey = (typeof STATUS_SLICES)[number]["key"]

function campaignState(
  c: Dashboard["campaigns"][number],
  runningId: number | null | undefined
): SliceKey {
  if (c.id === runningId) return "running"
  if (c.stats.total === 0) return "new"
  if (c.stats.by_status.pending > 0 || c.stats.by_status.ready > 0)
    return "progress"
  return "completed"
}

function CampaignStatusPanel({
  campaigns,
}: {
  campaigns: Dashboard["campaigns"]
}) {
  const { data: sys } = useSystem()
  const runningId = sys?.job?.campaign_id
  const counts = STATUS_SLICES.map((s) => ({
    ...s,
    value: campaigns.filter((c) => campaignState(c, runningId) === s.key)
      .length,
  }))
  const shown = counts.filter((c) => c.value > 0)
  const total = campaigns.length
  const config: ChartConfig = Object.fromEntries(
    counts.map((s) => [s.key, { label: s.label, color: s.color }])
  )
  return (
    <Panel title="Campaign status" bodyClassName="flex flex-col gap-4">
      <ChartContainer config={config} className="mx-auto aspect-square h-48">
        <PieChart>
          <ChartTooltip
            content={<ChartTooltipContent nameKey="key" hideLabel />}
          />
          <Pie
            data={shown}
            dataKey="value"
            nameKey="key"
            innerRadius={62}
            outerRadius={86}
            paddingAngle={shown.length > 1 ? 3 : 0}
            cornerRadius={6}
            strokeWidth={0}
          >
            {shown.map((c) => (
              <Cell key={c.key} fill={c.color} />
            ))}
            <Label
              content={({ viewBox }) => {
                if (!viewBox || !("cx" in viewBox)) return null
                const cx = viewBox.cx ?? 0
                const cy = viewBox.cy ?? 0
                return (
                  <text x={cx} y={cy} textAnchor="middle">
                    <tspan
                      x={cx}
                      y={cy + 4}
                      className="fill-foreground text-[28px] font-bold"
                    >
                      {num(total)}
                    </tspan>
                    <tspan
                      x={cx}
                      y={cy + 24}
                      className="fill-muted-foreground text-xs"
                    >
                      {total === 1 ? "Campaign" : "Campaigns"}
                    </tspan>
                  </text>
                )
              }}
            />
          </Pie>
        </PieChart>
      </ChartContainer>
      <ul className="flex flex-col gap-2.5 text-[13px]">
        {counts.map((c) => (
          <li key={c.key} className="flex items-center gap-2.5">
            <span
              className="size-2.5 shrink-0 rounded-full"
              style={{ background: c.color }}
            />
            <span className="flex-1 text-foreground/85">{c.label}</span>
            <span className="tabular w-8 text-right font-semibold">
              {num(c.value)}
            </span>
            <span className="tabular w-11 text-right text-xs font-medium text-muted-foreground">
              {pct(c.value, total)}
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  )
}

/* --------------------------------------------------------- recent leads */

function contactState(l: RecentLead): {
  label: string
  tone: Tone
  title?: string
} {
  if (l.has_form) return { label: "Form found", tone: "success" }
  if (l.status === "email_only" || l.emails.length > 0)
    return { label: "Email found", tone: "violet" }
  if (l.status === "error")
    return { label: "Error", tone: "danger", title: REASONS[l.reason] }
  if (l.reason === "no_form_no_email")
    return { label: "Not found", tone: "danger" }
  return {
    label: "Skipped",
    tone: "neutral",
    title: REASONS[l.reason] ?? l.reason,
  }
}

function reviewState(l: RecentLead): { label: string; tone: Tone } | null {
  if (l.replied_at) return { label: "Replied", tone: "success" }
  if (l.status === "sent" || l.status === "sent_unconfirmed")
    return { label: "Sent", tone: "info" }
  if (l.status === "failed") return { label: "Failed", tone: "danger" }
  if (l.status === "ready")
    return l.approved
      ? { label: "Approved", tone: "success" }
      : { label: "Awaiting", tone: "warning" }
  return null
}

function RecentLeadsPanel({ leads }: { leads: RecentLead[] }) {
  const [open, setOpen] = useState<number | null>(null)
  return (
    <Panel
      title="Recent leads"
      icon={UsersIcon}
      flush
      actions={
        leads[0] && (
          <Button variant="link" size="sm" asChild className="px-0">
            <Link to={`/campaigns/${leads[0].campaign_id}/leads`}>
              View all <ArrowRightIcon data-icon="inline-end" />
            </Link>
          </Button>
        )
      }
    >
      {leads.length === 0 ? (
        <p className="px-5 pb-5 text-[13px] text-muted-foreground">
          Leads show up here as soon as a run visits them.
        </p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-5">Domain</TableHead>
              <TableHead>Contact</TableHead>
              <TableHead className="max-sm:hidden">Review</TableHead>
              <TableHead className="pr-5 text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {leads.map((l) => {
              const contact = contactState(l)
              const review = reviewState(l)
              return (
                <TableRow key={l.id}>
                  <TableCell className="max-w-[9.5rem] pl-5 sm:max-w-56">
                    <div className="truncate font-medium">
                      {l.domain || l.company || "—"}
                    </div>
                    <div className="truncate text-xs text-muted-foreground">
                      {l.campaign_name} · {ago(l.updated_at)}
                    </div>
                  </TableCell>
                  <TableCell>
                    <span title={contact.title}>
                      <ToneBadge tone={contact.tone}>{contact.label}</ToneBadge>
                    </span>
                  </TableCell>
                  <TableCell className="max-sm:hidden">
                    {review ? (
                      <ToneBadge tone={review.tone}>{review.label}</ToneBadge>
                    ) : (
                      <span className="text-faint">—</span>
                    )}
                  </TableCell>
                  <TableCell className="pr-5 text-right">
                    <Button
                      variant="outline"
                      size="xs"
                      onClick={() => setOpen(l.id)}
                    >
                      View
                    </Button>
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      )}
      <LeadSheet leadId={open} onOpenChange={(o) => !o && setOpen(null)} />
    </Panel>
  )
}

/* -------------------------------------------------------- live sessions */

function LiveSessionsPanel() {
  const { data: live } = useLive()
  const frames = useLiveFrames(!!live?.running)
  const slots = (live?.slots ?? [])
    .slice()
    .sort(
      (a, b) => Number(b.state === "working") - Number(a.state === "working")
    )
    .slice(0, 3)
  const running = !!live?.running && slots.length > 0
  return (
    <Panel
      title="Live sessions"
      icon={MonitorIcon}
      actions={
        <Button variant="link" size="sm" asChild className="px-0">
          <Link to="/live">
            View all <ArrowRightIcon data-icon="inline-end" />
          </Link>
        </Button>
      }
      bodyClassName="px-5 pt-1 pb-5"
    >
      {!running ? (
        <div className="flex h-full min-h-44 flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border-strong px-4 py-6 text-center">
          <MonitorPlayIcon className="size-7 text-faint" />
          <div className="flex flex-col gap-0.5">
            <p className="text-[13px] font-medium">No browsers running</p>
            <p className="text-xs text-pretty text-muted-foreground">
              Start “Find contacts” or “Send” in a campaign to watch each
              browser work here.
            </p>
          </div>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {slots.map((s) => {
            const src = frames.bySlot[s.index]
            const working = s.state === "working"
            return (
              <li key={s.index} className="flex min-w-0 flex-col gap-2">
                <Link
                  to="/live"
                  className="relative block aspect-[4/3] overflow-hidden rounded-lg bg-muted shadow-edge transition-shadow hover:shadow-edge-strong"
                  aria-label={`Browser ${s.index + 1}: ${s.domain || "idle"}`}
                >
                  {src ? (
                    <img
                      src={src}
                      alt=""
                      className="size-full object-cover object-top"
                    />
                  ) : (
                    <span className="flex size-full items-center justify-center">
                      <MonitorIcon className="size-6 text-faint" />
                    </span>
                  )}
                </Link>
                <div className="flex min-w-0 items-start gap-1.5 text-xs">
                  {working ? (
                    <span className="caret mt-1" />
                  ) : (
                    <span className="mt-1 size-2 shrink-0 rounded-full bg-faint/60" />
                  )}
                  <span className="flex min-w-0 flex-col">
                    <span className="line-clamp-2 font-medium text-foreground/85">
                      {working ? s.stage || "Working" : s.result || "Idle"}
                    </span>
                    {s.domain && (
                      <span className="truncate text-muted-foreground">
                        {s.domain}
                      </span>
                    )}
                  </span>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </Panel>
  )
}

/* -------------------------------------------------------- campaign list */

function CampaignsPanel({
  campaigns,
}: {
  campaigns: Dashboard["campaigns"]
}) {
  const navigate = useNavigate()
  return (
    <Panel
      title="Campaigns"
      icon={SendIcon}
      description={`${num(campaigns.length)} total`}
      actions={
        <Button variant="link" size="sm" asChild className="px-0">
          <Link to="/campaigns">
            View all <ArrowRightIcon data-icon="inline-end" />
          </Link>
        </Button>
      }
      flush
    >
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-5">Name</TableHead>
            <TableHead className="w-[28%] max-md:hidden">Lead status</TableHead>
            <TableHead className="text-right">Leads</TableHead>
            <TableHead className="text-right max-sm:hidden">Visited</TableHead>
            <TableHead className="text-right">Sent</TableHead>
            <TableHead className="text-right max-sm:hidden">Replies</TableHead>
            <TableHead className="pr-5 text-right">Emails</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {campaigns.slice(0, 8).map((c) => (
            <TableRow
              key={c.id}
              className="cursor-pointer"
              onClick={() => navigate(`/campaigns/${c.id}`)}
            >
              <TableCell className="max-w-64 pl-5">
                <Link
                  to={`/campaigns/${c.id}`}
                  className="block truncate font-medium hover:text-primary"
                  onClick={(e) => e.stopPropagation()}
                >
                  {c.name}
                </Link>
              </TableCell>
              <TableCell className="max-md:hidden">
                <StackedBar segments={statusSegments(c.stats)} />
              </TableCell>
              <TableCell className="tabular text-right">
                {num(c.stats.total)}
              </TableCell>
              <TableCell className="tabular text-right text-muted-foreground max-sm:hidden">
                {pct(c.stats.processed, c.stats.total)}
              </TableCell>
              <TableCell className="tabular text-right">
                {num(c.stats.sent)}
              </TableCell>
              <TableCell className="tabular text-right max-sm:hidden">
                {num(c.stats.replied)}
              </TableCell>
              <TableCell className="tabular pr-5 text-right">
                {num(c.stats.emails)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Panel>
  )
}

/* ------------------------------------------------------------------ page */

export function DashboardPage() {
  const { data, isLoading } = useDashboard()

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Track your outreach progress and manage campaigns"
        actions={<NewCampaignDialog />}
      />
      <SetupStrip />

      {isLoading || !data ? (
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-36 rounded-xl" />
            ))}
          </div>
          <Skeleton className="h-80 rounded-xl" />
        </div>
      ) : data.campaigns.length === 0 ? (
        <Empty className="rounded-xl surface py-16">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <TargetIcon />
            </EmptyMedia>
            <EmptyTitle>No campaigns yet</EmptyTitle>
            <EmptyDescription>
              Create a campaign and upload a CSV of lead websites. Hit-Sniper
              visits each one and finds its contact form or email.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <NewCampaignDialog
              trigger={
                <Button>
                  <FolderPlusIcon data-icon="inline-start" />
                  Create your first campaign
                </Button>
              }
            />
          </EmptyContent>
        </Empty>
      ) : (
        <>
          <StatTiles data={data} />
          <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
            <ActivityPanel activity={data.activity} />
            <CampaignStatusPanel campaigns={data.campaigns} />
          </div>
          <div className="grid min-w-0 gap-6 lg:grid-cols-2 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
            <RecentLeadsPanel leads={data.recent_leads ?? []} />
            <LiveSessionsPanel />
          </div>
          <CampaignsPanel campaigns={data.campaigns} />
        </>
      )}
    </>
  )
}
