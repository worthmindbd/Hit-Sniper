import {
  CpuIcon,
  MemoryStickIcon,
  MinusIcon,
  PlusIcon,
  SparklesIcon,
} from "lucide-react"
import { useState } from "react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { useResources, useSaveSettings, useSystem } from "@/hooks/queries"
import { cn } from "@/lib/utils"

function Meter({
  label,
  value,
  max,
  unit,
  tone,
}: {
  label: string
  value: number
  max: number
  unit: string
  tone?: "brand"
}) {
  const pctValue = Math.min(100, (value / Math.max(max, 0.0001)) * 100)
  const hot = pctValue > 85
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className="tabular font-medium">
          {value}
          <span className="font-normal text-muted-foreground">
            {unit === "%" ? "%" : ` / ${max} ${unit}`}
          </span>
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
        <div
          className={cn(
            "h-full rounded-full transition-[width] duration-700",
            hot
              ? "bg-destructive"
              : tone === "brand"
                ? "bg-brand"
                : "bg-foreground/60"
          )}
          style={{ width: `${pctValue}%` }}
        />
      </div>
    </div>
  )
}

/** Machine specs, live usage meters, and the "browsers at once" control with a recommendation. */
export function ConcurrencyCard({ compact = false }: { compact?: boolean }) {
  const { data: sys } = useSystem()
  const { data } = useResources(!!sys?.job)
  const save = useSaveSettings()
  const [draft, setDraft] = useState<number | null>(null)

  if (!data) return <Skeleton className="h-56 rounded-xl" />
  const { specs, usage, recommendation: rec } = data
  const value = draft ?? data.concurrency
  const changed = value !== data.concurrency
  const set = (n: number) => setDraft(Math.max(1, Math.min(16, n)))
  const apply = (n: number) =>
    save.mutate(
      { browser: { concurrency: n } },
      { onSuccess: () => setDraft(null) }
    )

  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>This computer</CardTitle>
        <CardDescription className="truncate">
          {specs.cpu_model} · {specs.cores_physical} cores /{" "}
          {specs.cores_logical} threads · {specs.ram_total_gb} GB RAM
        </CardDescription>
      </CardHeader>
      <CardContent
        className={cn(
          "grid gap-6",
          !compact && "md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]"
        )}
      >
        <div className="flex flex-col gap-3.5">
          <Meter label="CPU" value={usage.cpu_percent} max={100} unit="%" />
          <Meter
            label="Memory"
            value={usage.ram_used_gb}
            max={usage.ram_total_gb}
            unit="GB"
          />
          <Meter
            label={`Automation browsers${usage.browser_processes ? ` (${usage.browser_processes} processes)` : ""}`}
            value={usage.browser_ram_gb}
            max={usage.ram_total_gb}
            unit="GB"
            tone="brand"
          />
        </div>
        <div className="flex flex-col gap-3 rounded-xl bg-muted/50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm font-medium">Browsers at the same time</div>
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="icon-sm"
                aria-label="Fewer browsers"
                disabled={value <= 1}
                onClick={() => set(value - 1)}
              >
                <MinusIcon />
              </Button>
              <span className="tabular w-9 text-center font-heading text-xl font-semibold">
                {value}
              </span>
              <Button
                variant="outline"
                size="icon-sm"
                aria-label="More browsers"
                disabled={value >= 16}
                onClick={() => set(value + 1)}
              >
                <PlusIcon />
              </Button>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="secondary"
              className="gap-1 bg-success/12 text-success"
            >
              <SparklesIcon data-icon="inline-start" />
              Recommended: {rec.recommended}
            </Badge>
            <span className="text-xs text-muted-foreground">
              up to {rec.max} if the computer is otherwise idle
            </span>
            {value > rec.max && (
              <span className="text-xs font-medium text-destructive">
                More than this computer can handle well
              </span>
            )}
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            <CpuIcon className="mr-1 inline size-3.5 align-[-2px]" />
            {rec.reason}
            {rec.limit === "memory" && (
              <MemoryStickIcon className="ml-1 inline size-3.5 align-[-2px]" />
            )}
          </p>
          <div className="flex flex-wrap items-center justify-end gap-2">
            {sys?.job && changed && (
              <span className="mr-auto text-xs text-muted-foreground">
                Applies to the next run
              </span>
            )}
            {value !== rec.recommended && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setDraft(rec.recommended)}
              >
                Use {rec.recommended}
              </Button>
            )}
            <Button
              size="sm"
              disabled={!changed || save.isPending}
              onClick={() => apply(value)}
            >
              {save.isPending && <Spinner data-icon="inline-start" />}
              Save
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
