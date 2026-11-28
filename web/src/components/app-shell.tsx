import {
  ActivityIcon,
  CloudIcon,
  FolderKanbanIcon,
  HouseIcon,
  LaptopIcon,
  LogOutIcon,
  MonitorPlayIcon,
  MonitorIcon,
  MoonIcon,
  ShieldBanIcon,
  SlidersHorizontalIcon,
  SunIcon,
} from "lucide-react"
import { Link, NavLink, Outlet, useLocation } from "react-router"

import { JobDock } from "@/components/job-dock"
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
import { Separator } from "@/components/ui/separator"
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
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
} from "@/components/ui/sidebar"
import { Spinner } from "@/components/ui/spinner"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { useCampaigns, useSystem } from "@/hooks/queries"
import { api } from "@/lib/api"
import { JOB_KIND } from "@/lib/status"
import { cn } from "@/lib/utils"

const NAV = [
  { to: "/", label: "Overview", icon: HouseIcon, end: true },
  { to: "/campaigns", label: "Campaigns", icon: FolderKanbanIcon },
  { to: "/live", label: "Live view", icon: MonitorPlayIcon },
  { to: "/activity", label: "Activity", icon: ActivityIcon },
  { to: "/suppression", label: "Suppression list", icon: ShieldBanIcon },
  { to: "/settings", label: "Settings", icon: SlidersHorizontalIcon },
]

function AppSidebar() {
  const { pathname } = useLocation()
  const { data: campaigns } = useCampaigns()
  const { data: sys } = useSystem()

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              asChild
              className="hover:bg-transparent"
            >
              <Link to="/">
                <span className="flex size-8 shrink-0">
                  <LogoMark className="size-8" />
                </span>
                <div className="flex min-w-0 flex-col leading-tight">
                  <span className="font-heading text-[15px] font-semibold tracking-tight">
                    Hit-Sniper
                  </span>
                  <span className="truncate text-xs text-muted-foreground">
                    Contact-form outreach
                  </span>
                </div>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {NAV.map((item) => {
                const active = item.end
                  ? pathname === item.to
                  : pathname.startsWith(item.to)
                return (
                  <SidebarMenuItem key={item.to}>
                    <SidebarMenuButton
                      asChild
                      isActive={active}
                      tooltip={item.label}
                    >
                      <NavLink to={item.to} end={item.end}>
                        <item.icon />
                        <span>{item.label}</span>
                      </NavLink>
                    </SidebarMenuButton>
                    {item.to === "/live" && sys?.job && (
                      <SidebarMenuBadge>
                        <Spinner className="size-3.5 text-brand" />
                      </SidebarMenuBadge>
                    )}
                    {item.to === "/campaigns" &&
                      campaigns &&
                      campaigns.length > 0 && (
                        <SidebarMenuSub>
                          {campaigns.slice(0, 6).map((c) => (
                            <SidebarMenuSubItem key={c.id}>
                              <SidebarMenuSubButton
                                asChild
                                isActive={pathname.startsWith(
                                  `/campaigns/${c.id}`
                                )}
                              >
                                <NavLink to={`/campaigns/${c.id}`}>
                                  <span className="truncate">{c.name}</span>
                                  {sys?.job?.campaign_id === c.id && (
                                    <span className="ml-auto size-1.5 shrink-0 animate-pulse rounded-full bg-brand" />
                                  )}
                                </NavLink>
                              </SidebarMenuSubButton>
                            </SidebarMenuSubItem>
                          ))}
                        </SidebarMenuSub>
                      )}
                  </SidebarMenuItem>
                )
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <SidebarGroup className="p-0 group-data-[collapsible=icon]:hidden">
          <SidebarGroupLabel>Today</SidebarGroupLabel>
          <div className="flex flex-col gap-1.5 px-2 pb-1">
            <div className="tabular flex items-baseline justify-between text-xs text-muted-foreground">
              <span>Submissions</span>
              <span>
                <span className="font-medium text-foreground">
                  {sys?.sent_today ?? 0}
                </span>{" "}
                / {sys?.daily_cap ?? "—"}
              </span>
            </div>
            <div className="h-1 overflow-hidden rounded-full bg-sidebar-accent">
              <div
                className="h-full rounded-full bg-brand transition-[width]"
                style={{
                  width: `${sys ? Math.min(100, (sys.sent_today / sys.daily_cap) * 100) : 0}%`,
                }}
              />
            </div>
          </div>
        </SidebarGroup>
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
        <Button variant="ghost" size="icon-sm" aria-label="Theme">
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

function TopBar() {
  const { data: sys } = useSystem()
  const cloud = sys?.environment === "cloud"
  const missing = sys?.checks.filter((c) => c.required && !c.ok).length ?? 0
  return (
    <header className="sticky top-0 z-20 flex h-12 shrink-0 items-center gap-2 border-b bg-background/85 px-3 backdrop-blur supports-backdrop-filter:bg-background/70 md:px-4">
      <SidebarTrigger className="-ml-1" />
      <Separator
        orientation="vertical"
        className="mr-1 data-[orientation=vertical]:h-4"
      />
      {sys?.job && (
        <Link
          to={
            sys.job.campaign_id
              ? `/campaigns/${sys.job.campaign_id}`
              : "/activity"
          }
          className="flex min-w-0 items-center gap-2 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-muted"
        >
          <Spinner className="size-3.5 text-brand" />
          <span className="truncate">
            {JOB_KIND[sys.job.kind]} running
            {sys.job.campaign_name && ` · ${sys.job.campaign_name}`}
          </span>
        </Link>
      )}
      <div className="ml-auto flex items-center gap-1">
        <Tooltip>
          <TooltipTrigger asChild>
            <Link
              to="/settings"
              className={cn(
                "flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium hover:bg-muted",
                missing ? "text-warning" : "text-muted-foreground"
              )}
            >
              {cloud ? (
                <CloudIcon className="size-3.5" />
              ) : (
                <LaptopIcon className="size-3.5" />
              )}
              {cloud ? "Cloud / VPS" : "Local"}
              {missing > 0 && (
                <span className="size-1.5 rounded-full bg-warning" />
              )}
            </Link>
          </TooltipTrigger>
          <TooltipContent>
            {missing > 0
              ? `${missing} required setup item${missing > 1 ? "s" : ""} missing`
              : cloud
                ? "Running in cloud mode: proxy + 2captcha"
                : "Running on your own connection"}
          </TooltipContent>
        </Tooltip>
        <ThemeMenu />
        {sys?.auth && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Log out"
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
  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="min-w-0">
        <TopBar />
        <main className="mx-auto flex w-full max-w-7xl min-w-0 flex-1 flex-col gap-6 px-4 py-6 md:px-8 md:py-8">
          <Outlet />
        </main>
      </SidebarInset>
      <JobDock />
    </SidebarProvider>
  )
}
