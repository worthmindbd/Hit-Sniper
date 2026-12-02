import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import {
  api,
  type Campaign,
  type CampaignSettings,
  type Dashboard,
  type EmailRow,
  type Job,
  type JobKind,
  type Lead,
  type LiveStatus,
  type Resources,
  type Settings,
  type SuppressionEntry,
  type System,
} from "@/lib/api"

export const keys = {
  system: ["system"] as const,
  dashboard: ["dashboard"] as const,
  settings: ["settings"] as const,
  campaigns: ["campaigns"] as const,
  campaign: (id: number) => ["campaign", id] as const,
  leads: (id: number, params: object) => ["leads", id, params] as const,
  lead: (id: number) => ["lead", id] as const,
  review: (id: number) => ["review", id] as const,
  emails: (id: number, q: string) => ["emails", id, q] as const,
  jobs: (cid?: number) => ["jobs", cid ?? "all"] as const,
  job: (id: number) => ["job", id] as const,
  suppression: ["suppression"] as const,
}

export function useSystem() {
  return useQuery({
    queryKey: keys.system,
    queryFn: () => api.get<System>("/system"),
    refetchInterval: (q) => (q.state.data?.job ? 2000 : 5000),
  })
}

export function useDashboard() {
  const { data: sys } = useSystem()
  return useQuery({
    queryKey: keys.dashboard,
    queryFn: () => api.get<Dashboard>("/dashboard"),
    refetchInterval: sys?.job ? 3000 : false,
  })
}

export function useSettings() {
  return useQuery({
    queryKey: keys.settings,
    queryFn: () => api.get<Settings>("/settings"),
  })
}

export function useSaveSettings() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: Partial<Record<keyof Settings, unknown>>) =>
      api.put<Settings>("/settings", body),
    onSuccess: (data) => {
      qc.setQueryData(keys.settings, data)
      qc.invalidateQueries({ queryKey: keys.system })
      qc.invalidateQueries({ queryKey: ["resources"] })
      toast.success("Settings saved")
    },
    onError: (e: Error) =>
      toast.error("Couldn't save settings", { description: e.message }),
  })
}

export function useCampaigns() {
  const { data: sys } = useSystem()
  return useQuery({
    queryKey: keys.campaigns,
    queryFn: () => api.get<Campaign[]>("/campaigns"),
    refetchInterval: sys?.job ? 3000 : false,
  })
}

export function useCampaign(id: number) {
  const { data: sys } = useSystem()
  const live = sys?.job?.campaign_id === id
  return useQuery({
    queryKey: keys.campaign(id),
    queryFn: () => api.get<Campaign>(`/campaigns/${id}`),
    refetchInterval: live ? 2500 : false,
  })
}

export function useCreateCampaign() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: { name: string; copy_from?: number | null }) =>
      api.post<Campaign>("/campaigns", body),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.campaigns }),
    onError: (e: Error) =>
      toast.error("Couldn't create campaign", { description: e.message }),
  })
}

export function useUpdateCampaign(id: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: { name?: string; settings?: CampaignSettings }) =>
      api.patch<Campaign>(`/campaigns/${id}`, body),
    onSuccess: (data) => {
      qc.setQueryData(keys.campaign(id), (old: Campaign | undefined) => ({
        ...old,
        ...data,
      }))
      qc.invalidateQueries({ queryKey: keys.campaigns })
    },
    onError: (e: Error) =>
      toast.error("Couldn't save campaign", { description: e.message }),
  })
}

export function useDeleteCampaign() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => api.del(`/campaigns/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: keys.campaigns })
      qc.invalidateQueries({ queryKey: keys.dashboard })
    },
    onError: (e: Error) =>
      toast.error("Couldn't delete campaign", { description: e.message }),
  })
}

export type LeadQuery = {
  status: string
  q: string
  page: number
  page_size: number
  replied?: boolean
}

export function useLeads(cid: number, params: LeadQuery) {
  const { data: sys } = useSystem()
  const live = sys?.job?.campaign_id === cid
  const qs = new URLSearchParams({
    status: params.status,
    q: params.q,
    page: String(params.page),
    page_size: String(params.page_size),
    ...(params.replied !== undefined
      ? { replied: String(params.replied) }
      : {}),
  })
  return useQuery({
    queryKey: keys.leads(cid, params),
    queryFn: () =>
      api.get<{ items: Lead[]; total: number }>(
        `/campaigns/${cid}/leads?${qs}`
      ),
    placeholderData: (prev) => prev,
    refetchInterval: live ? 3000 : false,
  })
}

export function useLead(id: number | null) {
  return useQuery({
    queryKey: keys.lead(id ?? 0),
    queryFn: () => api.get<Lead>(`/leads/${id}`),
    enabled: id !== null,
  })
}

export function useReview(cid: number) {
  return useQuery({
    queryKey: keys.review(cid),
    queryFn: () => api.get<Lead[]>(`/campaigns/${cid}/review`),
  })
}

export function useEmails(cid: number, q: string) {
  return useQuery({
    queryKey: keys.emails(cid, q),
    queryFn: () =>
      api.get<EmailRow[]>(
        `/campaigns/${cid}/emails?q=${encodeURIComponent(q)}`
      ),
    placeholderData: (prev) => prev,
  })
}

function invalidateLeads(qc: ReturnType<typeof useQueryClient>) {
  for (const key of [
    "leads",
    "lead",
    "review",
    "campaign",
    "campaigns",
    "dashboard",
    "emails",
  ]) {
    qc.invalidateQueries({ queryKey: [key] })
  }
}

export function useLeadMutations() {
  const qc = useQueryClient()
  const update = useMutation({
    mutationFn: ({
      id,
      ...body
    }: {
      id: number
      subject?: string
      message?: string
      approved?: boolean
    }) => api.patch<Lead>(`/leads/${id}`, body),
    onSuccess: (data) => {
      qc.setQueryData(keys.lead(data.id), data)
      invalidateLeads(qc)
    },
    onError: (e: Error) =>
      toast.error("Couldn't save", { description: e.message }),
  })
  const action = useMutation({
    mutationFn: ({ id, action }: { id: number; action: string }) =>
      api.post<Lead>(`/leads/${id}/action`, { action }),
    onSuccess: (data) => {
      qc.setQueryData(keys.lead(data.id), data)
      invalidateLeads(qc)
    },
    onError: (e: Error) =>
      toast.error("Action failed", { description: e.message }),
  })
  const bulk = useMutation({
    mutationFn: ({
      cid,
      ...body
    }: {
      cid: number
      action: string
      ids?: number[]
      all_ready?: boolean
    }) => api.post<{ updated: number }>(`/campaigns/${cid}/leads/bulk`, body),
    onSuccess: () => invalidateLeads(qc),
    onError: (e: Error) =>
      toast.error("Action failed", { description: e.message }),
  })
  return { update, action, bulk }
}

export type StartJob = {
  kind: JobKind
  limit?: number | null
  retry?: boolean
  retry_failed?: boolean
  lead_ids?: number[]
}

export function useStartJob(cid: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: StartJob) =>
      api.post<Job>(`/campaigns/${cid}/jobs`, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: keys.system })
      qc.invalidateQueries({ queryKey: ["jobs"] })
    },
    onError: (e: Error) =>
      toast.error("Couldn't start", { description: e.message }),
  })
}

export function useCheckReplies() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => api.post<Job>("/replies/check"),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: keys.system })
      toast.info("Checking your inbox for replies…")
    },
    onError: (e: Error) =>
      toast.error("Couldn't check replies", { description: e.message }),
  })
}

export function useStopJob() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => api.post(`/jobs/${id}/stop`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: keys.system })
      toast.info("Stopping after the sites in progress finish…")
    },
  })
}

export function useJobs(cid?: number) {
  const { data: sys } = useSystem()
  return useQuery({
    queryKey: keys.jobs(cid),
    queryFn: () => api.get<Job[]>(`/jobs${cid ? `?campaign_id=${cid}` : ""}`),
    refetchInterval: sys?.job ? 3000 : false,
  })
}

export function useSuppression() {
  return useQuery({
    queryKey: keys.suppression,
    queryFn: () => api.get<SuppressionEntry[]>("/suppression"),
  })
}

export function useLive() {
  const { data: sys } = useSystem()
  return useQuery({
    queryKey: ["live"],
    queryFn: () => api.get<LiveStatus>("/live"),
    refetchInterval: sys?.job ? 1000 : 2000,
  })
}

export function useResources(live = false) {
  return useQuery({
    queryKey: ["resources"],
    queryFn: () => api.get<Resources>("/system/resources"),
    refetchInterval: live ? 2000 : 10000,
  })
}
