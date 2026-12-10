import { cn } from "@/lib/utils"
import { TONE_FILL, type Tone } from "@/lib/status"

/** Stacked horizontal bar, e.g. lead status breakdown. */
export function StackedBar({
  segments,
  className,
}: {
  segments: { key: string; value: number; tone: Tone; label: string }[]
  className?: string
}) {
  const total = segments.reduce((a, s) => a + s.value, 0)
  return (
    <div
      className={cn(
        "flex h-1.5 w-full gap-px overflow-hidden rounded-[2px] bg-muted",
        className
      )}
    >
      {total > 0 &&
        segments
          .filter((s) => s.value > 0)
          .map((s) => (
            <div
              key={s.key}
              title={`${s.label}: ${s.value}`}
              className={cn(
                "h-full min-w-[2px] transition-[width] duration-500",
                TONE_FILL[s.tone]
              )}
              style={{ width: `${(s.value / total) * 100}%` }}
            />
          ))}
    </div>
  )
}
