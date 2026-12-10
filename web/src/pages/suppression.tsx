import { useMutation, useQueryClient } from "@tanstack/react-query"
import { ArrowRightIcon, PlusIcon, SearchIcon, Trash2Icon } from "lucide-react"
import { useState } from "react"
import { Link } from "react-router"
import { toast } from "sonner"

import { PageHeader } from "@/components/page-header"
import { StatusGlyph, ToneBadge } from "@/components/status-badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Spinner } from "@/components/ui/spinner"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { keys, useSettings, useSuppression } from "@/hooks/queries"
import { api } from "@/lib/api"
import { ago, num } from "@/lib/format"

/**
 * Empty list: the table's own shape, with one row per way an entry arrives,
 * and whether opt-outs are actually being added automatically right now.
 */
function EmptyList() {
  const { data: settings } = useSettings()
  const inbox = !!(settings?.imap.enabled && settings.imap.host)
  const auto = settings?.compliance.auto_suppress_opt_outs ?? true
  const watching = inbox && auto
  const sources = [
    {
      tone: "warning" as const,
      chip: "Opt-out reply",
      entry: "Leads who reply asking to stop",
      note: watching
        ? "Added automatically when the inbox is checked"
        : "Added automatically once reply tracking is on",
    },
    {
      tone: "neutral" as const,
      chip: "Manual",
      entry: "Clients, competitors, partners",
      note: "Added by you, on the left",
    },
  ]
  return (
    <div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-4 border-b px-4 py-2.5 text-xs font-medium text-faint md:grid-cols-[minmax(0,1fr)_8.5rem_minmax(0,1fr)]">
        <span>Entry</span>
        <span>Source</span>
        <span className="max-md:hidden">Note</span>
      </div>
      <ul>
        {sources.map((r) => (
          <li
            key={r.chip}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 border-b border-dashed px-4 py-3 md:grid-cols-[minmax(0,1fr)_8.5rem_minmax(0,1fr)]"
          >
            <span className="flex min-w-0 items-center gap-2.5 text-[13px] text-muted-foreground">
              <StatusGlyph glyph="pending" className="text-faint" />
              <span className="truncate">{r.entry}</span>
            </span>
            <ToneBadge tone={r.tone} className="opacity-70">
              {r.chip}
            </ToneBadge>
            <span className="truncate text-xs text-faint max-md:hidden">
              {r.note}
            </span>
          </li>
        ))}
      </ul>
      <div className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center">
        <p className="min-w-0 flex-1 text-[13px]">
          <span className="font-medium">Nothing is suppressed yet.</span>{" "}
          <span className="text-muted-foreground">
            {watching
              ? "Every lead can be contacted. Opt-out replies will be added here as the inbox is checked."
              : inbox
                ? "Every lead can be contacted. Automatic opt-outs are turned off, so replies asking to stop won't be added."
                : "Every lead can be contacted. Reply tracking is off, so replies asking to stop won't be added automatically."}
          </span>
        </p>
        {!watching && (
          <Button
            variant="outline"
            size="sm"
            className="self-start sm:self-auto"
            asChild
          >
            <Link to={inbox ? "/settings/limits" : "/settings/tracking"}>
              {inbox ? "Turn on automatic opt-outs" : "Connect an inbox"}
              <ArrowRightIcon data-icon="inline-end" />
            </Link>
          </Button>
        )}
      </div>
    </div>
  )
}

export function SuppressionPage() {
  const qc = useQueryClient()
  const { data } = useSuppression()
  const [values, setValues] = useState("")
  const [note, setNote] = useState("")
  const [filter, setFilter] = useState("")

  const add = useMutation({
    mutationFn: () =>
      api.post<{ added: number }>("/suppression", { values: [values], note }),
    onSuccess: (r) => {
      toast.success(`Added ${r.added} entr${r.added === 1 ? "y" : "ies"}`)
      setValues("")
      setNote("")
      qc.invalidateQueries({ queryKey: keys.suppression })
    },
    onError: (e: Error) =>
      toast.error("Couldn't add", { description: e.message }),
  })
  const remove = useMutation({
    mutationFn: (v: string) => api.del(`/suppression/${encodeURIComponent(v)}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.suppression }),
  })
  const rows = (data ?? []).filter((r) =>
    r.value.includes(filter.toLowerCase())
  )

  return (
    <>
      <PageHeader
        title="Suppression list"
        description="Domains and email addresses that are never contacted, in any campaign. Opt-out replies are added automatically when reply tracking is on."
      />
      <div className="grid min-w-0 gap-4 lg:grid-cols-[22rem_minmax(0,1fr)]">
        <Card className="lg:self-start">
          <CardHeader>
            <CardTitle>Add entries</CardTitle>
            <CardDescription>
              One per line, or comma separated. URLs are reduced to their
              domain.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="sup-values">Domains or emails</FieldLabel>
                <Textarea
                  id="sup-values"
                  rows={6}
                  className="font-mono text-[13px]"
                  placeholder={
                    "competitor.com\nhttps://www.client.com\nowner@business.com"
                  }
                  value={values}
                  onChange={(e) => setValues(e.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="sup-note">Note</FieldLabel>
                <Input
                  id="sup-note"
                  placeholder="e.g. existing client"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
                <FieldDescription>
                  Optional, for your own reference.
                </FieldDescription>
              </Field>
            </FieldGroup>
          </CardContent>
          <CardFooter className="justify-end border-t">
            <Button
              disabled={!values.trim() || add.isPending}
              onClick={() => add.mutate()}
            >
              {add.isPending ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <PlusIcon data-icon="inline-start" />
              )}
              Add to list
            </Button>
          </CardFooter>
        </Card>
        <div className="flex min-w-0 flex-col gap-3">
          {!!data?.length && (
            <InputGroup className="sm:w-72">
              <InputGroupAddon>
                <SearchIcon />
              </InputGroupAddon>
              <InputGroupInput
                placeholder={`Search ${num(data.length)} entries`}
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              />
            </InputGroup>
          )}
          <Card className="gap-0 py-0">
            {!data ? null : data.length === 0 ? (
              <EmptyList />
            ) : rows.length === 0 ? (
              <div className="flex flex-wrap items-center gap-3 px-4 py-6 text-[13px] text-muted-foreground">
                <span className="min-w-0 flex-1">
                  No entry contains “{filter}”.
                </span>
                <Button variant="ghost" size="sm" onClick={() => setFilter("")}>
                  Clear search
                </Button>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-4">Entry</TableHead>
                    <TableHead>Source</TableHead>
                    <TableHead className="hidden md:table-cell">Note</TableHead>
                    <TableHead className="hidden sm:table-cell">
                      Added
                    </TableHead>
                    <TableHead className="w-10 pr-4" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r) => (
                    <TableRow key={r.value}>
                      <TableCell className="pl-4 font-mono text-[12.5px] tracking-[-0.01em]">
                        {r.value}
                      </TableCell>
                      <TableCell>
                        <ToneBadge
                          tone={r.source === "opt-out" ? "warning" : "neutral"}
                        >
                          {r.source === "opt-out" ? "Opt-out reply" : "Manual"}
                        </ToneBadge>
                      </TableCell>
                      <TableCell className="hidden max-w-64 truncate text-muted-foreground md:table-cell">
                        {r.note || "—"}
                      </TableCell>
                      <TableCell className="hidden text-muted-foreground sm:table-cell">
                        {ago(r.added_at)}
                      </TableCell>
                      <TableCell className="pr-4">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Remove ${r.value}`}
                          onClick={() => remove.mutate(r.value)}
                        >
                          <Trash2Icon />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>
        </div>
      </div>
    </>
  )
}
