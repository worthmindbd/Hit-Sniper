import { cn } from "@/lib/utils"

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      aria-hidden
      className={cn("size-8 shrink-0", className)}
    >
      <rect width="32" height="32" rx="8" className="fill-primary" />
      <circle
        cx="16"
        cy="16"
        r="8.5"
        fill="none"
        strokeWidth="2.4"
        className="stroke-brand"
      />
      <circle cx="16" cy="16" r="2.6" className="fill-brand" />
      <path
        d="M16 3.5v5M16 23.5v5M3.5 16h5M23.5 16h5"
        strokeWidth="2.4"
        strokeLinecap="round"
        className="stroke-brand"
      />
    </svg>
  )
}
