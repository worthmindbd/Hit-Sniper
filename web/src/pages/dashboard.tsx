import { ArrowRightIcon, FolderPlusIcon, TargetIcon } from "lucide-react"
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts"
import { Link, useNavigate } from "react-router"

import { Metric, MetricStrip } from "@/components/metric-strip"
import { NewCampaignDialog } from "@/components/new-campaign-dialog"
import { PageHeader } from "@/components/page-header"
import { Panel } from "@/components/panel"
import { StackedBar } from "@/components/progress-bar"
import { JobStatusBadge, StatusGlyph } from "@/components/status-badge"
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
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { useDashboard, useSystem } from "@/hooks/queries"
import type { Activity, Stats } from "@/lib/api"
import { ago, num, pct } from "@/lib/format"
import { JOB_KIND } from "@/lib/status"
import { cn } from "@/lib/utils"
import { statusSegments } from "@/pages/campaigns"

const chartConfig = {
  sent: { label: "Submitted", color: "var(--chart-1)" },
  replied: { label: "Replies", color: "var(--chart-2)" },
} satisfies ChartConfig

function SetupStrip() {
  const { data: sys } = useSystem()
  if (!sys) return null
  const todo = sys.checks.filter(
    (c) => !c.ok && (c.required || c.key === "gemini")
  )
  if (todo.length === 0) return null
  const open = sys.checks.filter((c) => !c.ok)
  const done = sys.checks.filter((c) => c.ok)
  return (
    <Panel
      title={
        <>
          Finish setting up
          <span
            className="flex items-center gap-[3px] max-sm:hidden"
            role="meter"
            aria-valuemin={0}
            aria-valuemax={sys.checks.length}
            aria-valuenow={done.length}
            aria-label="Setup progress"
          >
            {sys.checks.map((c) => (
              <span
                key={c.key}
                className={cn(
                  "h-1.5 w-3 rounded-[2px]",
                  c.ok ? "bg-success/80" : "bg-muted"
                )}
              />
            ))}
          </span>
          <span className="tabular text-[11px] font-normal text-muted-foreground">
            {done.length}/{sys.checks.length}
          </span>
        </>
      }
      description={
        sys.environment === "cloud"
          ? "Cloud mode needs a residential proxy and captcha solving."
          : "Running on your own connection: proxy and captcha are optional."
      }
      actions={
        <Button size="sm" variant="outline" asChild>
          <Link to="/settings">
            Open settings <ArrowRightIcon data-icon="inline-end" />
          </Link>
        </Button>
      }
      flush
    >
      <ul className="grid divide-border sm:grid-cols-2 sm:divide-x xl:grid-cols-3">
        {open.map((c) => (
          <li key={c.key} className="flex items-start gap-2.5 px-4 py-3">
            <StatusGlyph
              glyph="pending"
              className={cn(
                "mt-[3px]",
                c.required ? "text-warning" : "text-muted-foreground"
              )}
            />
            <div className="min-w-0 text-[13px]">
              <span className="font-medium">{c.label}</span>
              <span
                className={cn(
                  "ml-1.5 text-[11px]",
                  c.required ? "text-warning" : "text-muted-foreground"
                )}
              >
                {c.required ? "required" : "optional"}
              </span>
              <div className="text-xs text-pretty text-muted-foreground">
                {c.hint}
              </div>
            </div>
          </li>
        ))}
      </ul>
      {done.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t px-4 py-2 text-xs text-muted-foreground">
          {done.map((c) => (
            <span key={c.key} className="flex items-center gap-1.5">
              <StatusGlyph glyph="done" className="size-3 text-success" />
              {c.label}
            </span>
          ))}
        </div>
      )}
    </Panel>
  )
}

/** Lead list to conversation, as one connected instrument. */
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
        index={0}
        label="Leads"
        value={num(s.total)}
        share={1}
        sub={`${num(s.by_status.pending)} waiting`}
      />
      <Metric
        stage="visited"
        index={1}
        current={next === "visited"}
        label="Visited"
        value={num(s.processed)}
        rate={pct(s.processed, s.total)}
        share={share(s.processed)}
        sub={`${num(s.by_status.skipped)} skipped · ${num(s.by_status.error)} errors`}
      />
      <Metric
        stage="found"
        index={2}
        label="Form or email"
        value={num(found)}
        rate={pct(found, s.processed)}
        share={share(found)}
        sub={`${num(s.forms_found)} forms · ${num(s.by_status.email_only)} email only`}
      />
      <Metric
        stage="submitted"
        index={3}
        current={next === "submitted"}
        label="Submitted"
        value={num(s.sent)}
        rate={pct(s.sent, s.forms_found)}
        share={share(s.sent)}
        sub={`${num(s.by_status.ready)} ready · ${num(s.by_status.failed)} failed`}
      />
      <Metric
        stage="replied"
        index={4}
        current={next === "replied"}
        label="Replied"
        value={num(s.replied)}
        rate={pct(s.replied, s.sent)}
        share={share(s.replied)}
        sub={s.opted_out ? `${num(s.opted_out)} opted out` : "No opt-outs"}
      />
      <Metric
        stage="emails"
        index={5}
        label="Emails"
        value={num(s.emails)}
        sub={`from ${num(s.with_email)} site${s.with_email === 1 ? "" : "s"}`}
      />
    </MetricStrip>
  )
}

/** Fourteen empty day slots: the shape of the chart, honestly blank. */
function EmptyTimeline({ data }: { data: Activity[] }) {
  return (
    <div className="flex h-full min-h-56 flex-col">
      <div className="flex flex-1 flex-col items-center justify-center gap-1 px-6 py-8 text-center [&>p]:bg-card/90 [&>p]:px-2">
        <p className="text-[13px] font-medium">
          Nothing sent in the last 14 days
        </p>
        <p className="max-w-sm text-xs text-pretty text-muted-foreground">
          Submitted forms and replies land here, one column per day. Approve
          messages in a campaign’s Review tab, then send.
        </p>
      </div>
      <div className="grid grid-cols-14 gap-1 border-t border-rule bg-card px-4 pt-2.5 pb-3">
        {data.map((d, i) => (
          <div key={d.date} className="flex flex-col items-center gap-1.5">
            <span
              className={cn(
                "h-1 w-full rounded-[1px]",
                i === data.length - 1 ? "bg-foreground/30" : "bg-muted"
              )}
            />
            <span className="tabular text-[10px] text-faint max-sm:[&:not(:first-child)]:hidden">
              {i % 2 === data.length % 2 || i === data.length - 1
                ? new Date(d.date + "T00:00").toLocaleDateString(undefined, {
                    day: "numeric",
                  })
                : ""}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

function ActivityChart({ data }: { data: Activity[] }) {
  const total = data.reduce((a, d) => a + d.sent + d.replied, 0)
  const sent = data.reduce((a, d) => a + d.sent, 0)
  const replied = data.reduce((a, d) => a + d.replied, 0)
  return (
    <Panel
      title="Last 14 days"
      description="Forms submitted and replies, per day"
      actions={
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-[2px] bg-(--chart-1)" />
            Submitted{" "}
            <span className="tabular text-foreground">{num(sent)}</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-[2px] bg-(--chart-2)" />
            Replies{" "}
            <span className="tabular text-foreground">{num(replied)}</span>
          </span>
        </div>
      }
      bodyClassName={cn(
        "relative graph-paper",
        total ? "pt-3 pb-2 pl-1" : "p-0"
      )}
    >
      {total === 0 ? (
        <EmptyTimeline data={data} />
      ) : (
        <ChartContainer
          config={chartConfig}
          className="aspect-auto h-56 w-full"
        >
          <BarChart data={data} barGap={2} margin={{ left: -16, right: 8 }}>
            <CartesianGrid vertical={false} strokeDasharray="2 3" />
            <XAxis
              dataKey="date"
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              minTickGap={20}
              className="font-mono"
              tickFormatter={(d: string) =>
                new Date(d + "T00:00").toLocaleDateString(undefined, {
                  month: "short",
                  day: "numeric",
                })
              }
            />
            <YAxis
              allowDecimals={false}
              tickLine={false}
              axisLine={false}
              width={40}
              className="font-mono"
            />
            <ChartTooltip
              cursor={{ fill: "var(--muted)", opacity: 0.6 }}
              content={
                <ChartTooltipContent
                  labelFormatter={(d) =>
                    new Date(String(d) + "T00:00").toLocaleDateString(
                      undefined,
                      {
                        weekday: "short",
                        month: "short",
                        day: "numeric",
                      }
                    )
                  }
                />
              }
            />
            <Bar
              dataKey="sent"
              fill="var(--color-sent)"
              radius={[2, 2, 0, 0]}
              maxBarSize={18}
            />
            <Bar
              dataKey="replied"
              fill="var(--color-replied)"
              radius={[2, 2, 0, 0]}
              maxBarSize={18}
            />
          </BarChart>
        </ChartContainer>
      )}
    </Panel>
  )
}

export function DashboardPage() {
  const { data, isLoading } = useDashboard()
  const navigate = useNavigate()
  const s = data?.stats

  return (
    <>
      <PageHeader
        title="Overview"
        meta={
          s ? (
            <>
              <span>
                <span className="tabular text-foreground">
                  {num(data.campaigns.length)}
                </span>{" "}
                campaign{data.campaigns.length === 1 ? "" : "s"}
              </span>
              <span aria-hidden>·</span>
              <span>
                <span className="tabular text-foreground">{num(s.total)}</span>{" "}
                leads
              </span>
              <span aria-hidden>·</span>
              <span>
                <span className="tabular text-foreground">{s.reply_rate}%</span>{" "}
                reply rate
              </span>
            </>
          ) : undefined
        }
        actions={<NewCampaignDialog />}
      />
      <SetupStrip />

      {isLoading || !s ? (
        <div className="flex flex-col gap-6">
          <Skeleton className="h-[124px] rounded-[10px]" />
          <Skeleton className="h-72 rounded-[10px]" />
        </div>
      ) : s.total === 0 ? (
        <Empty className="rounded-[10px] surface">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <TargetIcon />
            </EmptyMedia>
            <EmptyTitle>No leads yet</EmptyTitle>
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
          <Pipeline stats={s} />

          <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1fr)_23rem]">
            <ActivityChart data={data.activity} />
            <Panel
              className="xl:self-start"
              title="Recent runs"
              actions={
                <Button
                  variant="ghost"
                  size="xs"
                  className="text-muted-foreground"
                  asChild
                >
                  <Link to="/activity">
                    All runs <ArrowRightIcon data-icon="inline-end" />
                  </Link>
                </Button>
              }
              flush
            >
              {data.jobs.length === 0 ? (
                <p className="p-4 text-sm text-muted-foreground">
                  No runs yet. Start “Find contacts” in a campaign.
                </p>
              ) : (
                <ul className="divide-y">
                  {data.jobs.slice(0, 7).map((j) => (
                    <li key={j.id}>
                      <Link
                        to={`/activity?job=${j.id}`}
                        className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-[color-mix(in_oklch,var(--foreground)_2.5%,transparent)]"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[13px] font-medium">
                            {JOB_KIND[j.kind]}
                            {j.campaign_name && (
                              <span className="font-normal text-muted-foreground">
                                {" "}
                                · {j.campaign_name}
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            <span className="tabular text-[11px]">#{j.id}</span>{" "}
                            · {ago(j.started_at)}
                          </div>
                        </div>
                        <JobStatusBadge status={j.status} />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>

          <Panel
            title="Campaigns"
            description={`${num(data.campaigns.length)} total`}
            actions={
              <Button
                variant="ghost"
                size="xs"
                className="text-muted-foreground"
                asChild
              >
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
                  <TableHead className="pl-4">Name</TableHead>
                  <TableHead className="w-[28%] max-md:hidden">
                    Lead status
                  </TableHead>
                  <TableHead className="text-right">Leads</TableHead>
                  <TableHead className="text-right max-sm:hidden">
                    Visited
                  </TableHead>
                  <TableHead className="text-right">Sent</TableHead>
                  <TableHead className="text-right max-sm:hidden">
                    Replies
                  </TableHead>
                  <TableHead className="pr-4 text-right">Emails</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.campaigns.slice(0, 8).map((c) => (
                  <TableRow
                    key={c.id}
                    className="cursor-pointer"
                    onClick={() => navigate(`/campaigns/${c.id}`)}
                  >
                    <TableCell className="max-w-64 pl-4">
                      <Link
                        to={`/campaigns/${c.id}`}
                        className="block truncate font-medium"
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
                    <TableCell className="tabular pr-4 text-right">
                      {num(c.stats.emails)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Panel>
        </>
      )}
    </>
  )
}
