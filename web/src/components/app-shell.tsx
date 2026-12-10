import {
  ActivityIcon,
  BellIcon,
  CloudIcon,
  HouseIcon,
  InboxIcon,
  LaptopIcon,
  ListChecksIcon,
  LogOutIcon,
  MailIcon,
  MonitorIcon,
  MonitorPlayIcon,
  MoonIcon,
  SearchIcon,
  SendIcon,
  SettingsIcon,
  ShieldBanIcon,
  SunIcon,
  UsersIcon,
} from "lucide-react"
import { useEffect } from "react"
import { Link, NavLink, Outlet, useLocation } from "react-router"

import { CommandMenu, MOD_KEY, useCommandMenu } from "@/components/command-menu"
import { JobDock } from "@/components/job-dock"
import { LogoMark, Wordmark } from "@/components/logo"
import { JobStatusBadge, StatusGlyph } from "@/components/status-badge"
import { useTheme } from "@/components/theme-provider"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { useCampaigns, useJobs, useSettings, useSystem } from "@/hooks/queries"
import { api } from "@/lib/api"
import { ago, num } from "@/lib/format"
import { JOB_KIND } from "@/lib/status"
import { cn } from "@/lib/utils"

const LAST_CAMPAIGN = "hs-last-campaign"

/**
 * Leads, Review queue and Emails live inside a campaign. They open the
 * campaign on screen, else the last one visited, else the newest.
 */
function useFocusCampaign() {
  const { pathname } = useLocation()
  const { data: campaigns } = useCampaigns()
  const onCampaign = pathname.match(/^\/campaigns\/(\d+)/)
  const routeId = onCampaign ? Number(onCampaign[1]) : null
  useEffect(() => {
    if (routeId) localStorage.setItem(LAST_CAMPAIGN, String(routeId))
  }, [routeId])
  if (!campaigns?.length) return null
  const stored = Number(localStorage.getItem(LAST_CAMPAIGN))
  return (
    campaigns.find((c) => c.id === routeId) ??
    campaigns.find((c) => c.id === stored) ??
    campaigns[0]
  )
}

type NavItem = {
  key: string
  label: string
  icon: React.ComponentType
  to: string
  active: boolean
  badge?: React.ReactNode
}

function useNavItems(): { main: NavItem[]; controls: NavItem[] } {
  const { pathname } = useLocation()
  const { data: sys } = useSystem()
  const focus = useFocusCampaign()
  const tabOf = (t: string) =>
    focus ? `/campaigns/${focus.id}/${t}` : "/campaigns"
  const onTab = (t: string) =>
    !!focus && pathname === `/campaigns/${focus.id}/${t}`
  const awaiting = focus
    ? Math.max(0, focus.stats.by_status.ready - focus.stats.approved_ready)
    : 0
  const onCampaignTab = /^\/campaigns\/\d+\/(leads|review|emails)/.test(
    pathname
  )
  return {
    main: [
      {
        key: "overview",
        label: "Overview",
        icon: HouseIcon,
        to: "/",
        active: pathname === "/",
      },
      {
        key: "campaigns",
        label: "Campaigns",
        icon: SendIcon,
        to: "/campaigns",
        active: pathname.startsWith("/campaigns") && !onCampaignTab,
      },
      {
        key: "leads",
        label: "Leads",
        icon: UsersIcon,
        to: tabOf("leads"),
        active: onTab("leads"),
      },
      {
        key: "live",
        label: "Live view",
        icon: MonitorPlayIcon,
        to: "/live",
        active: pathname.startsWith("/live"),
        badge: sys?.job ? <span className="caret" /> : undefined,
      },
      {
        key: "review",
        label: "Review queue",
        icon: ListChecksIcon,
        to: tabOf("review"),
        active: onTab("review"),
        badge: awaiting ? (
          <span className="tabular rounded-full bg-primary/12 px-1.5 text-[11px] leading-5 font-semibold text-primary group-has-data-[active=true]/menu-item:bg-white/20 group-has-data-[active=true]/menu-item:text-white">
            {num(awaiting)}
          </span>
        ) : undefined,
      },
      {
        key: "emails",
        label: "Emails",
        icon: MailIcon,
        to: tabOf("emails"),
        active: onTab("emails"),
      },
      {
        key: "activity",
        label: "Activity",
        icon: ActivityIcon,
        to: "/activity",
        active: pathname.startsWith("/activity"),
      },
    ],
    controls: [
      {
        key: "suppression",
        label: "Suppression list",
        icon: ShieldBanIcon,
        to: "/suppression",
        active: pathname.startsWith("/suppression"),
      },
      {
        key: "settings",
        label: "Settings",
        icon: SettingsIcon,
        to: "/settings",
        active: pathname.startsWith("/settings"),
      },
    ],
  }
}

function NavList({ items }: { items: NavItem[] }) {
  const { isMobile, setOpenMobile } = useSidebar()
  return (
    <SidebarMenu className="gap-1">
      {items.map((item) => (
        <SidebarMenuItem key={item.key}>
          <SidebarMenuButton
            asChild
            isActive={item.active}
            tooltip={item.label}
          >
            <NavLink
              to={item.to}
              end={item.to === "/"}
              onClick={() => isMobile && setOpenMobile(false)}
            >
              <item.icon />
              <span>{item.label}</span>
            </NavLink>
          </SidebarMenuButton>
          {item.badge && <SidebarMenuBadge>{item.badge}</SidebarMenuBadge>}
        </SidebarMenuItem>
      ))}
    </SidebarMenu>
  )
}

/** System health, the daily cap and the connection, in one footer card. */
function SystemCard() {
  const { data: sys } = useSystem()
  const sent = sys?.sent_today ?? 0
  const cap = sys?.daily_cap ?? 0
  const ratio = cap ? Math.min(1, sent / cap) : 0
  const cloud = sys?.environment === "cloud"
  const missing = sys?.checks.filter((c) => c.required && !c.ok).length ?? 0
  const ok = !!sys && missing === 0
  return (
    <div className="flex flex-col gap-3 rounded-xl bg-sidebar-accent p-3 group-data-[collapsible=icon]:hidden">
      <Link
        to="/settings"
        className="flex items-center gap-2 text-[13px] font-medium text-sidebar-accent-foreground"
      >
        <span
          aria-hidden
          className={cn(
            "size-2 shrink-0 rounded-full",
            ok ? "bg-live" : "bg-warning"
          )}
        />
        {!sys
          ? "Connecting…"
          : ok
            ? "System online"
            : `${missing} setup step${missing > 1 ? "s" : ""} left`}
      </Link>
      <div className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between text-xs">
          <span className="text-sidebar-foreground/75">Sent today</span>
          <span className="tabular text-sidebar-foreground/75">
            <span className="font-semibold text-sidebar-accent-foreground">
              {num(sent)}
            </span>{" "}
            / {cap ? num(cap) : "—"}
          </span>
        </div>
        <div
          className="h-1.5 overflow-hidden rounded-full bg-sidebar-border"
          role="meter"
          aria-valuemin={0}
          aria-valuemax={cap}
          aria-valuenow={sent}
          aria-label="Submissions today against the daily cap"
        >
          <div
            className={cn(
              "h-full rounded-full transition-[width] duration-500",
              ratio >= 1 ? "bg-warning" : "bg-primary"
            )}
            style={{ width: `${ratio * 100}%` }}
          />
        </div>
      </div>
      <Tooltip>
        <TooltipTrigger asChild>
          <div className="flex items-center gap-1.5 text-xs text-sidebar-foreground/70">
            {cloud ? (
              <CloudIcon className="size-3.5" />
            ) : (
              <LaptopIcon className="size-3.5" />
            )}
            <span className="truncate">{cloud ? "Cloud / VPS" : "Local"}</span>
            <span className="tabular ml-auto">v{sys?.version ?? "—"}</span>
          </div>
        </TooltipTrigger>
        <TooltipContent side="right">
          {cloud
            ? "Cloud mode: proxy and 2captcha"
            : "Running on your own connection"}
        </TooltipContent>
      </Tooltip>
    </div>
  )
}

function CollapsedStatus() {
  const { data: sys } = useSystem()
  const missing = sys?.checks.filter((c) => c.required && !c.ok).length ?? 0
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Link
          to="/settings"
          aria-label="System status"
          className="mx-auto hidden size-10 items-center justify-center rounded-lg hover:bg-sidebar-accent group-data-[collapsible=icon]:flex"
        >
          <span
            className={cn(
              "size-2.5 rounded-full",
              missing ? "bg-warning" : "bg-live"
            )}
          />
        </Link>
      </TooltipTrigger>
      <TooltipContent side="right">
        {missing ? `${missing} setup steps left` : "System online"}
      </TooltipContent>
    </Tooltip>
  )
}

function AppSidebar() {
  const { main, controls } = useNavItems()
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="h-16 justify-center px-4 group-data-[collapsible=icon]:px-2">
        <Link
          to="/"
          aria-label="Hit-Sniper overview"
          className="flex items-center gap-2.5 rounded-lg outline-offset-4"
        >
          <LogoMark className="size-8 group-data-[collapsible=icon]:mx-auto" />
          <Wordmark className="group-data-[collapsible=icon]:hidden" />
        </Link>
      </SidebarHeader>
      <SidebarContent className="gap-2 px-2 pt-3">
        <SidebarGroup className="py-0">
          <SidebarGroupContent>
            <NavList items={main} />
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup className="py-0">
          <SidebarGroupLabel>Controls</SidebarGroupLabel>
          <SidebarGroupContent>
            <NavList items={controls} />
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="px-3 pt-2 pb-4">
        <SystemCard />
        <CollapsedStatus />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}

/** The active run, always one glance away. */
function RunTicker() {
  const { data: sys } = useSystem()
  const job = sys?.job
  if (!job) return null
  const p = job.progress
  const pct = p && p.total > 0 ? Math.min(100, (p.done / p.total) * 100) : 0
  return (
    <Link
      to="/live"
      className="group relative flex h-9 min-w-0 items-center gap-2 overflow-hidden rounded-lg bg-card pr-3 pl-3 text-[13px] shadow-edge transition-shadow hover:shadow-edge-strong"
    >
      <span className="caret shrink-0" />
      <span className="shrink-0 font-medium text-foreground">
        {JOB_KIND[job.kind]}
      </span>
      {job.campaign_name && (
        <span className="truncate text-muted-foreground max-lg:hidden">
          {job.campaign_name}
        </span>
      )}
      {p && p.total > 0 && (
        <span className="tabular shrink-0 text-xs text-muted-foreground max-sm:hidden">
          {num(p.done)}/{num(p.total)}
        </span>
      )}
      {pct > 0 && (
        <span
          aria-hidden
          className="absolute bottom-0 left-0 h-[2px] bg-primary transition-[width] duration-500"
          style={{ width: `${pct}%` }}
        />
      )}
    </Link>
  )
}

function SearchField({ onOpen }: { onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Search campaigns and pages (${MOD_KEY}K)`}
      className="flex h-10 w-full max-w-md items-center gap-2.5 rounded-lg border border-border bg-muted/60 px-3 text-[13.5px] text-faint transition-colors hover:border-border-strong hover:bg-muted max-sm:size-10 max-sm:justify-center max-sm:px-0"
    >
      <SearchIcon className="size-4 shrink-0 text-muted-foreground" />
      <span className="truncate max-sm:hidden">Search campaigns, pages…</span>
      <span className="ml-auto flex gap-0.5 max-sm:hidden">
        <kbd className="keycap">{MOD_KEY}</kbd>
        <kbd className="keycap">K</kbd>
      </span>
    </button>
  )
}

/** Things that need the operator: setup gaps and the latest runs. */
function Notifications() {
  const { data: sys } = useSystem()
  const { data: jobs } = useJobs()
  const todo = sys?.checks.filter((c) => !c.ok && c.required) ?? []
  const recent = (jobs ?? []).slice(0, 5)
  const attention = todo.length > 0 || !!sys?.job
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={
            attention ? "Notifications (needs attention)" : "Notifications"
          }
          className="relative text-muted-foreground"
        >
          <BellIcon className="size-5" />
          {attention && (
            <span
              aria-hidden
              className={cn(
                "absolute top-2 right-2 size-2 rounded-full ring-2 ring-card",
                todo.length ? "bg-destructive" : "bg-live"
              )}
            />
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 p-0">
        <DropdownMenuLabel className="px-3 pt-3 pb-2 text-[13px] font-semibold text-foreground">
          Notifications
        </DropdownMenuLabel>
        {todo.length > 0 && (
          <DropdownMenuGroup className="px-1 pb-1">
            {todo.map((c) => (
              <DropdownMenuItem key={c.key} asChild className="items-start">
                <Link to="/settings">
                  <StatusGlyph
                    glyph="pending"
                    className="mt-0.5 text-warning"
                  />
                  <span className="flex min-w-0 flex-col">
                    <span className="font-medium">{c.label}</span>
                    <span className="text-xs text-muted-foreground">
                      Required before sending
                    </span>
                  </span>
                </Link>
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        )}
        {todo.length > 0 && recent.length > 0 && <DropdownMenuSeparator />}
        <DropdownMenuGroup className="px-1 pb-1">
          {recent.length === 0 ? (
            <p className="px-2 pb-2 text-[13px] text-muted-foreground">
              No runs yet. Start “Find contacts” in a campaign.
            </p>
          ) : (
            recent.map((j) => (
              <DropdownMenuItem key={j.id} asChild>
                <Link to={`/activity?job=${j.id}`}>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-medium">
                      {JOB_KIND[j.kind]}
                      {j.campaign_name && (
                        <span className="font-normal text-muted-foreground">
                          {" "}
                          · {j.campaign_name}
                        </span>
                      )}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {ago(j.started_at)}
                    </span>
                  </span>
                  <JobStatusBadge status={j.status} />
                </Link>
              </DropdownMenuItem>
            ))
          )}
        </DropdownMenuGroup>
        <DropdownMenuSeparator className="my-0" />
        <DropdownMenuItem asChild className="m-1 justify-center text-primary">
          <Link to="/activity">
            <InboxIcon /> All activity
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function ThemeButton() {
  const { theme, setTheme } = useTheme()
  const dark =
    theme === "dark" ||
    (theme === "system" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches)
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
      className="text-muted-foreground max-sm:hidden"
      onClick={() => setTheme(dark ? "light" : "dark")}
    >
      {dark ? <SunIcon className="size-5" /> : <MoonIcon className="size-5" />}
    </Button>
  )
}

function AccountMenu() {
  const { data: sys } = useSystem()
  const { data: settings } = useSettings()
  const { theme, setTheme } = useTheme()
  const first = settings?.sender.first_name?.trim() ?? ""
  const last = settings?.sender.last_name?.trim() ?? ""
  const name = [first, last].filter(Boolean).join(" ")
  const initials = ((first[0] ?? "") + (last[0] ?? "")).toUpperCase() || "HS"
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="Account and theme"
          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-[13px] font-semibold text-primary-foreground shadow-[0_4px_12px_-4px_var(--primary)] transition-transform outline-offset-2 hover:scale-[1.04]"
        >
          {initials}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="flex flex-col gap-0.5 font-normal">
          <span className="truncate text-[13px] font-semibold text-foreground">
            {name || "Operator"}
          </span>
          <span className="truncate text-xs text-muted-foreground">
            {settings?.sender.email || "Set your sender details in Settings"}
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem asChild>
            <Link to="/settings">
              <SettingsIcon /> Settings
            </Link>
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">
          Theme
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={theme}
          onValueChange={(v) => setTheme(v as typeof theme)}
        >
          <DropdownMenuRadioItem value="light">
            <SunIcon /> Light
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="dark">
            <MoonIcon /> Dark
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="system">
            <MonitorIcon /> System
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
        {sys?.auth && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() =>
                api.post("/auth/logout").then(() => window.location.reload())
              }
            >
              <LogOutIcon /> Log out
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function TopBar({ onSearch }: { onSearch: () => void }) {
  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center gap-2 border-b border-border bg-card/85 px-3 backdrop-blur-md sm:gap-3 md:px-6">
      <SidebarTrigger className="size-10 text-muted-foreground [&_svg]:size-5" />
      <Link to="/" aria-label="Hit-Sniper overview" className="md:hidden">
        <LogoMark className="size-8" />
      </Link>
      <SearchField onOpen={onSearch} />
      <div className="ml-auto flex min-w-0 items-center gap-1 sm:gap-1.5">
        <RunTicker />
        <ThemeButton />
        <Notifications />
        <AccountMenu />
      </div>
    </header>
  )
}

export function AppShell() {
  const cmd = useCommandMenu()
  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="min-w-0">
        <TopBar onSearch={() => cmd.setOpen(true)} />
        <main className="mx-auto flex w-full max-w-[100rem] min-w-0 flex-1 flex-col gap-6 px-4 pt-6 pb-12 md:px-8 md:pt-7">
          <Outlet />
        </main>
      </SidebarInset>
      <JobDock />
      <CommandMenu open={cmd.open} onOpenChange={cmd.setOpen} />
    </SidebarProvider>
  )
}
