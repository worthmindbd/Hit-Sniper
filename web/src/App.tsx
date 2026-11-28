import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query"
import { useEffect, useState } from "react"
import { BrowserRouter, Route, Routes } from "react-router"

import { AppShell } from "@/components/app-shell"
import { Toaster } from "@/components/ui/sonner"
import { Spinner } from "@/components/ui/spinner"
import { TooltipProvider } from "@/components/ui/tooltip"
import { api } from "@/lib/api"
import { ActivityPage } from "@/pages/activity"
import { CampaignRoute } from "@/pages/campaign"
import { CampaignsPage } from "@/pages/campaigns"
import { DashboardPage } from "@/pages/dashboard"
import { LivePage } from "@/pages/live"
import { LoginPage } from "@/pages/login"
import { NotFoundPage } from "@/pages/not-found"
import { SettingsPage } from "@/pages/settings"
import { SuppressionPage } from "@/pages/suppression"

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 5_000, refetchOnWindowFocus: true, retry: 1 },
  },
})

function AuthGate({ children }: { children: React.ReactNode }) {
  const [kicked, setKicked] = useState(false)
  const { data, isLoading, refetch } = useQuery({
    queryKey: ["auth"],
    queryFn: () =>
      api.get<{ required: boolean; authenticated: boolean }>("/auth/status"),
  })
  useEffect(() => {
    const onUnauthorized = () => setKicked(true)
    window.addEventListener("hs:unauthorized", onUnauthorized)
    return () => window.removeEventListener("hs:unauthorized", onUnauthorized)
  }, [])

  if (isLoading) {
    return (
      <div className="flex min-h-svh items-center justify-center">
        <Spinner className="size-6 text-muted-foreground" />
      </div>
    )
  }
  if (kicked || (data?.required && !data.authenticated)) {
    return (
      <LoginPage
        onSuccess={() => {
          setKicked(false)
          refetch()
          queryClient.invalidateQueries()
        }}
      />
    )
  }
  return <>{children}</>
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delayDuration={300}>
        <AuthGate>
          <BrowserRouter>
            <Routes>
              <Route element={<AppShell />}>
                <Route index element={<DashboardPage />} />
                <Route path="campaigns" element={<CampaignsPage />} />
                <Route path="campaigns/:id/:tab?" element={<CampaignRoute />} />
                <Route path="live" element={<LivePage />} />
                <Route path="activity" element={<ActivityPage />} />
                <Route path="suppression" element={<SuppressionPage />} />
                <Route path="settings/:section?" element={<SettingsPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Routes>
          </BrowserRouter>
        </AuthGate>
        <Toaster position="top-right" richColors={false} closeButton />
      </TooltipProvider>
    </QueryClientProvider>
  )
}

export default App
