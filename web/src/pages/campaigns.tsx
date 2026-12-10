import { FolderKanbanIcon } from "lucide-react"
import { Link, useNavigate } from "react-router"

import { NewCampaignDialog } from "@/components/new-campaign-dialog"
import { PageHeader } from "@/components/page-header"
import { Panel } from "@/components/panel"
import { StackedBar } from "@/components/progress-bar"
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
import { useCampaigns, useSystem } from "@/hooks/queries"
import type { Stats } from "@/lib/api"
import { ago, num, pct } from "@/lib/format"
import { JOB_KIND, LEAD_STATUS, STATUS_ORDER } from "@/lib/status"

export function statusSegments(stats: Stats) {
  return STATUS_ORDER.map((k) => ({
    key: k,
    value: stats.by_status[k],
    tone: LEAD_STATUS[k].tone,
    label: LEAD_STATUS[k].label,
  }))
}

export function CampaignsPage() {
  const { data, isLoading } = useCampaigns()
  const { data: sys } = useSystem()
  const navigate = useNavigate()

  return (
    <>
      <PageHeader
        title="Campaigns"
        meta={
          data ? (
            <>
              <span>
                <span className="tabular text-foreground">{data.length}</span>{" "}
                campaign{data.length === 1 ? "" : "s"}
              </span>
              <span aria-hidden>·</span>
              <span>Each has its own lead list, message and results</span>
            </>
          ) : undefined
        }
        actions={<NewCampaignDialog />}
      />
      {isLoading ? (
        <Skeleton className="h-64 rounded-lg" />
      ) : !data?.length ? (
        <Empty className="rounded-[10px] surface">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <FolderKanbanIcon />
            </EmptyMedia>
            <EmptyTitle>No campaigns yet</EmptyTitle>
            <EmptyDescription>
              Create one, upload a CSV of websites, and you're ready to go.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <NewCampaignDialog />
          </EmptyContent>
        </Empty>
      ) : (
        <Panel flush>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">Campaign</TableHead>
                <TableHead className="w-[24%] max-lg:hidden">
                  Lead status
                </TableHead>
                <TableHead className="text-right">Leads</TableHead>
                <TableHead className="text-right max-md:hidden">
                  Visited
                </TableHead>
                <TableHead className="text-right max-md:hidden">
                  Ready
                </TableHead>
                <TableHead className="text-right max-sm:hidden">Sent</TableHead>
                <TableHead className="text-right max-sm:hidden">
                  Replies
                </TableHead>
                <TableHead className="text-right max-sm:hidden">
                  Emails
                </TableHead>
                <TableHead className="pr-4 text-right max-md:hidden">
                  Created
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.map((c) => {
                const running = sys?.job?.campaign_id === c.id
                return (
                  <TableRow
                    key={c.id}
                    className="h-12 cursor-pointer max-lg:h-auto"
                    onClick={() => navigate(`/campaigns/${c.id}`)}
                  >
                    <TableCell className="max-w-72 pl-4">
                      <div className="flex min-w-0 items-center gap-2">
                        <Link
                          to={`/campaigns/${c.id}`}
                          onClick={(e) => e.stopPropagation()}
                          className="truncate font-medium"
                        >
                          {c.name}
                        </Link>
                        {running && sys?.job && (
                          <span className="flex shrink-0 items-center gap-1.5 text-[11px] text-brand">
                            <span className="size-1.5 signal-pulse rounded-full bg-brand" />
                            {JOB_KIND[sys.job.kind]}
                          </span>
                        )}
                      </div>
                      <div className="mt-2 lg:hidden">
                        <StackedBar segments={statusSegments(c.stats)} />
                      </div>
                    </TableCell>
                    <TableCell className="max-lg:hidden">
                      <StackedBar segments={statusSegments(c.stats)} />
                    </TableCell>
                    <TableCell className="tabular text-right">
                      {num(c.stats.total)}
                    </TableCell>
                    <TableCell className="tabular text-right text-muted-foreground max-md:hidden">
                      {pct(c.stats.processed, c.stats.total)}
                    </TableCell>
                    <TableCell className="tabular text-right max-md:hidden">
                      {num(c.stats.by_status.ready)}
                    </TableCell>
                    <TableCell className="tabular text-right max-sm:hidden">
                      {num(c.stats.sent)}
                    </TableCell>
                    <TableCell className="tabular text-right max-sm:hidden">
                      {num(c.stats.replied)}
                    </TableCell>
                    <TableCell className="tabular text-right max-sm:hidden">
                      {num(c.stats.emails)}
                    </TableCell>
                    <TableCell className="pr-4 text-right text-xs text-muted-foreground max-md:hidden">
                      {ago(c.created_at)}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </Panel>
      )}
    </>
  )
}
