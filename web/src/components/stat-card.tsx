import type { LucideIcon } from "lucide-react"

import { Card, CardContent } from "@/components/ui/card"
import { cn } from "@/lib/utils"

export function StatCard({
  label,
  value,
  sub,
  icon: Icon,
  accent,
}: {
  label: string
  value: React.ReactNode
  sub?: React.ReactNode
  icon?: LucideIcon
  accent?: boolean
}) {
  return (
    <Card size="sm" className="gap-0">
      <CardContent className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2 text-muted-foreground">
          <span className="text-xs font-medium tracking-wide uppercase">
            {label}
          </span>
          {Icon && <Icon className={cn("size-4", accent && "text-brand")} />}
        </div>
        <div className="tabular font-heading text-2xl font-semibold tracking-tight">
          {value}
        </div>
        {sub && <div className="text-xs text-muted-foreground">{sub}</div>}
      </CardContent>
    </Card>
  )
}
