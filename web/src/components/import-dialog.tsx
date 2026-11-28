import { useQueryClient } from "@tanstack/react-query"
import { FileSpreadsheetIcon, UploadIcon } from "lucide-react"
import { useRef, useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { api, type Columns, type UploadPreview } from "@/lib/api"
import { num } from "@/lib/format"
import { cn } from "@/lib/utils"

const FIELDS: {
  key: keyof Columns
  label: string
  hint: string
  required?: boolean
}[] = [
  {
    key: "website",
    label: "Website",
    hint: "The lead's site — required",
    required: true,
  },
  {
    key: "company",
    label: "Company name",
    hint: "Used in greetings and templates",
  },
  {
    key: "first_name",
    label: "First name",
    hint: "Personal greeting when available",
  },
  {
    key: "country",
    label: "Country (2-letter)",
    hint: "Picks a proxy in the lead's country",
  },
]
const NONE = "__none__"

export function ImportDialog({
  campaignId,
  open,
  onOpenChange,
}: {
  campaignId: number
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const qc = useQueryClient()
  const input = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<UploadPreview | null>(null)
  const [columns, setColumns] = useState<Columns>({
    website: "",
    company: "",
    first_name: "",
    country: "",
  })
  const [uploading, setUploading] = useState(false)
  const [importing, setImporting] = useState(false)
  const [drag, setDrag] = useState(false)

  function reset() {
    setPreview(null)
    setColumns({ website: "", company: "", first_name: "", country: "" })
  }

  async function upload(file: File) {
    setUploading(true)
    try {
      const form = new FormData()
      form.append("file", file)
      const p = await api.post<UploadPreview>(
        `/campaigns/${campaignId}/upload`,
        form
      )
      setPreview(p)
      setColumns({
        website: p.detected.website ?? "",
        company: p.detected.company ?? "",
        first_name: p.detected.first_name ?? "",
        country: p.detected.country ?? "",
      })
    } catch (e) {
      toast.error("Couldn't read that file", {
        description: (e as Error).message,
      })
    } finally {
      setUploading(false)
    }
  }

  async function doImport() {
    if (!preview) return
    setImporting(true)
    try {
      const r = await api.post<{
        added: number
        duplicates: number
        invalid: number
      }>(`/campaigns/${campaignId}/import`, {
        upload_id: preview.upload_id,
        columns,
      })
      const extra = [
        r.duplicates && `${r.duplicates} duplicate`,
        r.invalid && `${r.invalid} without a valid website`,
      ]
        .filter(Boolean)
        .join(", ")
      toast.success(`Imported ${num(r.added)} leads`, {
        description: extra ? `${extra} — marked as skipped.` : undefined,
      })
      for (const key of ["campaign", "campaigns", "leads", "dashboard"])
        qc.invalidateQueries({ queryKey: [key] })
      onOpenChange(false)
      reset()
    } catch (e) {
      toast.error("Import failed", { description: (e as Error).message })
    } finally {
      setImporting(false)
    }
  }

  const shown = preview
    ? [
        columns.website,
        columns.company,
        columns.first_name,
        columns.country,
      ].filter(Boolean)
    : []

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o)
        if (!o) reset()
      }}
    >
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Import leads</DialogTitle>
          <DialogDescription>
            Upload a CSV with one website per row. Extra columns are kept and
            can be used in templates.
          </DialogDescription>
        </DialogHeader>

        {!preview ? (
          <button
            type="button"
            onClick={() => input.current?.click()}
            onDragOver={(e) => {
              e.preventDefault()
              setDrag(true)
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDrag(false)
              const f = e.dataTransfer.files[0]
              if (f) upload(f)
            }}
            className={cn(
              "flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-6 py-14 text-center transition-colors",
              drag
                ? "border-brand bg-brand/5"
                : "border-border hover:border-foreground/25 hover:bg-muted/40"
            )}
          >
            {uploading ? (
              <Spinner className="size-6 text-muted-foreground" />
            ) : (
              <div className="flex size-11 items-center justify-center rounded-full bg-muted">
                <UploadIcon className="size-5 text-muted-foreground" />
              </div>
            )}
            <div>
              <div className="text-sm font-medium">
                Drop your CSV here, or click to browse
              </div>
              <div className="text-xs text-muted-foreground">
                Comma, semicolon or tab separated · header row required
              </div>
            </div>
            <input
              ref={input}
              type="file"
              accept=".csv,text/csv,.tsv,.txt"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) upload(f)
                e.target.value = ""
              }}
            />
          </button>
        ) : (
          <div className="flex min-w-0 flex-col gap-5">
            <div className="flex items-center gap-3 rounded-lg bg-muted/50 px-3 py-2.5">
              <FileSpreadsheetIcon className="size-5 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">
                  {preview.filename}
                </div>
                <div className="text-xs text-muted-foreground">
                  {num(preview.row_count)} rows · {preview.headers.length}{" "}
                  columns
                </div>
              </div>
              <Button variant="ghost" size="sm" onClick={reset}>
                Change file
              </Button>
            </div>
            <FieldGroup className="grid gap-4 sm:grid-cols-2">
              {FIELDS.map((f) => (
                <Field key={f.key}>
                  <FieldLabel>{f.label}</FieldLabel>
                  <Select
                    value={columns[f.key] || NONE}
                    onValueChange={(v) =>
                      setColumns((c) => ({
                        ...c,
                        [f.key]: v === NONE ? "" : v,
                      }))
                    }
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        {!f.required && (
                          <SelectItem value={NONE}>Not in this file</SelectItem>
                        )}
                        {f.required && !columns.website && (
                          <SelectItem value={NONE}>Choose a column…</SelectItem>
                        )}
                        {preview.headers.map((h) => (
                          <SelectItem key={h} value={h}>
                            {h}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                  <FieldDescription>{f.hint}</FieldDescription>
                </Field>
              ))}
            </FieldGroup>
            {shown.length > 0 && (
              <div className="max-h-48 overflow-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      {shown.map((h) => (
                        <TableHead key={h}>{h}</TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {preview.sample.map((row, i) => (
                      <TableRow key={i}>
                        {shown.map((h) => (
                          <TableCell key={h} className="max-w-48 truncate">
                            {row[h] || (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={!preview || !columns.website || importing}
            onClick={doImport}
          >
            {importing && <Spinner data-icon="inline-start" />}
            Import {preview ? num(preview.row_count) : ""} leads
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
