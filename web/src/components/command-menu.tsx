import { Command } from "cmdk"
import {
  ActivityIcon,
  CornerDownLeftIcon,
  FolderKanbanIcon,
  GaugeIcon,
  GlobeLockIcon,
  HouseIcon,
  InboxIcon,
  MonitorIcon,
  MonitorPlayIcon,
  MoonIcon,
  SearchIcon,
  ShieldBanIcon,
  ShieldCheckIcon,
  SparklesIcon,
  SunIcon,
  UserIcon,
  type LucideIcon,
} from "lucide-react"
import { Dialog as DialogPrimitive } from "radix-ui"
import { useEffect, useState } from "react"
import { useNavigate } from "react-router"

import { useTheme } from "@/components/theme-provider"
import { useCampaigns, useSystem } from "@/hooks/queries"
import { num } from "@/lib/format"
import { cn } from "@/lib/utils"

const PAGES: { to: string; label: string; icon: LucideIcon; keys?: string }[] =
  [
    { to: "/", label: "Overview", icon: HouseIcon, keys: "home dashboard" },
    { to: "/campaigns", label: "Campaigns", icon: FolderKanbanIcon },
    {
      to: "/live",
      label: "Live view",
      icon: MonitorPlayIcon,
      keys: "browsers",
    },
    {
      to: "/activity",
      label: "Activity",
      icon: ActivityIcon,
      keys: "runs jobs",
    },
    {
      to: "/suppression",
      label: "Suppression list",
      icon: ShieldBanIcon,
      keys: "opt-out blocklist",
    },
  ]

const SETTINGS: { to: string; label: string; icon: LucideIcon }[] = [
  { to: "/settings", label: "Environment & sender", icon: UserIcon },
  { to: "/settings/ai", label: "AI (Gemini)", icon: SparklesIcon },
  { to: "/settings/captcha", label: "Captcha", icon: ShieldCheckIcon },
  { to: "/settings/proxy", label: "Proxy", icon: GlobeLockIcon },
  { to: "/settings/browser", label: "Browser", icon: MonitorIcon },
  { to: "/settings/limits", label: "Limits & safety", icon: GaugeIcon },
  { to: "/settings/tracking", label: "Reply tracking", icon: InboxIcon },
]

const CAMPAIGN_TABS = [
  { tab: "", label: "Overview" },
  { tab: "leads", label: "Leads" },
  { tab: "review", label: "Review" },
  { tab: "emails", label: "Emails" },
  { tab: "settings", label: "Message & settings" },
]

const isMac =
  typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform)
export const MOD_KEY = isMac ? "⌘" : "Ctrl"

/** Opens on ⌘K / Ctrl+K from anywhere, or from the top-bar search button. */
export function useCommandMenu() {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        setOpen((o) => !o)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])
  return { open, setOpen }
}

function Item({
  value,
  onSelect,
  icon: Icon,
  children,
  hint,
}: {
  value: string
  onSelect: () => void
  icon?: LucideIcon
  children: React.ReactNode
  hint?: React.ReactNode
}) {
  return (
    <Command.Item
      value={value}
      onSelect={onSelect}
      className="group flex h-9 cursor-pointer items-center gap-2.5 rounded-md px-2.5 text-[13px] text-foreground/85 select-none data-[selected=true]:bg-accent data-[selected=true]:text-foreground"
    >
      {Icon && (
        <Icon className="size-4 shrink-0 text-muted-foreground group-data-[selected=true]:text-foreground" />
      )}
      <span className="flex min-w-0 flex-1 items-center gap-2 truncate">
        {children}
      </span>
      {hint && (
        <span className="shrink-0 text-xs text-muted-foreground">{hint}</span>
      )}
      <CornerDownLeftIcon className="size-3.5 shrink-0 text-muted-foreground opacity-0 group-data-[selected=true]:opacity-100" />
    </Command.Item>
  )
}

function Group({
  heading,
  children,
}: {
  heading: string
  children: React.ReactNode
}) {
  return (
    <Command.Group
      heading={heading}
      className="px-1.5 pb-1.5 [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:text-[11.5px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-faint"
    >
      {children}
    </Command.Group>
  )
}

export function CommandMenu({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const navigate = useNavigate()
  const { data: campaigns } = useCampaigns()
  const { data: sys } = useSystem()
  const { setTheme } = useTheme()
  const [search, setSearch] = useState("")

  const go = (to: string) => {
    onOpenChange(false)
    navigate(to)
  }

  return (
    <DialogPrimitive.Root
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o)
        if (!o) setSearch("")
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/45 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed top-[14vh] left-1/2 z-50 w-[min(36rem,calc(100%-1.5rem))] -translate-x-1/2 overflow-hidden rounded-xl border border-border-strong bg-popover text-popover-foreground shadow-float duration-150 outline-none data-open:animate-in data-open:fade-in-0 data-open:zoom-in-[0.98] data-closed:animate-out data-closed:fade-out-0"
        >
          <DialogPrimitive.Title className="sr-only">
            Jump to
          </DialogPrimitive.Title>
          <Command loop className="flex flex-col">
            <div className="flex h-12 items-center gap-2.5 border-b px-4">
              <SearchIcon className="size-4 shrink-0 text-muted-foreground" />
              <Command.Input
                value={search}
                onValueChange={setSearch}
                placeholder="Jump to a page, campaign or setting…"
                className="h-full flex-1 bg-transparent text-[14px] outline-none placeholder:text-faint"
              />
              <kbd className="keycap">esc</kbd>
            </div>
            <Command.List className="max-h-[min(26rem,60vh)] scroll-py-1.5 overflow-y-auto pt-1.5">
              <Command.Empty className="px-4 py-8 text-center text-[13px] text-muted-foreground">
                Nothing matches “{search}”.
              </Command.Empty>

              {sys?.job && (
                <Group heading="Running now">
                  <Item
                    value="live running now"
                    onSelect={() => go("/live")}
                    icon={MonitorPlayIcon}
                    hint={
                      sys.job.progress?.total ? (
                        <span className="tabular">
                          {num(sys.job.progress.done)}/
                          {num(sys.job.progress.total)}
                        </span>
                      ) : undefined
                    }
                  >
                    <span className="size-1.5 shrink-0 signal-pulse rounded-full bg-brand" />
                    Watch the run
                    {sys.job.campaign_name && (
                      <span className="truncate text-muted-foreground">
                        {sys.job.campaign_name}
                      </span>
                    )}
                  </Item>
                </Group>
              )}

              <Group heading="Go to">
                {PAGES.map((p) => (
                  <Item
                    key={p.to}
                    value={`${p.label} ${p.keys ?? ""}`}
                    onSelect={() => go(p.to)}
                    icon={p.icon}
                  >
                    {p.label}
                  </Item>
                ))}
              </Group>

              {!!campaigns?.length && (
                <Group heading="Campaigns">
                  {campaigns.slice(0, 12).map((c) => (
                    <Item
                      key={c.id}
                      value={`campaign ${c.name} ${c.id}`}
                      onSelect={() => go(`/campaigns/${c.id}`)}
                      icon={FolderKanbanIcon}
                      hint={
                        <span className="tabular">
                          {num(c.stats.total)} leads
                        </span>
                      }
                    >
                      {c.name}
                    </Item>
                  ))}
                  {search &&
                    campaigns.slice(0, 12).flatMap((c) =>
                      CAMPAIGN_TABS.slice(1).map((t) => (
                        <Item
                          key={`${c.id}-${t.tab}`}
                          value={`${c.name} ${t.label} ${t.tab}`}
                          onSelect={() => go(`/campaigns/${c.id}/${t.tab}`)}
                        >
                          <span className="ml-[26px] truncate text-muted-foreground">
                            {c.name}
                          </span>
                          <span aria-hidden className="text-faint">
                            /
                          </span>
                          {t.label}
                        </Item>
                      ))
                    )}
                </Group>
              )}

              <Group heading="Settings">
                {SETTINGS.map((p) => (
                  <Item
                    key={p.to}
                    value={`settings ${p.label}`}
                    onSelect={() => go(p.to)}
                    icon={p.icon}
                  >
                    {p.label}
                  </Item>
                ))}
              </Group>

              <Group heading="Appearance">
                <Item
                  value="theme dark mode"
                  onSelect={() => {
                    setTheme("dark")
                    onOpenChange(false)
                  }}
                  icon={MoonIcon}
                >
                  Dark theme
                </Item>
                <Item
                  value="theme light mode"
                  onSelect={() => {
                    setTheme("light")
                    onOpenChange(false)
                  }}
                  icon={SunIcon}
                >
                  Light theme
                </Item>
              </Group>
            </Command.List>
            <div
              className={cn(
                "flex h-9 items-center gap-4 border-t px-4 text-[11.5px] text-muted-foreground"
              )}
            >
              <span className="flex items-center gap-1.5">
                <kbd className="keycap">↑</kbd>
                <kbd className="keycap">↓</kbd>
                move
              </span>
              <span className="flex items-center gap-1.5">
                <kbd className="keycap">↵</kbd>
                open
              </span>
              <span className="ml-auto flex items-center gap-1.5">
                <kbd className="keycap">{MOD_KEY}</kbd>
                <kbd className="keycap">K</kbd>
                toggle
              </span>
            </div>
          </Command>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
