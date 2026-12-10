import {
  BotIcon,
  CheckCircle2Icon,
  CloudIcon,
  GaugeIcon,
  GlobeLockIcon,
  InboxIcon,
  LaptopIcon,
  MonitorIcon,
  PlugZapIcon,
  SaveIcon,
  ShieldCheckIcon,
  SparklesIcon,
  UserIcon,
  XCircleIcon,
  type LucideIcon,
} from "lucide-react"
import { useState } from "react"
import { useNavigate, useParams } from "react-router"

import { PageHeader } from "@/components/page-header"
import { StatusGlyph } from "@/components/status-badge"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldSeparator,
  FieldTitle,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  useCheckReplies,
  useResources,
  useSaveSettings,
  useSettings,
  useSystem,
} from "@/hooks/queries"
import { api, type Settings } from "@/lib/api"
import { cn } from "@/lib/utils"

type SectionKey =
  "general" | "ai" | "captcha" | "proxy" | "browser" | "limits" | "tracking"
const SECTIONS: {
  key: SectionKey
  label: string
  icon: LucideIcon
  saves: (keyof Settings)[]
}[] = [
  {
    key: "general",
    label: "Environment & sender",
    icon: UserIcon,
    saves: ["environment", "sender"],
  },
  { key: "ai", label: "AI (Gemini)", icon: SparklesIcon, saves: ["gemini"] },
  {
    key: "captcha",
    label: "Captcha",
    icon: ShieldCheckIcon,
    saves: ["captcha"],
  },
  { key: "proxy", label: "Proxy", icon: GlobeLockIcon, saves: ["proxy"] },
  { key: "browser", label: "Browser", icon: MonitorIcon, saves: ["browser"] },
  {
    key: "limits",
    label: "Limits & safety",
    icon: GaugeIcon,
    saves: ["limits", "compliance"],
  },
  {
    key: "tracking",
    label: "Reply tracking",
    icon: InboxIcon,
    saves: ["tracking", "imap"],
  },
]

type Draft = Settings
type Setter = <S extends keyof Draft>(
  section: S,
  patch: Partial<Draft[S]> | Draft[S]
) => void

function SecretInput({
  id,
  value,
  info,
  onChange,
  placeholder,
}: {
  id: string
  value: string
  info?: Settings["_secrets"][string]
  onChange: (v: string) => void
  placeholder?: string
}) {
  const saved = info?.set && value === ""
  const ph = saved
    ? info?.source === "env"
      ? `Using ${info.env} from .env`
      : `Saved (${info?.hint}) — type to replace`
    : placeholder
  return (
    <InputGroup>
      <InputGroupInput
        id={id}
        type="password"
        autoComplete="off"
        value={value === "__clear__" ? "" : value}
        placeholder={
          value === "__clear__" ? "Will be removed when you save" : ph
        }
        onChange={(e) => onChange(e.target.value)}
      />
      {info?.source === "settings" && value === "" && (
        <InputGroupAddon align="inline-end">
          <InputGroupButton size="xs" onClick={() => onChange("__clear__")}>
            Remove
          </InputGroupButton>
        </InputGroupAddon>
      )}
      {saved && (
        <InputGroupAddon align="inline-start">
          <CheckCircle2Icon className="text-success" />
        </InputGroupAddon>
      )}
    </InputGroup>
  )
}

function Toggle({
  title,
  description,
  checked,
  onChange,
}: {
  title: string
  description?: React.ReactNode
  checked: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <Field orientation="horizontal">
      <FieldContent>
        <FieldTitle>{title}</FieldTitle>
        {description && <FieldDescription>{description}</FieldDescription>}
      </FieldContent>
      <Switch checked={checked} onCheckedChange={onChange} />
    </Field>
  )
}

function NumberInput({
  id,
  value,
  onChange,
  min,
  max,
  step,
}: {
  id: string
  value: number
  onChange: (v: number) => void
  min?: number
  max?: number
  step?: number
}) {
  const [editing, setEditing] = useState<string | null>(null)
  return (
    <Input
      id={id}
      type="number"
      min={min}
      max={max}
      step={step}
      value={editing ?? String(value)}
      onFocus={() => setEditing(String(value))}
      onBlur={() => setEditing(null)}
      onChange={(e) => {
        const raw = e.target.value
        setEditing(raw)
        if (raw !== "") {
          const n = Number(raw)
          if (Number.isFinite(n)) onChange(n)
        }
      }}
    />
  )
}

function NumberField({
  id,
  label,
  value,
  onChange,
  description,
  min,
  max,
  step,
}: {
  id: string
  label: string
  value: number
  onChange: (v: number) => void
  description?: string
  min?: number
  max?: number
  step?: number
}) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <NumberInput
        id={id}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={onChange}
      />
      {description && <FieldDescription>{description}</FieldDescription>}
    </Field>
  )
}

function TextField({
  id,
  label,
  value,
  onChange,
  placeholder,
  description,
  type = "text",
}: {
  id: string
  label: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  description?: React.ReactNode
  type?: string
}) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        id={id}
        type={type}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
      {description && <FieldDescription>{description}</FieldDescription>}
    </Field>
  )
}

function TestButton({
  what,
  label,
  beforeTest,
}: {
  what: string
  label: string
  beforeTest: () => Promise<void>
}) {
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(
    null
  )
  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">
      <Button
        variant="outline"
        disabled={busy}
        onClick={async () => {
          setBusy(true)
          setResult(null)
          try {
            await beforeTest()
            setResult(
              await api.post<{ ok: boolean; message: string }>(
                `/settings/test/${what}`
              )
            )
          } catch (e) {
            setResult({ ok: false, message: (e as Error).message })
          } finally {
            setBusy(false)
          }
        }}
      >
        {busy ? (
          <Spinner data-icon="inline-start" />
        ) : (
          <PlugZapIcon data-icon="inline-start" />
        )}
        {label}
      </Button>
      {result && (
        <span
          className={cn(
            "flex min-w-0 items-center gap-1.5 text-sm",
            result.ok ? "text-success" : "text-destructive"
          )}
        >
          {result.ok ? (
            <CheckCircle2Icon className="size-4 shrink-0" />
          ) : (
            <XCircleIcon className="size-4 shrink-0" />
          )}
          <span className="min-w-0 break-words">{result.message}</span>
        </span>
      )}
    </div>
  )
}

function EnvChoice({
  value,
  onChange,
}: {
  value: Draft["environment"]
  onChange: (v: Draft["environment"]) => void
}) {
  const options = [
    {
      key: "local" as const,
      icon: LaptopIcon,
      title: "Local computer",
      text: "Runs on your own internet connection, which is already a residential IP. Proxy and 2captcha are optional.",
    },
    {
      key: "cloud" as const,
      icon: CloudIcon,
      title: "Cloud / VPS",
      text: "Datacenter IPs get blocked and there's no screen. Needs a residential proxy, 2captcha and headless mode.",
    },
  ]
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          onClick={() => onChange(o.key)}
          className={cn(
            "relative flex flex-col gap-1.5 rounded-lg border p-4 text-left transition-colors",
            value === o.key
              ? "border-foreground/50 bg-muted/40"
              : "hover:bg-muted/40"
          )}
        >
          <div className="flex items-center gap-2 font-medium">
            <o.icon className="size-4" />
            {o.title}
            <StatusGlyph
              glyph={value === o.key ? "done" : "pending"}
              className={cn(
                "ml-auto",
                value === o.key ? "text-foreground" : "text-muted-foreground/50"
              )}
            />
          </div>
          <p className="text-sm text-muted-foreground">{o.text}</p>
        </button>
      ))}
    </div>
  )
}

function ConcurrencyField({
  value,
  onChange,
}: {
  value: number
  onChange: (v: number) => void
}) {
  const { data } = useResources()
  const rec = data?.recommendation
  return (
    <Field>
      <FieldLabel htmlFor="b-conc">Browsers at the same time</FieldLabel>
      <NumberInput
        id="b-conc"
        min={1}
        max={16}
        value={value}
        onChange={onChange}
      />
      <FieldDescription>
        {rec ? (
          <>
            Recommended for this computer:{" "}
            <span className="font-medium text-foreground">
              {rec.recommended}
            </span>{" "}
            (up to {rec.max}).{" "}
            {value !== rec.recommended && (
              <button
                type="button"
                className="underline underline-offset-4 hover:text-foreground"
                onClick={() => onChange(rec.recommended)}
              >
                Use {rec.recommended}
              </button>
            )}
          </>
        ) : (
          "Checking this computer…"
        )}
      </FieldDescription>
    </Field>
  )
}

export function SettingsPage() {
  const { section: param } = useParams()
  const navigate = useNavigate()
  const section: SectionKey = SECTIONS.some((s) => s.key === param)
    ? (param as SectionKey)
    : "general"
  const meta = SECTIONS.find((s) => s.key === section)!
  const { data } = useSettings()
  const { data: sys } = useSystem()
  const save = useSaveSettings()
  const checkReplies = useCheckReplies()
  const [draft, setDraft] = useState<Draft | null>(null)
  const [synced, setSynced] = useState<Settings | undefined>(undefined)
  if (data && data !== synced) {
    // New server data: refresh every section the user hasn't edited; keep unsaved edits elsewhere.
    setSynced(data)
    setDraft((d) => {
      if (!d || !synced) return structuredClone(data)
      const next = { ...d, _secrets: data._secrets } as Draft
      for (const k of Object.keys(data) as (keyof Settings)[]) {
        if (JSON.stringify(d[k]) === JSON.stringify(synced[k]))
          (next as Record<string, unknown>)[k] = structuredClone(data[k])
      }
      return next
    })
  }

  if (!draft || !data) {
    return (
      <>
        <PageHeader title="Settings" />
        <Skeleton className="h-96 w-full rounded-lg" />
      </>
    )
  }

  const set: Setter = (key, patch) =>
    setDraft((d) =>
      d
        ? {
            ...d,
            [key]:
              typeof patch === "object" && patch !== null
                ? { ...(d[key] as object), ...patch }
                : patch,
          }
        : d
    )
  const sectionDirty = (keys: (keyof Settings)[]) =>
    keys.some((k) => JSON.stringify(draft[k]) !== JSON.stringify(data[k]))
  const dirtySections = SECTIONS.filter((s) => sectionDirty(s.saves)).map(
    (s) => s.key
  )
  const dirty = sectionDirty(meta.saves)
  const saveSection = async () => {
    const body = Object.fromEntries(meta.saves.map((k) => [k, draft[k]]))
    const saved = await save.mutateAsync(body)
    setDraft((d) =>
      d
        ? {
            ...d,
            ...Object.fromEntries(
              meta.saves.map((k) => [k, structuredClone(saved[k])])
            ),
            _secrets: saved._secrets,
          }
        : d
    )
  }
  const beforeTest = async () => {
    if (dirty) await saveSection()
  }
  const S = draft._secrets
  const cloud = draft.environment === "cloud"
  const checks = Object.fromEntries((sys?.checks ?? []).map((c) => [c.key, c]))

  return (
    <>
      <PageHeader
        title="Settings"
        description="Applies to every campaign. Secrets can also be set in a .env file."
      />
      <div className="grid min-w-0 gap-6 md:grid-cols-[13rem_minmax(0,1fr)]">
        <nav className="-mx-4 flex gap-1 overflow-x-auto px-4 md:mx-0 md:flex-col md:px-0">
          {SECTIONS.map((s) => {
            const check =
              checks[
                {
                  ai: "gemini",
                  captcha: "captcha",
                  proxy: "proxy",
                  tracking: "imap",
                  general: "sender",
                }[s.key as string] ?? ""
              ]
            return (
              <button
                key={s.key}
                type="button"
                onClick={() =>
                  navigate(
                    s.key === "general" ? "/settings" : `/settings/${s.key}`
                  )
                }
                className={cn(
                  "flex shrink-0 items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors",
                  section === s.key
                    ? "bg-muted font-medium text-foreground"
                    : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                )}
              >
                <s.icon className="size-4" />
                <span className="flex-1">{s.label}</span>
                {dirtySections.includes(s.key) ? (
                  <span
                    className="size-1.5 rounded-full bg-brand"
                    title="Unsaved changes"
                  />
                ) : check && check.required && !check.ok ? (
                  <span
                    className="size-1.5 rounded-full bg-warning"
                    title={check.hint}
                  />
                ) : null}
              </button>
            )
          })}
        </nav>

        <Card className="min-w-0">
          {section === "general" && (
            <>
              <CardHeader>
                <CardTitle>Environment & sender</CardTitle>
                <CardDescription>
                  Where Hit-Sniper runs, and the details it puts into every
                  contact form.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <FieldGroup>
                  <Field>
                    <FieldLabel>Where is this running?</FieldLabel>
                    <EnvChoice
                      value={draft.environment}
                      onChange={(v) => set("environment", v)}
                    />
                  </Field>
                  {cloud && (
                    <Alert>
                      <CloudIcon />
                      <AlertTitle>Cloud checklist</AlertTitle>
                      <AlertDescription>
                        Turn on a residential proxy, set captcha to 2captcha,
                        and keep the browser headless. Protect the UI with
                        HITSNIPER_PASSWORD and start it with{" "}
                        <code>hitsniper ui --host 0.0.0.0</code>.
                      </AlertDescription>
                    </Alert>
                  )}
                  <FieldSeparator />
                  <div className="grid gap-4 sm:grid-cols-2">
                    <TextField
                      id="s-first"
                      label="First name"
                      value={draft.sender.first_name}
                      onChange={(v) => set("sender", { first_name: v })}
                    />
                    <TextField
                      id="s-last"
                      label="Last name"
                      value={draft.sender.last_name}
                      onChange={(v) => set("sender", { last_name: v })}
                    />
                    <TextField
                      id="s-email"
                      label="Email"
                      type="email"
                      value={draft.sender.email}
                      onChange={(v) => set("sender", { email: v })}
                      description="Replies go here. Use an address you check."
                    />
                    <TextField
                      id="s-phone"
                      label="Phone"
                      value={draft.sender.phone}
                      onChange={(v) => set("sender", { phone: v })}
                      description="Optional — only used if a form requires it."
                    />
                    <TextField
                      id="s-company"
                      label="Company"
                      value={draft.sender.company}
                      onChange={(v) => set("sender", { company: v })}
                    />
                    <TextField
                      id="s-website"
                      label="Website"
                      value={draft.sender.website}
                      placeholder="https://"
                      onChange={(v) => set("sender", { website: v })}
                    />
                    <TextField
                      id="s-title"
                      label="Job title"
                      value={draft.sender.job_title}
                      onChange={(v) => set("sender", { job_title: v })}
                    />
                    <div className="grid grid-cols-2 gap-4">
                      <TextField
                        id="s-city"
                        label="City"
                        value={draft.sender.city}
                        onChange={(v) => set("sender", { city: v })}
                      />
                      <TextField
                        id="s-country"
                        label="Country"
                        value={draft.sender.country}
                        onChange={(v) => set("sender", { country: v })}
                      />
                    </div>
                  </div>
                </FieldGroup>
              </CardContent>
            </>
          )}

          {section === "ai" && (
            <>
              <CardHeader>
                <CardTitle>AI (Gemini)</CardTitle>
                <CardDescription>
                  Writes personalized messages and fills unusual required form
                  fields. Get a key at aistudio.google.com.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <FieldGroup>
                  <Field>
                    <FieldLabel htmlFor="g-key">API key</FieldLabel>
                    <SecretInput
                      id="g-key"
                      value={draft.gemini.api_key}
                      info={S["gemini.api_key"]}
                      placeholder="AIza…"
                      onChange={(v) => set("gemini", { api_key: v })}
                    />
                  </Field>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <TextField
                      id="g-model"
                      label="Model"
                      value={draft.gemini.model}
                      onChange={(v) => set("gemini", { model: v })}
                      description={
                        <>
                          “gemini-flash-latest” always uses Google's current
                          Flash model.
                        </>
                      }
                    />
                    <NumberField
                      id="g-temp"
                      label="Creativity (temperature)"
                      value={draft.gemini.temperature}
                      min={0}
                      max={2}
                      step={0.1}
                      onChange={(v) => set("gemini", { temperature: v })}
                      description="0.6–0.9 gives varied but sensible messages."
                    />
                  </div>
                </FieldGroup>
              </CardContent>
            </>
          )}

          {section === "captcha" && (
            <>
              <CardHeader>
                <CardTitle>Captcha</CardTitle>
                <CardDescription>
                  What happens when a contact form has a captcha.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <FieldGroup>
                  <Field>
                    <FieldLabel>Mode</FieldLabel>
                    <ToggleGroup
                      type="single"
                      variant="outline"
                      value={draft.captcha.mode}
                      onValueChange={(v) =>
                        v &&
                        set("captcha", {
                          mode: v as Settings["captcha"]["mode"],
                        })
                      }
                      className="w-full sm:w-fit"
                    >
                      <ToggleGroupItem
                        value="off"
                        className="flex-1 px-4 sm:flex-none"
                      >
                        Don't solve
                      </ToggleGroupItem>
                      <ToggleGroupItem
                        value="manual"
                        className="flex-1 px-4 sm:flex-none"
                      >
                        I'll solve them
                      </ToggleGroupItem>
                      <ToggleGroupItem
                        value="2captcha"
                        className="flex-1 px-4 sm:flex-none"
                      >
                        2captcha
                      </ToggleGroupItem>
                    </ToggleGroup>
                    <FieldDescription>
                      {draft.captcha.mode === "off" &&
                        "Invisible captchas (reCAPTCHA v3, Turnstile) usually pass on their own on a home connection. Forms with a visible checkbox captcha are marked failed."}
                      {draft.captcha.mode === "manual" &&
                        "Free. When a visible captcha appears, the browser window comes to the front and waits for you to solve it. Turn off headless mode in Browser."}
                      {draft.captcha.mode === "2captcha" &&
                        "Fully automatic, about $1–3 per 1,000 captchas. Required on a VPS."}
                    </FieldDescription>
                  </Field>
                  {draft.captcha.mode === "manual" &&
                    draft.browser.headless && (
                      <Alert>
                        <MonitorIcon />
                        <AlertTitle>The browser is headless</AlertTitle>
                        <AlertDescription>
                          You won't see a window to solve captchas in. Turn off
                          “Headless” under Browser.
                        </AlertDescription>
                      </Alert>
                    )}
                  {draft.captcha.mode === "manual" && (
                    <NumberField
                      id="c-wait"
                      label="Wait for me (seconds)"
                      value={draft.captcha.manual_wait_seconds}
                      min={15}
                      max={900}
                      onChange={(v) =>
                        set("captcha", { manual_wait_seconds: v })
                      }
                    />
                  )}
                  {draft.captcha.mode === "2captcha" && (
                    <>
                      <Field>
                        <FieldLabel htmlFor="c-key">
                          2captcha API key
                        </FieldLabel>
                        <SecretInput
                          id="c-key"
                          value={draft.captcha.api_key}
                          info={S["captcha.api_key"]}
                          onChange={(v) => set("captcha", { api_key: v })}
                        />
                      </Field>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <NumberField
                          id="c-budget"
                          label="Budget (USD, all campaigns)"
                          value={draft.captcha.max_spend_usd}
                          min={0}
                          step={0.5}
                          onChange={(v) => set("captcha", { max_spend_usd: v })}
                          description="Solving stops once this much has been spent."
                        />
                        <NumberField
                          id="c-timeout"
                          label="Timeout per captcha (seconds)"
                          value={draft.captcha.timeout_seconds}
                          min={30}
                          max={600}
                          onChange={(v) =>
                            set("captcha", { timeout_seconds: v })
                          }
                        />
                      </div>
                    </>
                  )}
                </FieldGroup>
              </CardContent>
            </>
          )}

          {section === "proxy" && (
            <>
              <CardHeader>
                <CardTitle>Residential proxy</CardTitle>
                <CardDescription>
                  {cloud
                    ? "Required on a VPS — websites block datacenter IPs."
                    : "Optional on your own computer: your home connection is already residential."}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <FieldGroup>
                  <Toggle
                    title="Use a proxy"
                    description="Each lead gets its own sticky IP for the whole visit."
                    checked={draft.proxy.enabled}
                    onChange={(v) => set("proxy", { enabled: v })}
                  />
                  {draft.proxy.enabled && (
                    <>
                      <TextField
                        id="p-server"
                        label="Server"
                        value={draft.proxy.server}
                        placeholder="http://gate.provider.com:7000"
                        onChange={(v) => set("proxy", { server: v })}
                      />
                      <div className="grid gap-4 sm:grid-cols-2">
                        <TextField
                          id="p-user"
                          label="Username"
                          value={draft.proxy.username}
                          placeholder="customer-USER-cc-{country}-sessid-{session}"
                          onChange={(v) => set("proxy", { username: v })}
                          description={
                            <>
                              <code>{"{session}"}</code> and{" "}
                              <code>{"{country}"}</code> are filled in per lead.
                            </>
                          }
                        />
                        <Field>
                          <FieldLabel htmlFor="p-pass">Password</FieldLabel>
                          <SecretInput
                            id="p-pass"
                            value={draft.proxy.password}
                            info={S["proxy.password"]}
                            onChange={(v) => set("proxy", { password: v })}
                          />
                        </Field>
                      </div>
                      <TextField
                        id="p-country"
                        label="Default country"
                        value={draft.proxy.default_country}
                        onChange={(v) => set("proxy", { default_country: v })}
                        description="2-letter code, used when a lead has no country column."
                      />
                    </>
                  )}
                </FieldGroup>
              </CardContent>
            </>
          )}

          {section === "browser" && (
            <>
              <CardHeader>
                <CardTitle>Browser</CardTitle>
                <CardDescription>
                  How the automated Chrome browser behaves.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <FieldGroup>
                  <Toggle
                    title="Headless"
                    description="Run without a visible window. Turn off to watch it work or to solve captchas yourself."
                    checked={draft.browser.headless}
                    onChange={(v) => set("browser", { headless: v })}
                  />
                  <Toggle
                    title="Screenshots"
                    description="Save the filled form and the page after submitting."
                    checked={draft.browser.screenshots}
                    onChange={(v) => set("browser", { screenshots: v })}
                  />
                  <FieldSeparator />
                  <div className="grid gap-4 sm:grid-cols-2">
                    <ConcurrencyField
                      value={draft.browser.concurrency}
                      onChange={(v) => set("browser", { concurrency: v })}
                    />
                    <NumberField
                      id="b-pages"
                      label="Pages checked per site"
                      value={draft.browser.max_pages_per_site}
                      min={1}
                      max={15}
                      onChange={(v) =>
                        set("browser", { max_pages_per_site: v })
                      }
                    />
                    <NumberField
                      id="b-delay-min"
                      label="Pause between submissions — min (s)"
                      value={draft.browser.delay_min_seconds}
                      min={0}
                      onChange={(v) => set("browser", { delay_min_seconds: v })}
                    />
                    <NumberField
                      id="b-delay-max"
                      label="Pause between submissions — max (s)"
                      value={draft.browser.delay_max_seconds}
                      min={0}
                      onChange={(v) => set("browser", { delay_max_seconds: v })}
                    />
                    <NumberField
                      id="b-timeout"
                      label="Page timeout (s)"
                      value={draft.browser.page_timeout_seconds}
                      min={5}
                      max={120}
                      onChange={(v) =>
                        set("browser", { page_timeout_seconds: v })
                      }
                    />
                  </div>
                </FieldGroup>
              </CardContent>
            </>
          )}

          {section === "limits" && (
            <>
              <CardHeader>
                <CardTitle>Limits & safety</CardTitle>
                <CardDescription>
                  Guard rails that protect your reputation and keep outreach
                  respectful.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <FieldGroup>
                  <div className="grid gap-4 sm:grid-cols-3">
                    <NumberField
                      id="l-daily"
                      label="Daily cap"
                      value={draft.limits.daily_cap}
                      min={1}
                      onChange={(v) => set("limits", { daily_cap: v })}
                      description="Submissions per day, all campaigns."
                    />
                    <NumberField
                      id="l-run"
                      label="Per run"
                      value={draft.limits.max_submissions_per_run}
                      min={1}
                      onChange={(v) =>
                        set("limits", { max_submissions_per_run: v })
                      }
                      description="Max forms per Send."
                    />
                    <NumberField
                      id="l-cool"
                      label="Domain cooldown (days)"
                      value={draft.limits.domain_cooldown_days}
                      min={0}
                      onChange={(v) =>
                        set("limits", { domain_cooldown_days: v })
                      }
                      description="Never contact a domain twice within this."
                    />
                  </div>
                  <FieldSeparator />
                  <Toggle
                    title="Skip “no solicitation” sites"
                    description="Leave alone any site that says it doesn't want sales enquiries."
                    checked={draft.compliance.skip_no_solicitation}
                    onChange={(v) =>
                      set("compliance", { skip_no_solicitation: v })
                    }
                  />
                  <Toggle
                    title="Auto-suppress opt-outs"
                    description="When someone replies “unsubscribe”, “not interested” or similar, add their domain to the suppression list."
                    checked={draft.compliance.auto_suppress_opt_outs}
                    onChange={(v) =>
                      set("compliance", { auto_suppress_opt_outs: v })
                    }
                  />
                </FieldGroup>
              </CardContent>
            </>
          )}

          {section === "tracking" && (
            <>
              <CardHeader>
                <CardTitle>Reply tracking</CardTitle>
                <CardDescription>
                  Know which leads replied, and stop contacting anyone who opts
                  out.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <FieldGroup>
                  <Toggle
                    title="Plus-addressing"
                    description={
                      <>
                        Puts{" "}
                        <code>
                          {(draft.sender.email.split("@")[0] || "you") +
                            "+hs123@" +
                            (draft.sender.email.split("@")[1] || "domain.com")}
                        </code>{" "}
                        in each form so every reply can be matched to its lead.
                        Works with Gmail, Outlook, Fastmail and most providers.
                      </>
                    }
                    checked={draft.tracking.plus_addressing}
                    onChange={(v) => set("tracking", { plus_addressing: v })}
                  />
                  <Toggle
                    title="Tag your website link"
                    description="Adds utm_source/utm_campaign to your website link in messages, so visits show up per lead in your analytics."
                    checked={draft.tracking.utm}
                    onChange={(v) => set("tracking", { utm: v })}
                  />
                  <FieldSeparator />
                  <Toggle
                    title="Connect inbox (IMAP)"
                    description="Hit-Sniper reads recent mail to find replies. Read-only — it never sends or deletes."
                    checked={draft.imap.enabled}
                    onChange={(v) => set("imap", { enabled: v })}
                  />
                  {draft.imap.enabled && (
                    <>
                      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_7rem]">
                        <TextField
                          id="i-host"
                          label="IMAP server"
                          value={draft.imap.host}
                          placeholder="imap.gmail.com"
                          onChange={(v) => set("imap", { host: v })}
                        />
                        <NumberField
                          id="i-port"
                          label="Port"
                          value={draft.imap.port}
                          onChange={(v) => set("imap", { port: v })}
                        />
                      </div>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <TextField
                          id="i-user"
                          label="Username"
                          value={draft.imap.username}
                          placeholder={draft.sender.email || "you@domain.com"}
                          onChange={(v) => set("imap", { username: v })}
                        />
                        <Field>
                          <FieldLabel htmlFor="i-pass">Password</FieldLabel>
                          <SecretInput
                            id="i-pass"
                            value={draft.imap.password}
                            info={S["imap.password"]}
                            onChange={(v) => set("imap", { password: v })}
                          />
                          <FieldDescription>
                            For Gmail, create an App Password (Google Account →
                            Security).
                          </FieldDescription>
                        </Field>
                      </div>
                      <TextField
                        id="i-folder"
                        label="Folder"
                        value={draft.imap.folder}
                        onChange={(v) => set("imap", { folder: v })}
                      />
                    </>
                  )}
                </FieldGroup>
              </CardContent>
            </>
          )}

          <CardFooter className="flex-wrap justify-between gap-3 border-t">
            {section === "ai" && (
              <TestButton
                what="gemini"
                label="Test Gemini"
                beforeTest={beforeTest}
              />
            )}
            {section === "captcha" && draft.captcha.mode === "2captcha" && (
              <TestButton
                what="captcha"
                label="Check balance"
                beforeTest={beforeTest}
              />
            )}
            {section === "proxy" && draft.proxy.enabled && (
              <TestButton
                what="proxy"
                label="Test proxy"
                beforeTest={beforeTest}
              />
            )}
            {section === "browser" && (
              <TestButton
                what="browser"
                label="Test browser"
                beforeTest={beforeTest}
              />
            )}
            {section === "tracking" && draft.imap.enabled && (
              <div className="flex flex-1 flex-wrap items-center gap-2">
                <TestButton
                  what="imap"
                  label="Test connection"
                  beforeTest={beforeTest}
                />
                <Button
                  variant="ghost"
                  disabled={!!sys?.job || dirty}
                  onClick={() => checkReplies.mutate()}
                >
                  <BotIcon data-icon="inline-start" /> Check for replies now
                </Button>
              </div>
            )}
            <div className="ml-auto flex gap-2">
              {dirty && (
                <Button
                  variant="ghost"
                  onClick={() =>
                    setDraft((d) =>
                      d
                        ? {
                            ...d,
                            ...Object.fromEntries(
                              meta.saves.map((k) => [
                                k,
                                structuredClone(data[k]),
                              ])
                            ),
                          }
                        : d
                    )
                  }
                >
                  Discard
                </Button>
              )}
              <Button
                disabled={!dirty || save.isPending}
                onClick={() =>
                  // useSaveSettings already shows the error toast
                  saveSection().catch(() => {})
                }
              >
                {save.isPending ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <SaveIcon data-icon="inline-start" />
                )}
                Save
              </Button>
            </div>
          </CardFooter>
        </Card>
      </div>
    </>
  )
}
