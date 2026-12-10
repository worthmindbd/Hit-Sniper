import { CopyIcon, DownloadIcon, MailIcon, SearchIcon } from "lucide-react"
import { useEffect, useState } from "react"
import { toast } from "sonner"

import { StatusBadge, StatusLabel, ToneBadge } from "@/components/status-badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Field, FieldLabel } from "@/components/ui/field"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Skeleton } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { useEmails } from "@/hooks/queries"
import type { Campaign } from "@/lib/api"
import { num, shortUrl } from "@/lib/format"

const SOURCE: Record<string, string> = {
  mailto: "mailto link",
  text: "page text",
  cloudflare: "hidden (decoded)",
}

export function EmailsTab({
  campaign,
  onLead,
}: {
  campaign: Campaign
  onLead: (id: number) => void
}) {
  const [query, setQuery] = useState("")
  const [q, setQ] = useState("")
  const [onlyGood, setOnlyGood] = useState(false)
  const [noForm, setNoForm] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setQ(query), 250)
    return () => clearTimeout(t)
  }, [query])
  const { data, isLoading } = useEmails(campaign.id, q)
  const rows = (data ?? []).filter(
    (r) => (!onlyGood || r.valid !== false) && (!noForm || !r.has_form)
  )

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <InputGroup className="md:w-72">
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
          <InputGroupInput
            placeholder="Search email, domain, company…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </InputGroup>
        <div className="flex flex-wrap items-center gap-5">
          <Field orientation="horizontal" className="w-auto">
            <Switch
              id="only-good"
              checked={onlyGood}
              onCheckedChange={setOnlyGood}
            />
            <FieldLabel htmlFor="only-good" className="font-normal">
              Hide undeliverable
            </FieldLabel>
          </Field>
          <Field orientation="horizontal" className="w-auto">
            <Switch id="no-form" checked={noForm} onCheckedChange={setNoForm} />
            <FieldLabel htmlFor="no-form" className="font-normal">
              Only sites without a form
            </FieldLabel>
          </Field>
        </div>
        <div className="flex gap-2 md:ml-auto">
          <Button
            variant="outline"
            size="sm"
            disabled={!rows.length}
            onClick={() => {
              navigator.clipboard.writeText(rows.map((r) => r.email).join("\n"))
              toast.success(`Copied ${rows.length} emails`)
            }}
          >
            <CopyIcon data-icon="inline-start" /> Copy {num(rows.length)}
          </Button>
          <Button variant="outline" size="sm" asChild>
            <a
              href={`/api/campaigns/${campaign.id}/export/emails.csv`}
              download
            >
              <DownloadIcon data-icon="inline-start" /> Export CSV
            </a>
          </Button>
        </div>
      </div>

      <Card className="gap-0 py-0">
        {isLoading ? (
          <div className="flex flex-col gap-2 p-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-9 w-full" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <Empty className="py-16">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <MailIcon />
              </EmptyMedia>
              <EmptyTitle>No emails yet</EmptyTitle>
              <EmptyDescription>
                Email addresses found on lead websites (mailto links, page text,
                hidden addresses) are collected here.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">Email</TableHead>
                <TableHead className="hidden sm:table-cell">Lead</TableHead>
                <TableHead className="hidden md:table-cell">Found in</TableHead>
                <TableHead className="hidden lg:table-cell">
                  Lead status
                </TableHead>
                <TableHead className="w-10 pr-4" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={`${r.lead_id}-${r.email}`}>
                  <TableCell className="pl-4 max-sm:max-w-[calc(100vw-6rem)]">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="truncate font-mono text-[12.5px] tracking-[-0.01em]">
                        {r.email}
                      </span>
                      {r.valid === false && (
                        <ToneBadge tone="danger" dot={false}>
                          No mail server
                        </ToneBadge>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onLead(r.lead_id)}
                      className="mt-0.5 block max-w-full truncate text-left text-xs text-muted-foreground sm:hidden"
                    >
                      {r.company || r.domain}
                    </button>
                    <StatusLabel
                      status={r.status}
                      className="mt-1 text-xs text-muted-foreground sm:hidden"
                    />
                  </TableCell>
                  <TableCell className="hidden max-w-56 sm:table-cell">
                    <button
                      type="button"
                      onClick={() => onLead(r.lead_id)}
                      className="block max-w-full truncate text-left hover:underline"
                    >
                      {r.company || r.domain}
                    </button>
                    {r.has_form && (
                      <div className="text-xs text-muted-foreground">
                        also has a contact form
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="hidden max-w-56 md:table-cell">
                    <div className="text-sm">{SOURCE[r.type] ?? r.type}</div>
                    <a
                      href={r.found_on}
                      target="_blank"
                      rel="noreferrer"
                      className="block truncate text-xs text-muted-foreground hover:underline"
                    >
                      {shortUrl(r.found_on)}
                    </a>
                  </TableCell>
                  <TableCell className="hidden lg:table-cell">
                    <StatusBadge status={r.status} />
                  </TableCell>
                  <TableCell className="pr-4">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Copy"
                      onClick={() => {
                        navigator.clipboard.writeText(r.email)
                        toast.success("Copied")
                      }}
                    >
                      <CopyIcon />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  )
}
