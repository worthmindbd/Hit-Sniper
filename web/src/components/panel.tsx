import { cn } from "@/lib/utils"

/**
 * The console's one container: a hairline frame with a header strip.
 * `flush` drops body padding for tables, logs and lists that run edge to edge.
 */
export function Panel({
  title,
  description,
  actions,
  flush,
  className,
  bodyClassName,
  children,
  live,
}: {
  title?: React.ReactNode
  description?: React.ReactNode
  actions?: React.ReactNode
  flush?: boolean
  className?: string
  bodyClassName?: string
  children?: React.ReactNode
  /** The active leg: a signal rule along the top edge. */
  live?: boolean
}) {
  return (
    <section
      className={cn(
        "relative flex min-w-0 flex-col overflow-hidden rounded-[10px] surface text-card-foreground",
        live && "border-brand/30",
        className
      )}
    >
      {live && <SignalRule />}
      {(title || actions) && (
        <header className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 border-b bg-[color-mix(in_oklch,var(--foreground)_1.2%,transparent)] px-4 py-2">
          <div className="flex min-w-0 flex-1 items-baseline gap-2">
            {title && (
              <h2 className="flex min-w-0 items-center gap-2 truncate text-[13px] font-semibold tracking-[-0.01em]">
                {title}
              </h2>
            )}
            {description && (
              <span className="truncate text-xs text-muted-foreground max-sm:hidden">
                {description}
              </span>
            )}
          </div>
          {actions && (
            <div className="-my-1 flex shrink-0 items-center gap-1.5">
              {actions}
            </div>
          )}
        </header>
      )}
      <div className={cn(!flush && "p-4", "min-w-0 flex-1", bodyClassName)}>
        {children}
      </div>
    </section>
  )
}

/** The active leg: a signal rule along the top edge with a travelling light. */
export function SignalRule() {
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute inset-x-0 top-0 z-10 h-px overflow-hidden bg-brand/45"
    >
      <span className="absolute inset-y-0 left-0 w-1/4 signal-sweep bg-linear-to-r from-transparent via-brand to-transparent" />
    </span>
  )
}
