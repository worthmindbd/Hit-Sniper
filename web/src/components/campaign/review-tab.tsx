import {
  CheckCheckIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClipboardCheckIcon,
  ExternalLinkIcon,
  InfoIcon,
  SaveIcon,
  UndoIcon,
  XIcon,
} from "lucide-react"
import { useEffect, useMemo, useState } from "react"
import { toast } from "sonner"

import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert"
import { StatusGlyph } from "@/components/status-badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Kbd } from "@/components/ui/kbd"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { useLeadMutations, useReview } from "@/hooks/queries"
import type { Campaign, Lead } from "@/lib/api"
import { num, shortUrl } from "@/lib/format"
import { cn } from "@/lib/utils"

type Tab = "overview" | "leads" | "review" | "emails" | "activity" | "settings"

export function ReviewTab({
  campaign,
  onTab,
}: {
  campaign: Campaign
  onTab: (t: Tab) => void
}) {
  const { data, isLoading } = useReview(campaign.id)
  const { update, action, bulk } = useLeadMutations()
  const [currentId, setCurrentId] = useState<number | null>(null)
  const [showApproved, setShowApproved] = useState(false)
  const [editing, setEditing] = useState(false) // the open message has unsaved edits
  const approval = campaign.settings.message.require_approval

  const leads = useMemo(
    () => (data ?? []).filter((l) => showApproved || !l.approved),
    [data, showApproved]
  )
  const current: Lead | undefined =
    leads.find((l) => l.id === currentId) ?? leads[0]
  const index = current ? leads.indexOf(current) : -1
  const pending = (data ?? []).filter((l) => !l.approved).length

  const nextId = () => leads[index + 1]?.id ?? leads[index - 1]?.id ?? null
  const move = (delta: number) =>
    setCurrentId(
      leads[Math.min(leads.length - 1, Math.max(0, index + delta))]?.id ?? null
    )

  async function approve(subject: string, message: string) {
    if (!current) return
    const next = nextId()
    try {
      await update.mutateAsync({
        id: current.id,
        subject,
        message,
        approved: true,
      })
    } catch {
      return // the mutation's onError already showed why
    }
    setCurrentId(showApproved ? (leads[index + 1]?.id ?? current.id) : next)
  }
  async function reject() {
    if (!current) return
    const next = nextId()
    const rejected = current.id
    try {
      await action.mutateAsync({ id: rejected, action: "reject" })
    } catch {
      return // the mutation's onError already showed why
    }
    toast("Rejected", {
      description: current.domain ?? undefined,
      action: {
        label: "Undo",
        // "retry" puts a lead rejected in review back to ready
        onClick: () =>
          action
            .mutateAsync({ id: rejected, action: "retry" })
            .then(() => setCurrentId(rejected))
            .catch(() => {}),
      },
    })
    setCurrentId(next)
  }

  if (isLoading) return <Skeleton className="h-96 w-full rounded-lg" />

  if (!data?.length) {
    return (
      <Card>
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ClipboardCheckIcon />
            </EmptyMedia>
            <EmptyTitle>Nothing to review</EmptyTitle>
            <EmptyDescription>
              Messages appear here after “Find contacts” finds a contact form.
              Leads with only an email are in the Emails tab.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      </Card>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {!approval && (
        <Alert>
          <InfoIcon />
          <AlertTitle>Approval is turned off for this campaign</AlertTitle>
          <AlertDescription>
            Every ready message is sent when you press Send. You can still edit
            messages here.
          </AlertDescription>
          <AlertAction>
            <Button
              size="sm"
              variant="outline"
              onClick={() => onTab("settings")}
            >
              Change
            </Button>
          </AlertAction>
        </Alert>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm text-muted-foreground">
          <span className="font-medium text-foreground">{num(pending)}</span>{" "}
          waiting · {num(data.length - pending)} approved
          <button
            type="button"
            className="ml-3 underline-offset-4 hover:text-foreground hover:underline"
            onClick={() => setShowApproved((s) => !s)}
          >
            {showApproved ? "Hide approved" : "Show approved"}
          </button>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden items-center gap-1.5 text-xs text-muted-foreground md:flex">
            <Kbd>A</Kbd> approve <Kbd>R</Kbd> reject <Kbd>J</Kbd>/<Kbd>K</Kbd>{" "}
            move
          </span>
          <Button
            size="sm"
            variant="outline"
            disabled={pending === 0 || bulk.isPending}
            onClick={() =>
              bulk.mutate(
                { cid: campaign.id, action: "approve", all_ready: true },
                {
                  onSuccess: (r) =>
                    toast.success(`Approved ${r.updated} messages`),
                }
              )
            }
          >
            <CheckCheckIcon data-icon="inline-start" /> Approve all{" "}
            {num(pending)}
          </Button>
        </div>
      </div>

      {leads.length === 0 ? (
        <Card>
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <CheckCheckIcon />
              </EmptyMedia>
              <EmptyTitle>All caught up</EmptyTitle>
              <EmptyDescription>
                Every message is approved. Press Send at the top when you're
                ready.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        </Card>
      ) : (
        <div className="grid min-w-0 gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]">
          <Card className="gap-0 py-0 max-lg:hidden lg:max-h-[calc(100svh-15rem)] lg:overflow-y-auto">
            <ul className="divide-y">
              {leads.map((l) => (
                <li key={l.id}>
                  <button
                    type="button"
                    onClick={() => {
                      if (
                        editing &&
                        l.id !== current?.id &&
                        !window.confirm("Discard your unsaved edits?")
                      )
                        return
                      setCurrentId(l.id)
                    }}
                    className={cn(
                      "flex w-full items-start gap-2.5 px-3.5 py-3 text-left transition-colors hover:bg-[color-mix(in_oklab,var(--foreground)_3%,transparent)]",
                      l.id === current?.id &&
                        "bg-[color-mix(in_oklab,var(--foreground)_5%,transparent)]"
                    )}
                    aria-current={l.id === current?.id ? "true" : undefined}
                  >
                    <StatusGlyph
                      glyph={l.approved ? "done" : "ready"}
                      className={cn(
                        "mt-[3px] size-3.5",
                        l.approved ? "text-success" : "text-info"
                      )}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">
                        {l.company || l.domain}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {l.subject}
                      </span>
                    </span>
                    {l.id === current?.id && (
                      <span
                        aria-hidden
                        title="Current"
                        className="mt-1.5 size-2 shrink-0 rounded-full border-[1.5px] border-brand"
                      />
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </Card>

          {current && (
            <ReviewEditor
              key={`${current.id}:${current.subject}:${current.message}:${current.approved}`}
              lead={current}
              position={`${index + 1} of ${leads.length}`}
              busy={update.isPending || action.isPending}
              onApprove={approve}
              onReject={reject}
              onSave={(subject, message) =>
                update.mutate({ id: current.id, subject, message })
              }
              onUnapprove={() =>
                update.mutate({ id: current.id, approved: false })
              }
              onMove={move}
              canMove={leads.length > 1}
              onDirty={setEditing}
            />
          )}
        </div>
      )}
    </div>
  )
}

function ReviewEditor({
  lead,
  position,
  busy,
  onApprove,
  onReject,
  onSave,
  onUnapprove,
  onMove,
  canMove,
  onDirty,
}: {
  lead: Lead
  position: string
  busy: boolean
  onApprove: (subject: string, message: string) => void
  onReject: () => void
  onSave: (subject: string, message: string) => void
  onUnapprove: () => void
  onMove: (delta: number) => void
  canMove: boolean
  onDirty: (dirty: boolean) => void
}) {
  const [subject, setSubject] = useState(lead.subject)
  const [message, setMessage] = useState(lead.message ?? "")
  const dirty = subject !== lead.subject || message !== (lead.message ?? "")

  useEffect(() => {
    onDirty(dirty)
    return () => onDirty(false)
  }, [dirty, onDirty])

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      // A held-down key repeats: don't approve or reject a run of messages unseen.
      if (busy || e.repeat) return
      const t = e.target as HTMLElement
      if (t.closest("input, textarea, [contenteditable], [role=dialog]")) {
        if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && !lead.approved) {
          e.preventDefault()
          onApprove(subject, message)
        }
        return
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === "a" && !lead.approved) onApprove(subject, message)
      else if (e.key === "r") onReject()
      else if (["j", "k", "ArrowDown", "ArrowUp"].includes(e.key)) {
        if (dirty) {
          toast("You have unsaved changes", {
            description: "Save or approve this message before moving on.",
          })
          return
        }
        onMove(e.key === "j" || e.key === "ArrowDown" ? 1 : -1)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  })

  return (
    <Card className="max-sm:overflow-visible">
      <CardHeader>
        <CardTitle className="flex min-w-0 items-center gap-2">
          <span className="truncate">{lead.company || lead.domain}</span>
          {canMove && (
            <span className="ml-auto flex shrink-0 gap-1 lg:hidden">
              <Button
                variant="outline"
                size="icon-sm"
                aria-label="Previous message"
                disabled={dirty}
                onClick={() => onMove(-1)}
              >
                <ChevronLeftIcon />
              </Button>
              <Button
                variant="outline"
                size="icon-sm"
                aria-label="Next message"
                disabled={dirty}
                onClick={() => onMove(1)}
              >
                <ChevronRightIcon />
              </Button>
            </span>
          )}
        </CardTitle>
        <CardDescription className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <a
            href={lead.url ?? "#"}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 hover:text-foreground"
          >
            {shortUrl(lead.url)} <ExternalLinkIcon className="size-3" />
          </a>
          <a
            href={lead.contact_url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 hover:text-foreground"
          >
            Contact page <ExternalLinkIcon className="size-3" />
          </a>
          <span className="tabular">{position}</span>
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {lead.site_summary && (
          <details className="group text-[13px]">
            <summary className="flex w-fit cursor-pointer list-none items-center gap-1.5 rounded-sm text-muted-foreground select-none hover:text-foreground [&::-webkit-details-marker]:hidden">
              <ChevronRightIcon className="size-3.5 transition-transform duration-150 group-open:rotate-90" />
              What their website says
            </summary>
            <p className="mt-2 ml-[7px] max-h-40 overflow-y-auto border-l pl-3.5 text-xs leading-relaxed whitespace-pre-wrap text-muted-foreground">
              {lead.site_summary.slice(0, 1600)}
            </p>
          </details>
        )}
        <FieldGroup className="gap-3">
          <Field>
            <FieldLabel htmlFor="review-subject">Subject</FieldLabel>
            <Input
              id="review-subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="review-message">Message</FieldLabel>
            <Textarea
              id="review-message"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="min-h-72 text-[13.5px] leading-relaxed max-sm:min-h-56"
            />
          </Field>
        </FieldGroup>
      </CardContent>
      <CardFooter className="flex flex-wrap justify-between gap-2 border-t max-sm:sticky max-sm:bottom-0 max-sm:z-10 max-sm:rounded-b-[10px] max-sm:bg-card/95 max-sm:py-3 max-sm:backdrop-blur-md">
        <span className="text-xs text-muted-foreground">
          {message.trim().split(/\s+/).filter(Boolean).length} words
          {dirty && " · unsaved changes"}
        </span>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={onReject} disabled={busy}>
            <XIcon data-icon="inline-start" /> Reject
          </Button>
          {dirty && (
            <Button variant="outline" onClick={() => onSave(subject, message)}>
              <SaveIcon data-icon="inline-start" /> Save
            </Button>
          )}
          {lead.approved ? (
            <Button variant="outline" onClick={onUnapprove}>
              <UndoIcon data-icon="inline-start" /> Unapprove
            </Button>
          ) : (
            <Button onClick={() => onApprove(subject, message)} disabled={busy}>
              <CheckIcon data-icon="inline-start" /> Approve & next
            </Button>
          )}
        </div>
      </CardFooter>
    </Card>
  )
}
