import { cn } from "@/lib/utils"

/** The scope mark: a crosshair on a cobalt tile. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      aria-hidden
      className={cn("size-8 shrink-0", className)}
    >
      <rect width="32" height="32" rx="9" className="fill-primary" />
      <circle
        cx="16"
        cy="16"
        r="7.5"
        fill="none"
        strokeWidth="2.4"
        className="stroke-primary-foreground"
      />
      <circle cx="16" cy="16" r="2.4" className="fill-primary-foreground" />
      <path
        d="M16 4.5v5.5M16 22v5.5M4.5 16H10M22 16h5.5"
        strokeWidth="2.4"
        strokeLinecap="round"
        className="stroke-primary-foreground"
      />
    </svg>
  )
}

/** The name, set heavy and leaning forward: HIT in ink, SNIPER in cobalt. */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "text-[19px] leading-none font-black tracking-[-0.035em] whitespace-nowrap italic",
        className
      )}
    >
      <span className="text-foreground">HIT-</span>
      <span className="text-primary">SNIPER</span>
    </span>
  )
}
