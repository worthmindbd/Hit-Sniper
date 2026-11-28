import {
  BanIcon,
  CheckIcon,
  CopyIcon,
  ExternalLinkIcon,
  MailIcon,
  MessageSquareReplyIcon,
  MoreHorizontalIcon,
  RotateCcwIcon,
  SaveIcon,
  ShieldBanIcon,
  UndoIcon,
  XIcon,
} from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"

import { LogLine } from "@/components/job-console"
import { StatusBadge, ToneBadge } from "@/components/status-badge"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Separator } from "@/components/ui/separator"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { useLead, useLeadMutations } from "@/hooks/queries"
import type { EmailEntry, Lead } from "@/lib/api"
import { dateTime, shortUrl } from "@/lib/format"

export function EmailPill({ e }: { e: EmailEntry }) {
  return (
    <div className="flex items-center gap-2 rounded-lg border px-2.5 py-1.5">
      <MailIcon className="size-3.5 shrink-0 text-muted-foreground" />
      <span className="min-w-0 flex-1 truncate font-mono text-[13px]">
        {e.email}
      </span>
      {e.valid === false && (
        <ToneBadge tone="danger" dot={false}>
          No mail server
        </ToneBadge>
      )}
      {e.valid === true && (
        <ToneBadge tone="success" dot={false}>
          Deliverable
        </ToneBadge>
      )}
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label="Copy email"
        onClick={() => {
          navigator.clipboard.writeText(e.email)
          toast.success("Copied")
        }}
      >
        <CopyIcon />
      </Button>
    </div>
  )
}

function Info({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="min-w-0 truncate text-sm">
        {children || <span className="text-muted-foreground">—</span>}
      </dd>
    </div>
  )
}

function MessageEditor({ lead }: { lead: Lead }) {
  const { update } = useLeadMutations()
  const [subject, setSubject] = useState(lead.subject)
  const [message, setMessage] = useState(lead.message ?? "")
  const dirty = subject !== lead.subject || message !== (lead.message ?? "")
  const editable = ["ready", "failed", "email_only", "error"].includes(
    lead.status
  )

  return (
    <FieldGroup className="gap-3">
      <Field>
        <FieldLabel htmlFor="lead-subject">Subject</FieldLabel>
        <Input
          id="lead-subject"
          value={subject}
          disabled={!editable}
          onChange={(e) => setSubject(e.target.value)}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor="lead-message">Message</FieldLabel>
        <Textarea
          id="lead-message"
          value={message}
          disabled={!editable}
          onChange={(e) => setMessage(e.target.value)}
          className="min-h-56 text-[13.5px] leading-relaxed"
        />
      </Field>
      {editable && (
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground">
            {message.trim().split(/\s+/).filter(Boolean).length} words
          </span>
          <Button
            size="sm"
            variant={dirty ? "default" : "outline"}
            disabled={!dirty || update.isPending}
            onClick={() =>
              update.mutate(
                { id: lead.id, subject, message },
                { onSuccess: () => toast.success("Message saved") }
              )
            }
          >
            {update.isPending ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <SaveIcon data-icon="inline-start" />
            )}
            Save changes
          </Button>
        </div>
      )}
    </FieldGroup>
  )
}

export function LeadSheet({
  leadId,
  onOpenChange,
}: {
  leadId: number | null
  onOpenChange: (open: boolean) => void
}) {
  const { data: lead, isLoading } = useLead(leadId)
  const { action } = useLeadMutations()
  const act = (a: string, msg: string) =>
    lead &&
    action.mutate(
      { id: lead.id, action: a },
      { onSuccess: () => toast.success(msg) }
    )

  return (
    <Sheet open={leadId !== null} onOpenChange={onOpenChange}>
      <SheetContent className="gap-0 overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-xl">
        {isLoading || !lead ? (
          <div className="flex flex-col gap-4 p-6">
            <SheetTitle className="sr-only">Loading lead</SheetTitle>
            <Skeleton className="h-7 w-48" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-64 w-full" />
          </div>
        ) : (
          <>
            <SheetHeader className="gap-2 border-b pr-12">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={lead.status} />
                {lead.approved && lead.status === "ready" && (
                  <ToneBadge tone="success">Approved</ToneBadge>
                )}
                {lead.replied_at && (
                  <ToneBadge tone="success">Replied</ToneBadge>
                )}
                {lead.opted_out && (
                  <ToneBadge tone="danger">Opted out</ToneBadge>
                )}
              </div>
              <SheetTitle className="truncate text-lg">
                {lead.company || lead.domain || lead.url}
              </SheetTitle>
              <SheetDescription className="flex items-center gap-1.5">
                {lead.url ? (
                  <a
                    href={lead.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 hover:text-foreground hover:underline"
                  >
                    {shortUrl(lead.url)} <ExternalLinkIcon className="size-3" />
                  </a>
                ) : (
                  "No website"
                )}
                <span>· Row {lead.row_num}</span>
              </SheetDescription>
              <div className="flex flex-wrap gap-2 pt-1">
                {lead.status === "ready" &&
                  (lead.approved ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => act("unapprove", "Approval removed")}
                    >
                      <UndoIcon data-icon="inline-start" /> Unapprove
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      onClick={() => act("approve", "Approved for sending")}
                    >
                      <CheckIcon data-icon="inline-start" /> Approve
                    </Button>
                  ))}
                {["failed", "error", "skipped"].includes(lead.status) && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => act("retry", "Queued for retry")}
                  >
                    <RotateCcwIcon data-icon="inline-start" /> Retry
                  </Button>
                )}
                {["ready", "failed", "email_only", "pending"].includes(
                  lead.status
                ) && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => act("reject", "Lead rejected")}
                  >
                    <XIcon data-icon="inline-start" /> Reject
                  </Button>
                )}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label="More actions"
                    >
                      <MoreHorizontalIcon />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    <DropdownMenuGroup>
                      {lead.replied_at ? (
                        <DropdownMenuItem
                          onClick={() =>
                            act("unmark_replied", "Reply mark removed")
                          }
                        >
                          <UndoIcon /> Unmark replied
                        </DropdownMenuItem>
                      ) : (
                        <DropdownMenuItem
                          onClick={() =>
                            act("mark_replied", "Marked as replied")
                          }
                        >
                          <MessageSquareReplyIcon /> Mark as replied
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuItem
                        onClick={() =>
                          act("suppress", "Domain added to suppression list")
                        }
                      >
                        <ShieldBanIcon /> Never contact this domain
                      </DropdownMenuItem>
                    </DropdownMenuGroup>
                    <DropdownMenuSeparator />
                    <DropdownMenuGroup>
                      <DropdownMenuItem
                        variant="destructive"
                        onClick={() => act("reset", "Lead reset to pending")}
                      >
                        <BanIcon /> Reset and visit again
                      </DropdownMenuItem>
                    </DropdownMenuGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </SheetHeader>

            <div className="flex flex-col gap-6 p-4 sm:p-6">
              {(lead.status === "skipped" ||
                lead.status === "failed" ||
                lead.status === "error") &&
                lead.reason && (
                  <Alert
                    variant={
                      lead.status === "skipped" ? "default" : "destructive"
                    }
                  >
                    <AlertTitle>{lead.reason_text}</AlertTitle>
                    {lead.detail && (
                      <AlertDescription className="break-words">
                        {lead.detail}
                      </AlertDescription>
                    )}
                  </Alert>
                )}
              {lead.status === "sent_unconfirmed" && (
                <Alert>
                  <AlertTitle>
                    Submitted, but no confirmation message appeared
                  </AlertTitle>
                  <AlertDescription>
                    Check the "after" screenshot to see what the site showed.{" "}
                    {lead.detail}
                  </AlertDescription>
                </Alert>
              )}

              {lead.replied_at && (
                <div className="flex flex-col gap-2 rounded-xl border border-success/30 bg-success/5 p-4">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    <MessageSquareReplyIcon className="size-4 text-success" />
                    Reply from {lead.reply_from || "lead"}
                    <span className="ml-auto text-xs font-normal text-muted-foreground">
                      {dateTime(lead.replied_at)}
                    </span>
                  </div>
                  {lead.reply_subject && (
                    <div className="text-sm font-medium">
                      {lead.reply_subject}
                    </div>
                  )}
                  {lead.reply_snippet && (
                    <p className="text-sm whitespace-pre-wrap text-muted-foreground">
                      {lead.reply_snippet}
                    </p>
                  )}
                </div>
              )}

              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
                <Info label="Company">{lead.company}</Info>
                <Info label="First name">{lead.first_name}</Info>
                <Info label="Country">{lead.country.toUpperCase()}</Info>
                <Info label="Contact page">
                  {lead.contact_url && (
                    <a
                      href={lead.contact_url}
                      target="_blank"
                      rel="noreferrer"
                      className="hover:underline"
                    >
                      {shortUrl(lead.contact_url)}
                    </a>
                  )}
                </Info>
                <Info label="Sent">
                  {lead.sent_at && dateTime(lead.sent_at)}
                </Info>
                <Info label="Captcha">
                  {lead.captcha &&
                    `${lead.captcha}${lead.captcha_cost ? ` · $${lead.captcha_cost.toFixed(3)}` : ""}`}
                </Info>
              </dl>

              {lead.emails.length > 0 && (
                <div className="flex flex-col gap-2">
                  <h3 className="text-sm font-medium">Email addresses</h3>
                  {lead.emails.map((e) => (
                    <EmailPill key={e.email} e={e} />
                  ))}
                </div>
              )}

              {(lead.subject || lead.message) && (
                <div className="flex flex-col gap-3">
                  <h3 className="text-sm font-medium">
                    {lead.has_form
                      ? "Contact form message"
                      : "Email message (send it yourself)"}
                  </h3>
                  <MessageEditor
                    key={`${lead.id}:${lead.subject}:${lead.message}`}
                    lead={lead}
                  />
                </div>
              )}

              {(lead.screenshot_filled || lead.screenshot_after) && (
                <div className="flex flex-col gap-2">
                  <h3 className="text-sm font-medium">Screenshots</h3>
                  <Tabs
                    defaultValue={lead.screenshot_after ? "after" : "filled"}
                  >
                    <TabsList>
                      {lead.screenshot_filled && (
                        <TabsTrigger value="filled">Filled form</TabsTrigger>
                      )}
                      {lead.screenshot_after && (
                        <TabsTrigger value="after">After submit</TabsTrigger>
                      )}
                    </TabsList>
                    {(["filled", "after"] as const).map(
                      (tag) =>
                        lead[`screenshot_${tag}`] && (
                          <TabsContent key={tag} value={tag}>
                            <a
                              href={`/api/leads/${lead.id}/screenshot/${tag}`}
                              target="_blank"
                              rel="noreferrer"
                            >
                              <img
                                src={`/api/leads/${lead.id}/screenshot/${tag}?v=${encodeURIComponent(lead.updated_at)}`}
                                alt={`${tag} screenshot`}
                                className="max-h-96 w-full rounded-lg border object-cover object-top"
                              />
                            </a>
                          </TabsContent>
                        )
                    )}
                  </Tabs>
                </div>
              )}

              {lead.logs && lead.logs.length > 0 && (
                <div className="flex flex-col gap-2">
                  <h3 className="text-sm font-medium">History</h3>
                  <div className="rounded-lg border bg-muted/30 p-1">
                    {lead.logs.map((l) => (
                      <LogLine
                        key={l.id}
                        entry={{ ...l, domain: "", lead_id: null }}
                      />
                    ))}
                  </div>
                </div>
              )}

              {Object.keys(lead.data).length > 0 && (
                <>
                  <Separator />
                  <div className="flex flex-col gap-2">
                    <h3 className="text-sm font-medium">CSV data</h3>
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
                      {Object.entries(lead.data).map(([k, v]) => (
                        <Info key={k} label={k}>
                          {v}
                        </Info>
                      ))}
                    </dl>
                  </div>
                </>
              )}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}
