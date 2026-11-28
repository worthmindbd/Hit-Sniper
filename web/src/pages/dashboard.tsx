import {
  ArrowRightIcon,
  CheckCircle2Icon,
  CircleIcon,
  FolderPlusIcon,
  GlobeIcon,
  MailIcon,
  MessageSquareReplyIcon,
  SendIcon,
  TargetIcon,
} from "lucide-react"
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts"
import { Link } from "react-router"

import { NewCampaignDialog } from "@/components/new-campaign-dialog"
import { PageHeader } from "@/components/page-header"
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
import type { Stats } from "@/lib/api"
import { ago, num, pct } from "@/lib/format"
import { JOB_KIND } from "@/lib/status"
import { cn } from "@/lib/utils"

const chartConfig = {
  sent: { label: "Submitted", color: "var(--chart-1)" },
  replied: { label: "Replies", color: "var(--chart-2)" },
} satisfies ChartConfig

function SetupChecklist() {
  const { data: sys } = useSystem()
  if (!sys) return null
  const todo = sys.checks.filter(
    (c) => !c.ok && (c.required || c.key === "gemini")
  )
  if (todo.length === 0) return null
  return (
    <Card className="border-brand/20 bg-brand/[0.035] ring-brand/20">
      <CardHeader>
        <CardTitle>Finish setting up</CardTitle>
        <CardDescription>
          {sys.environment === "cloud"
            ? "Cloud mode: a VPS needs a residential proxy and captcha solving to look like a real visitor."
            : "Running locally on your own connection — proxy and captcha solving are optional."}
        </CardDescription>
        <CardAction>
          <Button size="sm" asChild>
            <Link to="/settings">
              Open settings
              <ArrowRightIcon data-icon="inline-end" />
            </Link>
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        <ul className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
          {sys.checks.map((c) => (
            <li key={c.key} className="flex items-start gap-2.5 text-sm">
              {c.ok ? (
                <CheckCircle2Icon className="mt-0.5 size-4 shrink-0 text-success" />
              ) : (
                <CircleIcon
                  className={cn(
                    "mt-0.5 size-4 shrink-0",
                    c.required ? "text-warning" : "text-muted-foreground/60"
                  )}
                />
              )}
              <div className="min-w-0">
                <div
                  className={cn("font-medium", c.ok && "text-muted-foreground")}
                >
                  {c.label}
                  {!c.required && !c.ok && (
                    <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                      optional
                    </span>
                  )}
                </div>
                {!c.ok && (
                  <div className="text-xs text-muted-foreground">{c.hint}</div>
                )}
              </div>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}

function Funnel({ stats }: { stats: Stats }) {
  const steps = [
    { label: "Leads", value: stats.total },
    { label: "Visited", value: stats.processed },
    {
      label: "Form or email found",
      value: stats.forms_found + stats.by_status.email_only,
    },
    { label: "Submitted", value: stats.sent },
    { label: "Replied", value: stats.replied },
  ]
  const max = Math.max(1, stats.total)
  return (
    <div className="flex flex-col gap-3.5">
      {steps.map((s, i) => (
        <div key={s.label} className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between text-sm">
            <span className="text-muted-foreground">{s.label}</span>
            <span className="tabular font-medium">
              {num(s.value)}
              {i > 0 && (
                <span className="ml-2 text-xs font-normal text-muted-foreground">
                  {pct(s.value, steps[i - 1].value)}
                </span>
              )}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-muted">
            <div
              className={cn(
                "h-full rounded-full transition-[width] duration-700",
                i === 4 ? "bg-success" : "bg-brand"
              )}
              style={{
                width: `${(s.value / max) * 100}%`,
                opacity: i === 4 ? 1 : 1 - i * 0.14,
              }}
            />
          </div>
        </div>
      ))}
    </div>
  )
}

export function DashboardPage() {
  const { data, isLoading } = useDashboard()
  const s = data?.stats

  return (
    <>
      <PageHeader
        title="Overview"
        description="Everything across your campaigns — what was found, sent, and who replied."
        actions={<NewCampaignDialog />}
      />
      <SetupChecklist />

      {isLoading || !s ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </div>
      ) : s.total === 0 ? (
        <Card>
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <TargetIcon />
              </EmptyMedia>
              <EmptyTitle>No leads yet</EmptyTitle>
              <EmptyDescription>
                Create a campaign, upload your leads CSV, and Hit-Sniper will
                find each site's contact form or email.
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
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Leads"
              value={num(s.total)}
              icon={GlobeIcon}
              sub={`${num(s.processed)} visited · ${num(s.by_status.pending)} waiting`}
            />
            <StatCard
              label="Submitted"
              value={num(s.sent)}
              icon={SendIcon}
              accent
              sub={`${num(s.by_status.ready)} ready · ${num(s.by_status.failed)} failed`}
            />
            <StatCard
              label="Replies"
              value={num(s.replied)}
              icon={MessageSquareReplyIcon}
              sub={`${s.reply_rate}% reply rate${s.opted_out ? ` · ${s.opted_out} opted out` : ""}`}
            />
            <StatCard
              label="Emails collected"
              value={num(s.emails)}
              icon={MailIcon}
              sub={`from ${num(s.with_email)} site${s.with_email === 1 ? "" : "s"}`}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-5">
            <Card className="lg:col-span-3">
              <CardHeader>
                <CardTitle>Last 14 days</CardTitle>
                <CardDescription>
                  Forms submitted and replies received per day
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ChartContainer
                  config={chartConfig}
                  className="aspect-auto h-56 w-full"
                >
                  <BarChart
                    data={data.activity}
                    barGap={2}
                    margin={{ left: -20, right: 4 }}
                  >
                    <CartesianGrid vertical={false} />
                    <XAxis
                      dataKey="date"
                      tickLine={false}
                      axisLine={false}
                      tickMargin={8}
                      minTickGap={16}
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
                    />
                    <ChartTooltip
                      cursor={false}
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
                      radius={[4, 4, 0, 0]}
                      maxBarSize={22}
                    />
                    <Bar
                      dataKey="replied"
                      fill="var(--color-replied)"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={22}
                    />
                  </BarChart>
                </ChartContainer>
              </CardContent>
            </Card>
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Funnel</CardTitle>
                <CardDescription>
                  From lead list to conversation
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Funnel stats={s} />
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-5">
            <Card className="lg:col-span-3">
              <CardHeader>
                <CardTitle>Campaigns</CardTitle>
                <CardAction>
                  <Button variant="ghost" size="sm" asChild>
                    <Link to="/campaigns">
                      View all <ArrowRightIcon data-icon="inline-end" />
                    </Link>
                  </Button>
                </CardAction>
              </CardHeader>
              <CardContent className="px-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="pl-4">Name</TableHead>
                      <TableHead className="text-right">Leads</TableHead>
                      <TableHead className="text-right">Sent</TableHead>
                      <TableHead className="text-right">Replies</TableHead>
                      <TableHead className="pr-4 text-right">Emails</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.campaigns.slice(0, 6).map((c) => (
                      <TableRow key={c.id}>
                        <TableCell className="max-w-56 pl-4">
                          <Link
                            to={`/campaigns/${c.id}`}
                            className="block truncate font-medium hover:text-brand"
                          >
                            {c.name}
                          </Link>
                        </TableCell>
                        <TableCell className="tabular text-right">
                          {num(c.stats.total)}
                        </TableCell>
                        <TableCell className="tabular text-right">
                          {num(c.stats.sent)}
                        </TableCell>
                        <TableCell className="tabular text-right">
                          {num(c.stats.replied)}
                        </TableCell>
                        <TableCell className="tabular pr-4 text-right">
                          {num(c.stats.emails)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Recent activity</CardTitle>
                <CardAction>
                  <Button variant="ghost" size="sm" asChild>
                    <Link to="/activity">
                      All <ArrowRightIcon data-icon="inline-end" />
                    </Link>
                  </Button>
                </CardAction>
              </CardHeader>
              <CardContent>
                {data.jobs.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No runs yet.</p>
                ) : (
                  <ul className="flex flex-col divide-y">
                    {data.jobs.slice(0, 6).map((j) => (
                      <li
                        key={j.id}
                        className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0"
                      >
                        <div className="min-w-0 flex-1">
                          <Link
                            to={`/activity?job=${j.id}`}
                            className="block truncate text-sm font-medium hover:text-brand"
                          >
                            {JOB_KIND[j.kind]}
                            {j.campaign_name && (
                              <span className="font-normal text-muted-foreground">
                                {" "}
                                · {j.campaign_name}
                              </span>
                            )}
                          </Link>
                          <div className="text-xs text-muted-foreground">
                            {ago(j.started_at)}
                          </div>
                        </div>
                        <JobStatusBadge status={j.status} />
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </>
  )
}
