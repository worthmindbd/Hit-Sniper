import { HistoryIcon, InboxIcon } from "lucide-react"
import { Link, useSearchParams } from "react-router"

import { JobHistory } from "@/components/campaign/activity-tab"
import { PageHeader } from "@/components/page-header"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import {
  useCheckReplies,
  useJobs,
  useSettings,
  useSystem,
} from "@/hooks/queries"

export function ActivityPage() {
  const { data, isLoading } = useJobs()
  const { data: settings } = useSettings()
  const { data: sys } = useSystem()
  const check = useCheckReplies()
  const [params] = useSearchParams()
  const inbox = settings?.imap.enabled && settings.imap.host

  return (
    <>
      <PageHeader
        title="Activity"
        description="Every run, with its full log. Click a domain in a log to open that lead."
        actions={
          inbox ? (
            <Button
              variant="outline"
              disabled={!!sys?.job || check.isPending}
              onClick={() => check.mutate()}
            >
              {check.isPending ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <InboxIcon data-icon="inline-start" />
              )}
              Check inbox for replies
            </Button>
          ) : (
            <Button variant="outline" asChild>
              <Link to="/settings/tracking">
                <InboxIcon data-icon="inline-start" />
                Connect an inbox to track replies
              </Link>
            </Button>
          )
        }
      />
      {isLoading ? (
        <Skeleton className="h-96 w-full rounded-lg" />
      ) : !data?.length ? (
        <Card>
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <HistoryIcon />
              </EmptyMedia>
              <EmptyTitle>Nothing has run yet</EmptyTitle>
              <EmptyDescription>
                Runs from every campaign show up here.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        </Card>
      ) : (
        <JobHistory
          key={params.get("job") ?? "all"}
          jobs={data}
          initialId={Number(params.get("job")) || null}
        />
      )}
    </>
  )
}
