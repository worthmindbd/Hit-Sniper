import { useMutation, useQueryClient } from "@tanstack/react-query"
import { PlusIcon, SearchIcon, ShieldBanIcon, Trash2Icon } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"

import { PageHeader } from "@/components/page-header"
import { ToneBadge } from "@/components/status-badge"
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
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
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
import { keys, useSuppression } from "@/hooks/queries"
import { api } from "@/lib/api"
import { ago, num } from "@/lib/format"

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
        description="Domains and email addresses that are never contacted, in any campaign. Opt-out replies are added automatically."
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
          <InputGroup className="sm:w-72">
            <InputGroupAddon>
              <SearchIcon />
            </InputGroupAddon>
            <InputGroupInput
              placeholder={`Search ${num(data?.length ?? 0)} entries`}
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
          </InputGroup>
          <Card className="gap-0 py-0">
            {rows.length === 0 ? (
              <Empty className="py-16">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <ShieldBanIcon />
                  </EmptyMedia>
                  <EmptyTitle>
                    {data?.length ? "No matches" : "The list is empty"}
                  </EmptyTitle>
                  <EmptyDescription>
                    Add existing clients, competitors, or anyone who asked not
                    to be contacted.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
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
                      <TableCell className="pl-4 font-mono text-[13px]">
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
