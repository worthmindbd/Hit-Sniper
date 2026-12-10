import {
  ArrowLeftIcon,
  ChevronDownIcon,
  DownloadIcon,
  FlaskConicalIcon,
  MoreHorizontalIcon,
  PencilIcon,
  RadarIcon,
  RotateCcwIcon,
  SendIcon,
  SquareIcon,
  Trash2Icon,
  UploadIcon,
} from "lucide-react"
import { useEffect, useState } from "react"
import { Link, useNavigate, useParams, useSearchParams } from "react-router"

import { ActivityTab } from "@/components/campaign/activity-tab"
import { EmailsTab } from "@/components/campaign/emails-tab"
import { LeadsTab } from "@/components/campaign/leads-tab"
import { OverviewTab } from "@/components/campaign/overview-tab"
import { ReviewTab } from "@/components/campaign/review-tab"
import { SettingsTab } from "@/components/campaign/settings-tab"
import { ImportDialog } from "@/components/import-dialog"
import { LeadSheet } from "@/components/lead-sheet"
import { PageHeader } from "@/components/page-header"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  useCampaign,
  useDeleteCampaign,
  useSettings,
  useStartJob,
  useStopJob,
  useSystem,
  useUpdateCampaign,
  type StartJob,
} from "@/hooks/queries"
import { ago, num } from "@/lib/format"
import { JOB_KIND } from "@/lib/status"
import { NotFoundPage } from "@/pages/not-found"

const TABS = [
  "overview",
  "leads",
  "review",
  "emails",
  "activity",
  "settings",
] as const
type Tab = (typeof TABS)[number]

function SendConfirm({
  open,
  onOpenChange,
  count,
  onConfirm,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  count: number
  onConfirm: () => void
}) {
  const { data: settings } = useSettings()
  const { data: sys } = useSystem()
  const left = sys ? Math.max(0, sys.daily_cap - sys.sent_today) : 0
  const willSend = Math.min(
    count,
    left,
    settings?.limits.max_submissions_per_run ?? count
  )
  const captcha = settings?.captcha.mode
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            Submit {num(willSend)} contact form{willSend === 1 ? "" : "s"}?
          </AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="flex flex-col gap-2">
              <p>
                Hit-Sniper will open each contact page, fill in your details and
                message, and press send. This can't be undone.
              </p>
              <ul className="list-disc pl-5 text-sm">
                {willSend < count && (
                  <li>
                    {num(count)} approved — limited to {num(willSend)} by your
                    daily cap ({sys?.sent_today}/{sys?.daily_cap} used) or
                    per-run limit.
                  </li>
                )}
                <li>
                  Waits {settings?.browser.delay_min_seconds}–
                  {settings?.browser.delay_max_seconds}s between submissions.
                </li>
                <li>
                  Captcha:{" "}
                  {captcha === "2captcha"
                    ? "solved by 2captcha"
                    : captcha === "manual"
                      ? "you'll solve visible ones in the browser window"
                      : "invisible ones run on their own; sites with a visible captcha will fail"}
                  .
                </li>
              </ul>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction disabled={willSend === 0} onClick={onConfirm}>
            <SendIcon data-icon="inline-start" />
            Start sending
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

function RenameDialog({
  open,
  onOpenChange,
  name,
  onSave,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  name: string
  onSave: (n: string) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <RenameForm
          name={name}
          onSave={onSave}
          onDone={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  )
}

function RenameForm({
  name,
  onSave,
  onDone,
}: {
  name: string
  onSave: (n: string) => void
  onDone: () => void
}) {
  const [value, setValue] = useState(name)
  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault()
        onSave(value)
        onDone()
      }}
    >
      <DialogHeader>
        <DialogTitle>Rename campaign</DialogTitle>
      </DialogHeader>
      <Input
        autoFocus
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
      <DialogFooter>
        <Button type="submit" disabled={!value.trim()}>
          Save
        </Button>
      </DialogFooter>
    </form>
  )
}

/** Remounts the page per campaign so local UI state never leaks between campaigns. */
export function CampaignRoute() {
  const { id } = useParams()
  return <CampaignPage key={id} />
}

function CampaignPage() {
  const { id: idParam, tab: tabParam } = useParams()
  const id = Number(idParam)
  const [search, setSearch] = useSearchParams()
  const navigate = useNavigate()
  const tab: Tab = TABS.includes(tabParam as Tab)
    ? (tabParam as Tab)
    : "overview"

  const { data: campaign, isLoading, error } = useCampaign(id)
  const { data: sys } = useSystem()
  const start = useStartJob(id)
  const stop = useStopJob()
  const update = useUpdateCampaign(id)
  const del = useDeleteCampaign()

  const [importOpen, setImportOpen] = useState(
    () => search.get("import") === "1"
  )
  const [sendOpen, setSendOpen] = useState(false)
  const [renameOpen, setRenameOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [leadId, setLeadId] = useState<number | null>(null)

  useEffect(() => {
    if (search.get("import")) {
      search.delete("import")
      setSearch(search, { replace: true })
    }
  }, [search, setSearch])

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-9 w-full max-w-lg" />
        <Skeleton className="h-64 w-full" />
      </div>
    )
  }
  if (error || !campaign) return <NotFoundPage />

  const s = campaign.stats
  const job = sys?.job ?? null
  const runningHere = job?.campaign_id === id
  const busyElsewhere = !!job && !runningHere
  const requireApproval = campaign.settings.message.require_approval
  const sendable = requireApproval ? s.approved_ready : s.by_status.ready
  const toReview = requireApproval
    ? s.by_status.ready - s.approved_ready
    : s.by_status.ready
  const run = (body: StartJob) => {
    start.mutate(body)
    if (tab !== "overview" && tab !== "activity") navigate(`/campaigns/${id}`)
  }
  const go = (t: Tab) =>
    navigate(t === "overview" ? `/campaigns/${id}` : `/campaigns/${id}/${t}`)

  return (
    <>
      <PageHeader
        title={
          <span className="flex min-w-0 items-center gap-2">
            <Button
              variant="ghost"
              size="icon-sm"
              asChild
              className="-ml-1.5 shrink-0 text-muted-foreground"
            >
              <Link to="/campaigns" aria-label="All campaigns">
                <ArrowLeftIcon />
              </Link>
            </Button>
            <span className="truncate">{campaign.name}</span>
          </span>
        }
        meta={
          <>
            <span>
              <span className="tabular text-foreground">{num(s.total)}</span>{" "}
              leads
            </span>
            <span aria-hidden>·</span>
            <span>
              {campaign.settings.message.mode === "ai"
                ? "AI-written messages"
                : "Template messages"}
            </span>
            <span aria-hidden>·</span>
            <span>
              {requireApproval
                ? "Approval before sending"
                : "Sends without review"}
            </span>
            <span aria-hidden>·</span>
            <span>Updated {ago(campaign.updated_at)}</span>
            {runningHere && job && (
              <span className="flex items-center gap-1.5 font-medium text-success">
                <span className="caret" />
                {JOB_KIND[job.kind]} running
              </span>
            )}
          </>
        }
        actions={
          <>
            <Button variant="outline" onClick={() => setImportOpen(true)}>
              <UploadIcon data-icon="inline-start" />
              Import
            </Button>
            {runningHere && job ? (
              <Button
                variant="outline"
                disabled={stop.isPending}
                onClick={() => stop.mutate(job.id)}
              >
                <SquareIcon data-icon="inline-start" />
                Stop {JOB_KIND[job.kind].toLowerCase()}
              </Button>
            ) : (
              <>
                <div className="flex">
                  <Button
                    variant="outline"
                    className="rounded-r-none"
                    disabled={
                      busyElsewhere ||
                      start.isPending ||
                      s.by_status.pending === 0
                    }
                    onClick={() => run({ kind: "prepare" })}
                  >
                    <RadarIcon data-icon="inline-start" />
                    Find contacts
                    {s.by_status.pending > 0 && (
                      <span className="tabular ml-0.5 text-[11px] text-muted-foreground">
                        {num(s.by_status.pending)}
                      </span>
                    )}
                  </Button>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="outline"
                        size="icon"
                        className="rounded-l-none border-l-0"
                        disabled={busyElsewhere}
                        aria-label="More run options"
                      >
                        <ChevronDownIcon />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-60">
                      <DropdownMenuGroup>
                        <DropdownMenuLabel>Find contacts</DropdownMenuLabel>
                        <DropdownMenuItem
                          disabled={!s.by_status.pending}
                          onClick={() => run({ kind: "prepare", limit: 10 })}
                        >
                          <RadarIcon /> Test on the first 10 leads
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          disabled={!s.by_status.pending}
                          onClick={() => run({ kind: "prepare", limit: 50 })}
                        >
                          <RadarIcon /> Next 50 leads
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          disabled={!s.by_status.error}
                          onClick={() => run({ kind: "prepare", retry: true })}
                        >
                          <RotateCcwIcon /> Retry {s.by_status.error || ""}{" "}
                          errored
                        </DropdownMenuItem>
                      </DropdownMenuGroup>
                      <DropdownMenuSeparator />
                      <DropdownMenuGroup>
                        <DropdownMenuLabel>Sending</DropdownMenuLabel>
                        <DropdownMenuItem
                          disabled={!sendable}
                          onClick={() => run({ kind: "dry_run", limit: 10 })}
                        >
                          <FlaskConicalIcon /> Dry run — fill, don't submit
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          disabled={!s.by_status.failed}
                          onClick={() =>
                            run({ kind: "send", retry_failed: true })
                          }
                        >
                          <RotateCcwIcon /> Retry {s.by_status.failed || ""}{" "}
                          failed
                        </DropdownMenuItem>
                      </DropdownMenuGroup>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                <Button
                  disabled={busyElsewhere || start.isPending || sendable === 0}
                  onClick={() => setSendOpen(true)}
                >
                  {start.isPending ? (
                    <Spinner data-icon="inline-start" />
                  ) : (
                    <SendIcon data-icon="inline-start" />
                  )}
                  Send {sendable > 0 && num(sendable)}
                </Button>
              </>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="Campaign menu">
                  <MoreHorizontalIcon />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuGroup>
                  <DropdownMenuLabel>Export CSV</DropdownMenuLabel>
                  {(["results", "emails", "skipped"] as const).map((k) => (
                    <DropdownMenuItem key={k} asChild>
                      <a href={`/api/campaigns/${id}/export/${k}.csv`} download>
                        <DownloadIcon />{" "}
                        {k === "results"
                          ? "All results"
                          : k === "emails"
                            ? "Collected emails"
                            : "Skipped leads"}
                      </a>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuItem onClick={() => setRenameOpen(true)}>
                    <PencilIcon /> Rename
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    variant="destructive"
                    onClick={() => setDeleteOpen(true)}
                  >
                    <Trash2Icon /> Delete campaign
                  </DropdownMenuItem>
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        }
      />

      <Tabs value={tab} onValueChange={(v) => go(v as Tab)} className="min-w-0">
        <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
          <TabsList
            variant="line"
            className="h-auto w-max gap-1 rounded-xl bg-card p-1 shadow-edge [&>button]:h-9 [&>button]:flex-none [&>button]:rounded-lg [&>button]:px-3.5 [&>button]:text-[13.5px] [&>button]:after:hidden [&>button]:hover:bg-muted [&>button]:data-active:bg-primary! [&>button]:data-active:font-semibold [&>button]:data-active:text-primary-foreground! [&>button]:data-active:shadow-[0_6px_16px_-8px_var(--primary)] [&>button]:data-active:[&_.tab-count]:text-primary-foreground/80"
          >
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="leads">
              Leads
              <span className="tab-count tabular text-xs text-muted-foreground">
                {num(s.total)}
              </span>
            </TabsTrigger>
            <TabsTrigger value="review">
              Review
              {toReview > 0 && (
                <span className="tabular rounded-full bg-warning px-1.5 text-[11px] leading-[18px] font-semibold text-white">
                  {num(toReview)}
                </span>
              )}
            </TabsTrigger>
            <TabsTrigger value="emails">
              Emails
              <span className="tab-count tabular text-xs text-muted-foreground">
                {num(s.emails)}
              </span>
            </TabsTrigger>
            <TabsTrigger value="activity">Activity</TabsTrigger>
            <TabsTrigger value="settings">Message & settings</TabsTrigger>
          </TabsList>
        </div>
      </Tabs>

      {tab === "overview" && (
        <OverviewTab
          campaign={campaign}
          onImport={() => setImportOpen(true)}
          onLead={setLeadId}
          onTab={go}
          onRun={run}
        />
      )}
      {tab === "leads" && (
        <LeadsTab campaign={campaign} onLead={setLeadId} onRun={run} />
      )}
      {tab === "review" && <ReviewTab campaign={campaign} onTab={go} />}
      {tab === "emails" && <EmailsTab campaign={campaign} onLead={setLeadId} />}
      {tab === "activity" && <ActivityTab campaignId={id} onLead={setLeadId} />}
      {tab === "settings" && (
        <SettingsTab key={campaign.id} campaign={campaign} />
      )}

      <ImportDialog
        campaignId={id}
        open={importOpen}
        onOpenChange={setImportOpen}
      />
      <LeadSheet leadId={leadId} onOpenChange={(o) => !o && setLeadId(null)} />
      <SendConfirm
        open={sendOpen}
        onOpenChange={setSendOpen}
        count={sendable}
        onConfirm={() => run({ kind: "send" })}
      />
      <RenameDialog
        open={renameOpen}
        onOpenChange={setRenameOpen}
        name={campaign.name}
        onSave={(name) => update.mutate({ name })}
      />
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{campaign.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes its {num(s.total)} leads, messages and
              screenshots. Export the CSVs first if you need them. Its send
              record is kept, so the daily cap and domain cooldown still apply.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() =>
                del.mutate(id, { onSuccess: () => navigate("/campaigns") })
              }
            >
              Delete campaign
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
