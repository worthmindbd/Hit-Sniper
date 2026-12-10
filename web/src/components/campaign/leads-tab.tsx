import {
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  FlaskConicalIcon,
  MailIcon,
  RadarIcon,
  RotateCcwIcon,
  SearchIcon,
  SendIcon,
  ShieldBanIcon,
  TextCursorInputIcon,
  XIcon,
} from "lucide-react"
import { useEffect, useState } from "react"

import { SendConfirm } from "@/components/send-confirm"
import { StatusBadge, StatusLabel } from "@/components/status-badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import {
  useLeadMutations,
  useLeads,
  useSystem,
  type StartJob,
} from "@/hooks/queries"
import type { Campaign, Lead } from "@/lib/api"
import { ago, num, shortUrl } from "@/lib/format"
import { REASONS } from "@/lib/status"
import { cn } from "@/lib/utils"

const FILTERS: {
  value: string
  label: string
  statuses: string
  count: (c: Campaign) => number
}[] = [
  { value: "all", label: "All", statuses: "", count: (c) => c.stats.total },
  {
    value: "pending",
    label: "Pending",
    statuses: "pending",
    count: (c) => c.stats.by_status.pending,
  },
  {
    value: "ready",
    label: "Ready",
    statuses: "ready",
    count: (c) => c.stats.by_status.ready,
  },
  {
    value: "email_only",
    label: "Email only",
    statuses: "email_only",
    count: (c) => c.stats.by_status.email_only,
  },
  {
    value: "sent",
    label: "Sent",
    statuses: "sent,sent_unconfirmed",
    count: (c) => c.stats.sent,
  },
  {
    value: "replied",
    label: "Replied",
    statuses: "",
    count: (c) => c.stats.replied,
  },
  {
    value: "failed",
    label: "Failed",
    statuses: "failed,error",
    count: (c) => c.stats.by_status.failed + c.stats.by_status.error,
  },
  {
    value: "skipped",
    label: "Skipped",
    statuses: "skipped",
    count: (c) => c.stats.by_status.skipped,
  },
]
const PAGE = 50

function Contact({ lead }: { lead: Lead }) {
  return (
    <div className="flex items-center gap-2 text-muted-foreground">
      <Tooltip>
        <TooltipTrigger asChild>
          <span
            className={cn(
              "inline-flex",
              lead.has_form ? "text-foreground" : "opacity-30"
            )}
          >
            <TextCursorInputIcon className="size-4" />
          </span>
        </TooltipTrigger>
        <TooltipContent>
          {lead.has_form
            ? `Form on ${shortUrl(lead.contact_url)}`
            : "No contact form"}
        </TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <span
            className={cn(
              "tabular inline-flex items-center gap-1 text-xs",
              lead.emails.length ? "text-foreground" : "opacity-30"
            )}
          >
            <MailIcon className="size-4" />
            {lead.emails.length > 0 && lead.emails.length}
          </span>
        </TooltipTrigger>
        <TooltipContent>
          {lead.emails.length
            ? lead.emails.map((e) => e.email).join(", ")
            : "No emails found"}
        </TooltipContent>
      </Tooltip>
    </div>
  )
}

export function LeadsTab({
  campaign,
  onLead,
  onRun,
}: {
  campaign: Campaign
  onLead: (id: number) => void
  onRun: (b: StartJob) => void
}) {
  const [filter, setFilter] = useState("all")
  const [query, setQuery] = useState("")
  const [q, setQ] = useState("")
  const [page, setPage] = useState(1)
  const [selection, setSelection] = useState<{
    scope: string
    ids: Set<number>
  }>({ scope: "", ids: new Set() })
  const [sendOpen, setSendOpen] = useState(false)
  const { data: sys } = useSystem()
  const { bulk } = useLeadMutations()

  useEffect(() => {
    const t = setTimeout(() => {
      setQ(query)
      setPage(1)
    }, 250)
    return () => clearTimeout(t)
  }, [query])
  const scope = `${filter}|${q}|${page}`
  const selected = selection.scope === scope ? selection.ids : new Set<number>()
  const setSelected = (next: Set<number> | ((s: Set<number>) => Set<number>)) =>
    setSelection((cur) => {
      const base = cur.scope === scope ? cur.ids : new Set<number>()
      return { scope, ids: typeof next === "function" ? next(base) : next }
    })

  const f = FILTERS.find((x) => x.value === filter)!
  const { data, isLoading, isFetching } = useLeads(campaign.id, {
    status: f.statuses,
    q,
    page,
    page_size: PAGE,
    replied: filter === "replied" ? true : undefined,
  })
  const items = data?.items ?? []
  const total = data?.total ?? 0
  const pages = Math.max(1, Math.ceil(total / PAGE))
  const allChecked = items.length > 0 && items.every((l) => selected.has(l.id))
  const ids = [...selected]
  const chosen = items.filter((l) => selected.has(l.id))
  const busy = !!sys?.job
  // What a send of the selection submits: ready or failed leads, approved ones when approval is on.
  const requireApproval = campaign.settings.message.require_approval
  const sendableChosen = chosen.filter(
    (l) => l.status === "ready" || l.status === "failed"
  )
  const unapproved = requireApproval
    ? sendableChosen.filter((l) => !l.approved).length
    : 0

  const doBulk = (action: string) =>
    bulk.mutate(
      { cid: campaign.id, action, ids },
      { onSuccess: () => setSelected(new Set()) }
    )

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="-mx-4 overflow-x-auto px-4 lg:mx-0 lg:px-0">
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            value={filter}
            onValueChange={(v) => {
              if (v) {
                setFilter(v)
                setPage(1)
              }
            }}
          >
            {FILTERS.map((x) => (
              <ToggleGroupItem
                key={x.value}
                value={x.value}
                className="gap-1.5 px-2.5"
              >
                {x.label}
                <span className="tabular text-[11px] text-faint">
                  {num(x.count(campaign))}
                </span>
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
        <InputGroup className="lg:w-72">
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
          <InputGroupInput
            placeholder="Search domain, company, email…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </InputGroup>
      </div>

      {selected.size > 0 && (
        <div className="sticky bottom-4 z-20 flex rise-in flex-wrap items-center gap-2 self-center rounded-xl border border-border-strong bg-popover py-1.5 pr-1.5 pl-3.5 shadow-float max-sm:self-stretch">
          <span className="tabular text-[13px] font-medium">
            {selected.size} selected
          </span>
          <span aria-hidden className="mx-1 h-4 w-px bg-border" />
          <div className="flex flex-wrap gap-1.5">
            {chosen.some(
              (l) => l.status === "pending" || l.status === "error"
            ) && (
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => onRun({ kind: "prepare", lead_ids: ids })}
              >
                <RadarIcon data-icon="inline-start" /> Find contacts
              </Button>
            )}
            {chosen.some((l) => l.status === "ready") && (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => doBulk("approve")}
                >
                  <CheckIcon data-icon="inline-start" /> Approve
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => onRun({ kind: "dry_run", lead_ids: ids })}
                >
                  <FlaskConicalIcon data-icon="inline-start" /> Dry run
                </Button>
              </>
            )}
            {sendableChosen.length > 0 && (
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => setSendOpen(true)}
              >
                <SendIcon data-icon="inline-start" /> Send now
              </Button>
            )}
            <Button size="sm" variant="outline" onClick={() => doBulk("retry")}>
              <RotateCcwIcon data-icon="inline-start" /> Retry
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => doBulk("reject")}
            >
              <XIcon data-icon="inline-start" /> Reject
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => doBulk("suppress")}
            >
              <ShieldBanIcon data-icon="inline-start" /> Suppress
            </Button>
          </div>
        </div>
      )}

      <Card className="gap-0 py-0">
        {isLoading ? (
          <div className="flex flex-col gap-2 p-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-9 w-full" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <Empty className="py-16">
            <EmptyHeader>
              <EmptyTitle>No leads here</EmptyTitle>
              <EmptyDescription>
                {q
                  ? "Nothing matches your search."
                  : "No leads have this status yet."}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <Table className={cn(isFetching && "opacity-70 transition-opacity")}>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10 pl-4">
                  <Checkbox
                    checked={allChecked}
                    onCheckedChange={(v) =>
                      setSelected(
                        v ? new Set(items.map((l) => l.id)) : new Set()
                      )
                    }
                    aria-label="Select all"
                  />
                </TableHead>
                <TableHead>Lead</TableHead>
                <TableHead className="hidden sm:table-cell">Status</TableHead>
                <TableHead className="hidden md:table-cell">Contact</TableHead>
                <TableHead className="hidden lg:table-cell">Details</TableHead>
                <TableHead className="hidden pr-4 text-right sm:table-cell">
                  Updated
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((l) => (
                <TableRow
                  key={l.id}
                  data-state={selected.has(l.id) ? "selected" : undefined}
                  className="cursor-pointer"
                  onClick={() => onLead(l.id)}
                >
                  <TableCell
                    className="pl-4"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Checkbox
                      checked={selected.has(l.id)}
                      onCheckedChange={(v) =>
                        setSelected((s) => {
                          const n = new Set(s)
                          if (v) n.add(l.id)
                          else n.delete(l.id)
                          return n
                        })
                      }
                      aria-label={`Select ${l.domain || l.company || l.url || `lead ${l.id}`}`}
                    />
                  </TableCell>
                  <TableCell className="max-w-64 max-sm:max-w-[calc(100vw-6.5rem)]">
                    <div className="truncate leading-[18px] font-medium">
                      {l.company || l.domain || l.url || "—"}
                    </div>
                    <div className="truncate font-mono text-[11.5px] leading-4 tracking-[-0.01em] text-muted-foreground">
                      {l.domain ?? l.url}
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground sm:hidden">
                      <StatusLabel status={l.status} />
                      <span aria-hidden>·</span>
                      <span>{ago(l.updated_at)}</span>
                    </div>
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <div className="flex items-center gap-1.5">
                      <StatusBadge status={l.status} />
                      {l.status === "ready" && l.approved && (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <CheckIcon className="size-4 text-success" />
                          </TooltipTrigger>
                          <TooltipContent>Approved</TooltipContent>
                        </Tooltip>
                      )}
                      {l.replied_at && (
                        <MailIcon className="size-4 text-success" />
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    <Contact lead={l} />
                  </TableCell>
                  <TableCell className="hidden max-w-72 truncate text-sm text-muted-foreground lg:table-cell">
                    {l.status === "ready" || l.status === "email_only"
                      ? l.subject
                      : [REASONS[l.reason], l.detail]
                          .filter(Boolean)
                          .join(" — ")}
                  </TableCell>
                  <TableCell className="hidden pr-4 text-right text-xs text-muted-foreground sm:table-cell">
                    {ago(l.updated_at)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      {total > PAGE && (
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span className="tabular">
            {num((page - 1) * PAGE + 1)}–{num(Math.min(page * PAGE, total))} of{" "}
            {num(total)}
          </span>
          <div className="flex gap-1">
            <Button
              variant="outline"
              size="icon-sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              aria-label="Previous page"
            >
              <ChevronLeftIcon />
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              disabled={page >= pages}
              onClick={() => setPage((p) => p + 1)}
              aria-label="Next page"
            >
              <ChevronRightIcon />
            </Button>
          </div>
        </div>
      )}
      <SendConfirm
        open={sendOpen}
        onOpenChange={setSendOpen}
        count={sendableChosen.length - unapproved}
        unapproved={unapproved}
        onConfirm={() => onRun({ kind: "send", lead_ids: ids })}
      />
    </div>
  )
}
