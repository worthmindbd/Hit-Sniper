import { cn } from "@/lib/utils"

/**
 * A white panel on the workspace. The heading row carries an optional icon,
 * a title, a quiet description and trailing actions. `flush` drops body
 * padding for tables, logs and lists that run edge to edge.
 */
export function Panel({
  title,
  icon: Icon,
  description,
  actions,
  flush,
  className,
  bodyClassName,
  children,
  live,
}: {
  title?: React.ReactNode
  icon?: React.ComponentType<{ className?: string }>
  description?: React.ReactNode
  actions?: React.ReactNode
  flush?: boolean
  className?: string
  bodyClassName?: string
  children?: React.ReactNode
  /** Work is running on this panel right now. */
  live?: boolean
}) {
  return (
    <section
      className={cn(
        "relative flex min-w-0 flex-col overflow-hidden rounded-xl surface text-card-foreground",
        className
      )}
    >
      {live && <SignalRule />}
      {(title || actions) && (
        <header
          className={cn(
            "flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1 px-5 pt-4",
            flush ? "pb-3" : "pb-1"
          )}
        >
          <div className="flex min-w-0 flex-1 items-baseline gap-2.5">
            {title && (
              <h2 className="flex min-w-0 items-center gap-2 truncate text-[15px] font-semibold tracking-[-0.012em]">
                {Icon && (
                  <Icon className="size-[18px] shrink-0 text-foreground/80" />
                )}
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
      <div
        className={cn(
          !flush && "px-5 pt-3 pb-5",
          "min-w-0 flex-1",
          bodyClassName
        )}
      >
        {children}
      </div>
    </section>
  )
}

/** A thin accent bar across the top of a panel whose work is running now. */
export function SignalRule() {
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute inset-x-0 top-0 z-10 h-[3px] overflow-hidden bg-primary/15"
    >
      <span className="absolute inset-y-0 left-0 w-1/3 animate-[signal_1.6s_cubic-bezier(0.65,0,0.35,1)_infinite] rounded-full bg-primary motion-reduce:hidden" />
    </span>
  )
}
