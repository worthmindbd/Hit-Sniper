import type { JobKind, JobStatus, LeadStatus } from "@/lib/api"

export type Tone =
  "neutral" | "brand" | "success" | "warning" | "danger" | "info" | "violet"

export const LEAD_STATUS: Record<
  LeadStatus,
  { label: string; tone: Tone; description: string }
> = {
  pending: {
    label: "Pending",
    tone: "neutral",
    description: "Not visited yet",
  },
  ready: {
    label: "Ready",
    tone: "info",
    description: "Form found, message written",
  },
  email_only: {
    label: "Email only",
    tone: "violet",
    description: "No form, email collected",
  },
  sent: {
    label: "Sent",
    tone: "success",
    description: "Submitted and confirmed",
  },
  sent_unconfirmed: {
    label: "Unconfirmed",
    tone: "warning",
    description: "Submitted, no confirmation seen",
  },
  failed: { label: "Failed", tone: "danger", description: "Submission failed" },
  skipped: {
    label: "Skipped",
    tone: "neutral",
    description: "Nothing usable or excluded",
  },
  error: {
    label: "Error",
    tone: "danger",
    description: "Visit failed unexpectedly",
  },
}

export const STATUS_ORDER: LeadStatus[] = [
  "pending",
  "ready",
  "email_only",
  "sent",
  "sent_unconfirmed",
  "failed",
  "skipped",
  "error",
]

export const TONE_CLASS: Record<Tone, string> = {
  neutral: "bg-muted text-muted-foreground",
  brand: "bg-brand/10 text-brand",
  success: "bg-success/10 text-success",
  warning: "bg-warning/12 text-warning",
  danger: "bg-destructive/10 text-destructive",
  info: "bg-info/10 text-info",
  violet: "bg-violet/10 text-violet",
}

export const TONE_TEXT: Record<Tone, string> = {
  neutral: "text-muted-foreground",
  brand: "text-brand",
  success: "text-success",
  warning: "text-warning",
  danger: "text-destructive",
  info: "text-info",
  violet: "text-violet",
}

export const TONE_DOT: Record<Tone, string> = {
  neutral: "bg-muted-foreground/50",
  brand: "bg-brand",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-destructive",
  info: "bg-info",
  violet: "bg-violet",
}

export const TONE_FILL: Record<Tone, string> = {
  neutral: "bg-muted-foreground/35",
  brand: "bg-brand",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-destructive",
  info: "bg-info",
  violet: "bg-violet",
}

export const JOB_KIND: Record<JobKind, string> = {
  prepare: "Prepare",
  send: "Send",
  dry_run: "Dry run",
  check_replies: "Check replies",
}

export const JOB_STATUS: Record<JobStatus, { label: string; tone: Tone }> = {
  running: { label: "Running", tone: "info" },
  completed: { label: "Completed", tone: "success" },
  stopped: { label: "Stopped", tone: "warning" },
  failed: { label: "Failed", tone: "danger" },
  interrupted: { label: "Interrupted", tone: "warning" },
}

export const REASONS: Record<string, string> = {
  no_form_no_email: "No contact form or email found",
  unreachable: "Website didn't load",
  blocked: "Blocked by bot protection",
  no_solicitation: "Site says no solicitations",
  suppressed: "On suppression list",
  recently_contacted: "Contacted recently",
  duplicate_in_csv: "Duplicate domain in CSV",
  invalid_url: "Missing or invalid website",
  not_approved: "Rejected in review",
  form_not_found: "Form disappeared",
  no_message_field: "Form has no message field",
  unknown_required_fields: "Couldn't fill required fields",
  captcha_required: "Captcha needs solving",
  captcha_failed: "Captcha solving failed",
  captcha_timeout: "Captcha not solved in time",
  captcha_budget: "Captcha budget used up",
  submit_failed: "Submission rejected",
  llm_error: "Message generation failed",
  template_error: "Template placeholder missing or empty",
  exception: "Unexpected error",
}
