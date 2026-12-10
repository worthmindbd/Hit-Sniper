import { cn } from "@/lib/utils"

/**
 * An index card: white stock lifted off the desk, its heading line ruled in
 * red. `flush` drops body padding for tables, logs and lists that run edge to
 * edge on the card's blue lines.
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
  /** Work is being typed onto this card right now. */
  live?: boolean
}) {
  return (
    <section
      className={cn(
        "relative flex min-w-0 flex-col overflow-hidden rounded-[4px] surface text-card-foreground",
        className
      )}
    >
      {live && <SignalRule />}
      {(title || actions) && (
        <header className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 head-rule">
          <div className="flex min-w-0 flex-1 items-baseline gap-2.5">
            {title && (
              <h2 className="flex min-w-0 items-center gap-2 truncate text-[14.5px] font-semibold tracking-[-0.01em]">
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

/** The typewriter ribbon: a band across the top of a card that is being typed on. */
export function SignalRule() {
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute inset-x-0 top-0 z-10 h-[3px] bg-[repeating-linear-gradient(90deg,var(--brand)_0_14px,color-mix(in_oklch,var(--brand)_55%,transparent)_14px_16px)]"
    />
  )
}
