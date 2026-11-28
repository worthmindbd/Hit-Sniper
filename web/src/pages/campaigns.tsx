import { FolderKanbanIcon } from "lucide-react"
import { Link } from "react-router"

import { NewCampaignDialog } from "@/components/new-campaign-dialog"
import { PageHeader } from "@/components/page-header"
import { StackedBar } from "@/components/progress-bar"
import { ToneBadge } from "@/components/status-badge"
import {
  Card,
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
import { Skeleton } from "@/components/ui/skeleton"
import { useCampaigns, useSystem } from "@/hooks/queries"
import type { Stats } from "@/lib/api"
import { ago, num } from "@/lib/format"
import { LEAD_STATUS, STATUS_ORDER } from "@/lib/status"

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

  return (
    <>
      <PageHeader
        title="Campaigns"
        description="Each campaign has its own lead list, message and results."
        actions={<NewCampaignDialog />}
      />
      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-44 rounded-xl" />
          ))}
        </div>
      ) : !data?.length ? (
        <Card>
          <Empty>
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
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data.map((c) => {
            const running = sys?.job?.campaign_id === c.id
            return (
              <Link
                key={c.id}
                to={`/campaigns/${c.id}`}
                className="group rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Card className="h-full transition-shadow group-hover:shadow-md group-hover:ring-foreground/15">
                  <CardHeader>
                    <CardTitle className="truncate group-hover:text-brand">
                      {c.name}
                    </CardTitle>
                    <CardDescription className="flex items-center gap-2">
                      Created {ago(c.created_at)}
                      {running && (
                        <ToneBadge
                          tone="brand"
                          className="[&>span:first-child]:animate-pulse"
                        >
                          Running
                        </ToneBadge>
                      )}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-4">
                    <StackedBar segments={statusSegments(c.stats)} />
                    <dl className="grid grid-cols-4 gap-2">
                      {[
                        ["Leads", c.stats.total],
                        ["Sent", c.stats.sent],
                        ["Replies", c.stats.replied],
                        ["Emails", c.stats.emails],
                      ].map(([label, value]) => (
                        <div key={label} className="flex flex-col gap-0.5">
                          <dt className="text-xs text-muted-foreground">
                            {label}
                          </dt>
                          <dd className="tabular text-lg font-semibold tracking-tight">
                            {num(value as number)}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </CardContent>
                </Card>
              </Link>
            )
          })}
        </div>
      )}
    </>
  )
}
