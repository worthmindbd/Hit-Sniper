// Typed client for the Hit-Sniper API.

export type LeadStatus =
  | "pending"
  | "ready"
  | "email_only"
  | "skipped"
  | "error"
  | "sent"
  | "sent_unconfirmed"
  | "failed"

export type EmailEntry = {
  email: string
  type: "mailto" | "text" | "cloudflare"
  found_on: string
  valid?: boolean | null
}

export type Lead = {
  id: number
  campaign_id: number
  row_num: number
  domain: string | null
  url: string | null
  company: string
  first_name: string
  country: string
  data: Record<string, string>
  status: LeadStatus
  reason: string
  reason_text?: string
  detail: string
  contact_url: string
  has_form: boolean
  emails: EmailEntry[]
  site_summary?: string
  subject: string
  message?: string
  approved: boolean
  captcha: string
  captcha_cost: number
  screenshot_filled?: boolean | string
  screenshot_after?: boolean | string
  attempts: number
  sent_at: string | null
  replied_at: string | null
  reply_from?: string
  reply_subject?: string
  reply_snippet?: string
  opted_out: boolean
  updated_at: string
  logs?: {
    id: number
    ts: string
    level: LogLevel
    message: string
    kind: JobKind
  }[]
}

export type Stats = {
  total: number
  by_status: Record<LeadStatus, number>
  forms_found: number
  with_email: number
  emails: number
  replied: number
  opted_out: number
  approved_ready: number
  captcha_spend: number
  sent: number
  processed: number
  reply_rate: number
}

export type MessageCfg = {
  mode: "ai" | "template"
  persona: string
  offer: string
  instructions: string
  max_words: number
  signature: string
  template_subject: string
  template_body: string
  generate_for_email_leads: boolean
  require_approval: boolean
}

export type Columns = {
  website: string
  company: string
  first_name: string
  country: string
}
export type CampaignSettings = { message: MessageCfg; columns: Columns }

export type Activity = { date: string; sent: number; replied: number }
export type Reason = { reason: string; label: string; count: number }

export type Campaign = {
  id: number
  name: string
  created_at: string
  updated_at: string
  settings: CampaignSettings
  stats: Stats
  skip_reasons?: Reason[]
  fail_reasons?: Reason[]
  activity?: Activity[]
  csv_columns?: string[]
}

export type JobKind = "prepare" | "send" | "dry_run" | "check_replies"
export type JobStatus =
  "running" | "completed" | "stopped" | "failed" | "interrupted"
export type LogLevel = "info" | "success" | "warn" | "error" | "skip" | "action"

export type LogEntry = {
  id: number
  ts: string
  level: LogLevel
  domain: string
  lead_id: number | null
  message: string
}

export type Progress = { done: number; total: number; [k: string]: number }

export type Job = {
  id: number
  campaign_id: number | null
  campaign_name: string | null
  kind: JobKind
  status: JobStatus
  params: Record<string, unknown>
  stats: Partial<Progress>
  error: string
  started_at: string
  finished_at: string | null
  progress?: Progress
  logs?: LogEntry[]
}

export type Check = {
  key: string
  label: string
  ok: boolean
  required: boolean
  hint: string
}

export type System = {
  version: string
  environment: "local" | "cloud"
  checks: Check[]
  job: Job | null
  data_dir: string
  auth: boolean
  sent_today: number
  daily_cap: number
}

export type Dashboard = {
  stats: Stats
  activity: Activity[]
  campaigns: { id: number; name: string; created_at: string; stats: Stats }[]
  jobs: Job[]
  recent_leads: RecentLead[]
}

export type RecentLead = Pick<
  Lead,
  | "id"
  | "campaign_id"
  | "domain"
  | "url"
  | "company"
  | "status"
  | "reason"
  | "has_form"
  | "emails"
  | "approved"
  | "sent_at"
  | "replied_at"
  | "opted_out"
  | "updated_at"
> & { campaign_name: string }

export type SecretInfo = {
  set: boolean
  source: "settings" | "env" | null
  hint: string
  env: string
}

export type Settings = {
  environment: "local" | "cloud"
  sender: {
    first_name: string
    last_name: string
    email: string
    phone: string
    company: string
    website: string
    job_title: string
    city: string
    country: string
  }
  gemini: { api_key: string; model: string; temperature: number }
  captcha: {
    mode: "off" | "manual" | "2captcha"
    api_key: string
    max_spend_usd: number
    timeout_seconds: number
    manual_wait_seconds: number
  }
  proxy: {
    enabled: boolean
    server: string
    username: string
    password: string
    default_country: string
  }
  browser: {
    headless: boolean
    concurrency: number
    page_timeout_seconds: number
    delay_min_seconds: number
    delay_max_seconds: number
    max_pages_per_site: number
    screenshots: boolean
  }
  limits: {
    max_submissions_per_run: number
    daily_cap: number
    domain_cooldown_days: number
  }
  compliance: { skip_no_solicitation: boolean; auto_suppress_opt_outs: boolean }
  tracking: { plus_addressing: boolean; utm: boolean }
  imap: {
    enabled: boolean
    host: string
    port: number
    username: string
    password: string
    folder: string
  }
  _secrets: Record<string, SecretInfo>
}

export type UploadPreview = {
  upload_id: string
  filename: string
  headers: string[]
  detected: Record<keyof Columns, string | null>
  sample: Record<string, string>[]
  row_count: number
}

export type SuppressionEntry = {
  value: string
  source: string
  note: string
  added_at: string
}
export type EmailRow = EmailEntry & {
  lead_id: number
  domain: string
  company: string
  status: LeadStatus
  has_form: boolean
  replied: boolean
}

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function request<T>(
  method: string,
  path: string,
  body?: unknown
): Promise<T> {
  const init: RequestInit = { method, credentials: "same-origin", headers: {} }
  if (body instanceof FormData) {
    init.body = body
  } else if (body !== undefined) {
    init.body = JSON.stringify(body)
    init.headers = { "Content-Type": "application/json" }
  }
  const res = await fetch(`/api${path}`, init)
  if (!res.ok) {
    let message = res.statusText
    try {
      const data = await res.json()
      message =
        typeof data.detail === "string"
          ? data.detail
          : JSON.stringify(data.detail)
    } catch {
      /* not JSON */
    }
    if (res.status === 401 && !path.startsWith("/auth")) {
      window.dispatchEvent(new Event("hs:unauthorized"))
    }
    throw new ApiError(res.status, message)
  }
  return res.json() as Promise<T>
}

export const api = {
  get: <T>(path: string) => request<T>("GET", path),
  post: <T>(path: string, body?: unknown) =>
    request<T>("POST", path, body ?? {}),
  put: <T>(path: string, body: unknown) => request<T>("PUT", path, body),
  patch: <T>(path: string, body: unknown) => request<T>("PATCH", path, body),
  del: <T>(path: string) => request<T>("DELETE", path),
}

export type LiveSlot = {
  index: number
  state: "idle" | "working"
  lead_id: number | null
  domain: string
  url: string
  stage: string
  started_at: number | null
  result: string
  result_level: LogLevel | ""
  done: number
  frame_id: number
  has_frame: boolean
}

export type LiveStatus = {
  job_id: number | null
  headless: boolean
  running: boolean
  slots: LiveSlot[]
}

export type Resources = {
  specs: {
    cpu_model: string
    cores_physical: number
    cores_logical: number
    ram_total_gb: number
    ram_available_gb: number
    os: string
  }
  usage: {
    cpu_percent: number
    ram_percent: number
    ram_used_gb: number
    ram_total_gb: number
    browser_ram_gb: number
    browser_processes: number
  }
  recommendation: {
    recommended: number
    max: number
    by_ram: number
    limit: "memory" | "CPU"
    reason: string
  }
  concurrency: number
  headless: boolean
}
