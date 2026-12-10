import {
  ActivityIcon,
  ChevronRightIcon,
  CloudIcon,
  FolderKanbanIcon,
  HouseIcon,
  LaptopIcon,
  LogOutIcon,
  MonitorIcon,
  MonitorPlayIcon,
  MoonIcon,
  SearchIcon,
  ShieldBanIcon,
  SlidersHorizontalIcon,
  SunIcon,
} from "lucide-react"
import { Fragment } from "react"
import { Link, NavLink, Outlet, useLocation } from "react-router"

import { CommandMenu, MOD_KEY, useCommandMenu } from "@/components/command-menu"
import { JobDock } from "@/components/job-dock"
import { StatusGlyph } from "@/components/status-badge"
import { LogoMark } from "@/components/logo"
import { useTheme } from "@/components/theme-provider"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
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
import { useCampaigns, useSystem } from "@/hooks/queries"
import { api } from "@/lib/api"
import { num } from "@/lib/format"
import { JOB_KIND } from "@/lib/status"
import { cn } from "@/lib/utils"

const WORK_NAV = [
  { to: "/", label: "Overview", icon: HouseIcon, end: true },
  { to: "/campaigns", label: "Campaigns", icon: FolderKanbanIcon },
  { to: "/live", label: "Live view", icon: MonitorPlayIcon },
  { to: "/activity", label: "Activity", icon: ActivityIcon },
]
const CONTROL_NAV = [
  { to: "/suppression", label: "Suppression list", icon: ShieldBanIcon },
  { to: "/settings", label: "Settings", icon: SlidersHorizontalIcon },
]

function NavGroup({
  items,
  label,
}: {
  items: typeof WORK_NAV
  label?: string
}) {
  const { pathname } = useLocation()
  const { data: sys } = useSystem()
  const { isMobile, setOpenMobile } = useSidebar()
  return (
    <SidebarGroup className="py-1">
      {label && <SidebarGroupLabel>{label}</SidebarGroupLabel>}
      <SidebarGroupContent>
        <SidebarMenu className="gap-px">
          {items.map((item) => {
            const active =
              "end" in item && item.end
                ? pathname === item.to
                : pathname === item.to ||
                  (pathname.startsWith(item.to) &&
                    !(item.to === "/campaigns" && pathname !== "/campaigns"))
            return (
              <SidebarMenuItem key={item.to}>
                <SidebarMenuButton
                  asChild
                  isActive={active}
                  tooltip={item.label}
                  className="h-7.5"
                >
                  <NavLink
                    to={item.to}
                    end={"end" in item ? item.end : undefined}
                    onClick={() => isMobile && setOpenMobile(false)}
                  >
                    <item.icon />
                    <span>{item.label}</span>
                  </NavLink>
                </SidebarMenuButton>
                {item.to === "/live" && sys?.job && (
                  <SidebarMenuBadge>
                    <span className="size-1.5 signal-pulse rounded-full bg-brand" />
                  </SidebarMenuBadge>
                )}
              </SidebarMenuItem>
            )
          })}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  )
}

function CampaignNav() {
  const { pathname } = useLocation()
  const { data: campaigns } = useCampaigns()
  const { data: sys } = useSystem()
  const { isMobile, setOpenMobile } = useSidebar()
  if (!campaigns?.length) return null
  return (
    <SidebarGroup className="py-1 group-data-[collapsible=icon]:hidden">
      <SidebarGroupLabel>Campaigns</SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu className="gap-px">
          {campaigns.slice(0, 8).map((c) => {
            const live = sys?.job?.campaign_id === c.id
            return (
              <SidebarMenuItem key={c.id}>
                <SidebarMenuButton
                  asChild
                  isActive={pathname.startsWith(`/campaigns/${c.id}`)}
                  className="h-7"
                >
                  <NavLink
                    to={`/campaigns/${c.id}`}
                    onClick={() => isMobile && setOpenMobile(false)}
                  >
                    <span
                      aria-hidden
                      className={cn(
                        "ml-0.5 size-1.5 shrink-0 rounded-[2px]",
                        live
                          ? "signal-pulse rounded-full bg-brand"
                          : "bg-foreground/25"
                      )}
                    />
                    <span className="truncate">{c.name}</span>
                    <span className="tabular ml-auto text-[11px] text-sidebar-foreground/55">
                      {num(c.stats.total)}
                    </span>
                  </NavLink>
                </SidebarMenuButton>
              </SidebarMenuItem>
            )
          })}
          {campaigns.length > 8 && (
            <SidebarMenuItem>
              <SidebarMenuButton
                asChild
                className="h-7 text-sidebar-foreground/60"
              >
                <Link to="/campaigns">All {campaigns.length} campaigns</Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          )}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  )
}

/** Daily cap as a segmented meter: each tick is a tenth of the cap. */
function TodayMeter() {
  const { data: sys } = useSystem()
  const sent = sys?.sent_today ?? 0
  const cap = sys?.daily_cap ?? 0
  const ratio = cap ? Math.min(1, sent / cap) : 0
  const cloud = sys?.environment === "cloud"
  const missing = sys?.checks.filter((c) => c.required && !c.ok).length ?? 0
  return (
    <div className="flex flex-col gap-3 px-2 pt-1 pb-1 group-data-[collapsible=icon]:hidden">
      <div className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between text-xs">
          <span className="text-sidebar-foreground/70">Sent today</span>
          <span className="tabular text-[11px] text-sidebar-foreground/60">
            <span className="text-sidebar-foreground">{num(sent)}</span> /{" "}
            {cap ? num(cap) : "—"}
          </span>
        </div>
        <div
          className="grid grid-cols-10 gap-[2px]"
          role="meter"
          aria-valuemin={0}
          aria-valuemax={cap}
          aria-valuenow={sent}
          aria-label="Submissions today against the daily cap"
        >
          {Array.from({ length: 10 }).map((_, i) => {
            const fill = Math.min(1, Math.max(0, ratio * 10 - i))
            return (
              <span
                key={i}
                className="h-1 overflow-hidden rounded-[1px] bg-sidebar-accent"
              >
                <span
                  className={cn(
                    "block h-full",
                    ratio >= 1 ? "bg-warning" : "bg-sidebar-foreground/70"
                  )}
                  style={{ width: `${fill * 100}%` }}
                />
              </span>
            )
          })}
        </div>
      </div>
      <Tooltip>
        <TooltipTrigger asChild>
          <Link
            to="/settings"
            className="flex items-center gap-2 rounded-md text-xs text-sidebar-foreground/70 hover:text-sidebar-foreground"
          >
            {cloud ? (
              <CloudIcon className="size-3.5" />
            ) : (
              <LaptopIcon className="size-3.5" />
            )}
            <span className="truncate">
              {cloud ? "Cloud / VPS" : "Local connection"}
            </span>
            {missing > 0 && (
              <span className="ml-auto flex shrink-0 items-center gap-1 whitespace-nowrap text-sidebar-foreground/80">
                <StatusGlyph glyph="pending" className="size-3 text-warning" />
                <span className="tabular">{missing}</span> to do
              </span>
            )}
          </Link>
        </TooltipTrigger>
        <TooltipContent side="right">
          {missing > 0
            ? `${missing} required setup item${missing > 1 ? "s" : ""} missing`
            : cloud
              ? "Cloud mode: proxy and 2captcha"
              : "Running on your own connection"}
        </TooltipContent>
      </Tooltip>
    </div>
  )
}

function AppSidebar() {
  return (
    <Sidebar collapsible="icon" variant="inset">
      <SidebarHeader className="pb-1">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              asChild
              className="h-10 hover:bg-transparent active:bg-transparent"
            >
              <Link to="/">
                <LogoMark className="size-6" />
                <span className="text-[14px] font-semibold tracking-[-0.015em] text-sidebar-accent-foreground">
                  Hit-Sniper
                </span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent className="gap-1">
        <NavGroup items={WORK_NAV} />
        <CampaignNav />
        <NavGroup items={CONTROL_NAV} label="Controls" />
      </SidebarContent>
      <SidebarFooter className="pt-2 pb-3">
        <TodayMeter />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}

function ThemeMenu() {
  const { theme, setTheme } = useTheme()
  const Icon =
    theme === "dark" ? MoonIcon : theme === "light" ? SunIcon : MonitorIcon
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Theme"
          className="text-muted-foreground"
        >
          <Icon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuGroup>
          <DropdownMenuItem onClick={() => setTheme("light")}>
            <SunIcon /> Light
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setTheme("dark")}>
            <MoonIcon /> Dark
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setTheme("system")}>
            <MonitorIcon /> System
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const SECTION: Record<string, string> = {
  campaigns: "Campaigns",
  live: "Live view",
  activity: "Activity",
  suppression: "Suppression list",
  settings: "Settings",
}
const CAMPAIGN_TAB: Record<string, string> = {
  leads: "Leads",
  review: "Review",
  emails: "Emails",
  activity: "Activity",
  settings: "Message & settings",
}

function Breadcrumbs() {
  const { pathname } = useLocation()
  const { data: campaigns } = useCampaigns()
  const parts = pathname.split("/").filter(Boolean)
  const crumbs: { label: string; to?: string }[] = [
    { label: "Overview", to: "/" },
  ]
  if (parts[0] && SECTION[parts[0]]) {
    crumbs.push({ label: SECTION[parts[0]], to: `/${parts[0]}` })
    if (parts[0] === "campaigns" && parts[1]) {
      const c = campaigns?.find((x) => x.id === Number(parts[1]))
      crumbs.push({
        label: c?.name ?? `#${parts[1]}`,
        to: `/campaigns/${parts[1]}`,
      })
      if (parts[2] && CAMPAIGN_TAB[parts[2]])
        crumbs.push({ label: CAMPAIGN_TAB[parts[2]] })
    }
  }
  const last = crumbs.length - 1
  return (
    <nav
      aria-label="Breadcrumb"
      className="flex min-w-0 items-center gap-1 text-[13px]"
    >
      {crumbs.map((c, i) => {
        const hideOnMobile = i < last - 1
        return (
          <Fragment key={i}>
            {i > 0 && (
              <ChevronRightIcon
                aria-hidden
                className={cn(
                  "size-3.5 shrink-0 text-muted-foreground/50",
                  i < last && "max-sm:hidden"
                )}
              />
            )}
            {i === last || !c.to ? (
              <span
                aria-current={i === last ? "page" : undefined}
                className="truncate font-medium text-foreground"
              >
                {c.label}
              </span>
            ) : (
              <Link
                to={c.to}
                className={cn(
                  "truncate text-muted-foreground hover:text-foreground",
                  hideOnMobile && "max-sm:hidden"
                )}
              >
                {c.label}
              </Link>
            )}
          </Fragment>
        )
      })}
    </nav>
  )
}

/** The active leg: what is running right now, always one glance away. */
function RunTicker() {
  const { data: sys } = useSystem()
  const job = sys?.job
  if (!job) return null
  const p = job.progress
  const pct = p && p.total > 0 ? Math.min(100, (p.done / p.total) * 100) : 0
  return (
    <Link
      to="/live"
      className="group relative flex h-7 min-w-0 items-center gap-2 overflow-hidden rounded-md border border-brand/30 bg-brand/[0.06] pr-2 pl-2.5 text-xs shadow-edge transition-colors hover:border-brand/55 hover:bg-brand/[0.1]"
    >
      <span className="size-1.5 shrink-0 signal-pulse rounded-full bg-brand" />
      <span className="shrink-0 font-medium text-foreground">
        {JOB_KIND[job.kind]}
      </span>
      {job.campaign_name && (
        <span className="truncate text-muted-foreground max-md:hidden">
          {job.campaign_name}
        </span>
      )}
      {p && p.total > 0 && (
        <span className="tabular shrink-0 text-[11px] text-muted-foreground">
          {num(p.done)}/{num(p.total)}
        </span>
      )}
      <MonitorPlayIcon className="size-3.5 shrink-0 text-muted-foreground group-hover:text-foreground" />
      {pct > 0 && (
        <span
          aria-hidden
          className="absolute bottom-0 left-0 h-px bg-brand transition-[width] duration-500"
          style={{ width: `${pct}%` }}
        />
      )}
    </Link>
  )
}

function SearchButton({ onOpen }: { onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label="Jump to (Ctrl+K)"
      className="flex h-7 items-center gap-2 rounded-md border bg-well/60 pr-1 pl-2 text-xs text-muted-foreground shadow-edge transition-colors hover:border-border-strong hover:text-foreground max-sm:w-7 max-sm:justify-center max-sm:px-0"
    >
      <SearchIcon className="size-3.5" />
      <span className="max-sm:hidden">Jump to…</span>
      <span className="ml-3 flex gap-0.5 max-sm:hidden">
        <kbd className="keycap">{MOD_KEY}</kbd>
        <kbd className="keycap">K</kbd>
      </span>
    </button>
  )
}

function TopBar({ onSearch }: { onSearch: () => void }) {
  const { data: sys } = useSystem()
  return (
    <header className="sticky top-0 z-20 flex h-12 shrink-0 items-center gap-2 border-b bg-background/85 px-3 backdrop-blur-md backdrop-saturate-150 md:rounded-t-xl md:px-4">
      <SidebarTrigger className="-ml-1 text-muted-foreground" />
      <span aria-hidden className="h-4 w-px bg-border" />
      <Breadcrumbs />
      <div className="ml-auto flex min-w-0 items-center gap-1.5">
        <RunTicker />
        <SearchButton onOpen={onSearch} />
        <ThemeMenu />
        {sys?.auth && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Log out"
            className="text-muted-foreground"
            onClick={() =>
              api.post("/auth/logout").then(() => window.location.reload())
            }
          >
            <LogOutIcon />
          </Button>
        )}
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
        <main className="mx-auto flex w-full max-w-[90rem] min-w-0 flex-1 flex-col gap-6 px-4 pt-6 pb-10 md:px-8 md:pt-7">
          <Outlet />
        </main>
      </SidebarInset>
      <JobDock />
      <CommandMenu open={cmd.open} onOpenChange={cmd.setOpen} />
    </SidebarProvider>
  )
}
