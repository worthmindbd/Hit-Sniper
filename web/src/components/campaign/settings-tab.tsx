import {
  FileTextIcon,
  RefreshCwIcon,
  SaveIcon,
  SparklesIcon,
  TriangleAlertIcon,
} from "lucide-react"
import { useState } from "react"
import { Link } from "react-router"
import { toast } from "sonner"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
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
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useSettings, useUpdateCampaign } from "@/hooks/queries"
import { api, type Campaign, type MessageCfg } from "@/lib/api"

type Preview = {
  subject: string
  message: string
  lead: { id: number; domain: string }
  demo: boolean
  warnings?: string[]
}

export function SettingsTab({ campaign }: { campaign: Campaign }) {
  const [msg, setMsg] = useState<MessageCfg>(campaign.settings.message)
  const save = useUpdateCampaign(campaign.id)
  const { data: settings } = useSettings()
  const [preview, setPreview] = useState<Preview | null>(null)
  const [previewing, setPreviewing] = useState(false)
  const [maxWordsText, setMaxWordsText] = useState<string | null>(null)

  const dirty =
    JSON.stringify(msg) !== JSON.stringify(campaign.settings.message)
  const set = <K extends keyof MessageCfg>(k: K, v: MessageCfg[K]) =>
    setMsg((m) => ({ ...m, [k]: v }))
  const csvColumns = campaign.csv_columns ?? []
  const variables = [
    "company",
    "first_name",
    "domain",
    ...csvColumns.filter(
      (c) => !["company", "first_name", "domain"].includes(c.toLowerCase())
    ),
  ]
  const geminiMissing =
    msg.mode === "ai" && settings && !settings._secrets["gemini.api_key"]?.set

  async function runPreview() {
    setPreviewing(true)
    try {
      setPreview(
        await api.post<Preview>(`/campaigns/${campaign.id}/preview-message`, {
          settings: { ...campaign.settings, message: msg },
        })
      )
    } catch (e) {
      toast.error("Preview failed", { description: (e as Error).message })
    } finally {
      setPreviewing(false)
    }
  }

  return (
    <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
      <Card>
        <CardHeader>
          <CardTitle>Message</CardTitle>
          <CardDescription>
            What gets written into each contact form. Sender details come from
            global Settings.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <Field>
              <FieldLabel>How messages are written</FieldLabel>
              <ToggleGroup
                type="single"
                variant="outline"
                value={msg.mode}
                onValueChange={(v) => v && set("mode", v as MessageCfg["mode"])}
                className="w-full sm:w-fit"
              >
                <ToggleGroupItem
                  value="ai"
                  className="flex-1 gap-2 px-4 sm:flex-none"
                >
                  <SparklesIcon />
                  <span className="max-sm:hidden">
                    AI-personalized (Gemini)
                  </span>
                  <span className="sm:hidden">AI (Gemini)</span>
                </ToggleGroupItem>
                <ToggleGroupItem
                  value="template"
                  className="flex-1 gap-2 px-4 sm:flex-none"
                >
                  <FileTextIcon /> Template
                </ToggleGroupItem>
              </ToggleGroup>
              <FieldDescription>
                {msg.mode === "ai"
                  ? "Gemini reads each lead's website and writes a unique message that mentions something specific about them."
                  : "The same template for everyone, filled with each lead's data. No AI calls."}
              </FieldDescription>
            </Field>

            {geminiMissing && (
              <Alert>
                <SparklesIcon />
                <AlertTitle>Gemini API key needed</AlertTitle>
                <AlertDescription>
                  Add it in{" "}
                  <Link
                    to="/settings/ai"
                    className="underline underline-offset-4"
                  >
                    Settings → AI
                  </Link>
                  , or switch to template mode.
                </AlertDescription>
              </Alert>
            )}

            {msg.mode === "ai" ? (
              <>
                <Field>
                  <FieldLabel htmlFor="persona">Who you are</FieldLabel>
                  <Textarea
                    id="persona"
                    rows={3}
                    placeholder="I'm a freelance web designer who helps small local businesses get more enquiries from their website."
                    value={msg.persona}
                    onChange={(e) => set("persona", e.target.value)}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="offer">What you offer them</FieldLabel>
                  <Textarea
                    id="offer"
                    rows={3}
                    placeholder="A free 5-minute video audit of their website showing 3 quick fixes that would bring in more leads."
                    value={msg.offer}
                    onChange={(e) => set("offer", e.target.value)}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="instructions">
                    Tone & extra instructions
                  </FieldLabel>
                  <Textarea
                    id="instructions"
                    rows={3}
                    placeholder={
                      "Friendly, plain-spoken. End with: \"If this isn't relevant, just reply 'no' and I won't contact you again.\""
                    }
                    value={msg.instructions}
                    onChange={(e) => set("instructions", e.target.value)}
                  />
                  <FieldDescription>
                    An opt-out line keeps you compliant and protects your
                    reputation.
                  </FieldDescription>
                </Field>
                <div className="grid gap-4 sm:grid-cols-[10rem_minmax(0,1fr)]">
                  <Field>
                    <FieldLabel htmlFor="max-words">Max words</FieldLabel>
                    <Input
                      id="max-words"
                      type="number"
                      min={30}
                      max={400}
                      value={maxWordsText ?? String(msg.max_words)}
                      onFocus={() => setMaxWordsText(String(msg.max_words))}
                      onBlur={() => setMaxWordsText(null)}
                      onChange={(e) => {
                        const raw = e.target.value
                        setMaxWordsText(raw)
                        if (raw !== "") {
                          const n = Number(raw)
                          if (Number.isFinite(n)) set("max_words", n)
                        }
                      }}
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="signature">Sign-off</FieldLabel>
                    <Textarea
                      id="signature"
                      rows={2}
                      placeholder="Leave blank to use your name, title, company and website"
                      value={msg.signature}
                      onChange={(e) => set("signature", e.target.value)}
                    />
                  </Field>
                </div>
              </>
            ) : (
              <>
                <Field>
                  <FieldLabel htmlFor="t-subject">Subject</FieldLabel>
                  <Input
                    id="t-subject"
                    value={msg.template_subject}
                    onChange={(e) => set("template_subject", e.target.value)}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="t-body">Message</FieldLabel>
                  <Textarea
                    id="t-body"
                    rows={10}
                    className="font-mono text-[13px] leading-relaxed"
                    value={msg.template_body}
                    onChange={(e) => set("template_body", e.target.value)}
                  />
                  <FieldDescription>
                    Click to insert a variable.{" "}
                    <code className="rounded bg-muted px-1">
                      {"{first_name|there}"}
                    </code>{" "}
                    uses “there” when the value is empty.{" "}
                    <code className="rounded bg-muted px-1">[[Hi|Hello]]</code>{" "}
                    picks one option at random. Leads with an unknown or empty
                    variable get an error instead of a broken message.
                  </FieldDescription>
                  <div className="flex flex-wrap gap-1.5">
                    {variables.map((v) => (
                      <Badge
                        key={v}
                        asChild
                        variant="outline"
                        className="cursor-pointer font-mono hover:bg-muted"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            set("template_body", `${msg.template_body}{${v}}`)
                          }
                        >
                          {`{${v}}`}
                        </button>
                      </Badge>
                    ))}
                  </div>
                </Field>
              </>
            )}

            <FieldSeparator />

            <Field orientation="horizontal">
              <FieldContent>
                <FieldTitle>Review before sending</FieldTitle>
                <FieldDescription>
                  Only messages you approve in the Review tab are sent.
                </FieldDescription>
              </FieldContent>
              <Switch
                checked={msg.require_approval}
                onCheckedChange={(v) => set("require_approval", v)}
              />
            </Field>
            <Field orientation="horizontal">
              <FieldContent>
                <FieldTitle>Write messages for email-only leads</FieldTitle>
                <FieldDescription>
                  Sites without a form still get a ready-to-send email in the
                  Emails export.
                </FieldDescription>
              </FieldContent>
              <Switch
                checked={msg.generate_for_email_leads}
                onCheckedChange={(v) => set("generate_for_email_leads", v)}
              />
            </Field>
          </FieldGroup>
        </CardContent>
        <CardFooter className="justify-end gap-2 border-t">
          {dirty && (
            <Button
              variant="ghost"
              onClick={() => setMsg(campaign.settings.message)}
            >
              Discard
            </Button>
          )}
          <Button
            disabled={!dirty || save.isPending}
            onClick={() =>
              save.mutate(
                { settings: { ...campaign.settings, message: msg } },
                { onSuccess: () => toast.success("Message settings saved") }
              )
            }
          >
            {save.isPending ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <SaveIcon data-icon="inline-start" />
            )}
            Save
          </Button>
        </CardFooter>
      </Card>

      <div className="flex flex-col gap-4 xl:sticky xl:top-16 xl:self-start">
        <Card>
          <CardHeader>
            <CardTitle>Preview</CardTitle>
            <CardDescription>
              {preview
                ? preview.demo
                  ? "Written for a sample business (no visited leads yet)."
                  : `Written for ${preview.lead.domain}.`
                : "See what a message looks like with the settings on the left, before saving."}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {preview && (
              <div className="flex flex-col gap-2 rounded-lg bg-well p-3.5">
                <div className="text-sm font-medium">{preview.subject}</div>
                <p className="text-[13px] leading-relaxed whitespace-pre-wrap text-muted-foreground">
                  {preview.message}
                </p>
              </div>
            )}
            {!!preview?.warnings?.length && (
              <Alert variant="destructive">
                <TriangleAlertIcon />
                <AlertTitle>This template won’t send as is</AlertTitle>
                <AlertDescription>
                  <ul className="list-disc pl-4">
                    {preview.warnings.map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                </AlertDescription>
              </Alert>
            )}
            <Button
              variant="outline"
              onClick={runPreview}
              disabled={previewing || !!geminiMissing}
            >
              {previewing ? (
                <Spinner data-icon="inline-start" />
              ) : preview ? (
                <RefreshCwIcon data-icon="inline-start" />
              ) : (
                <SparklesIcon data-icon="inline-start" />
              )}
              {preview ? "Write another" : "Generate preview"}
            </Button>
          </CardContent>
        </Card>
        <Card size="sm">
          <CardHeader>
            <CardTitle>CSV columns</CardTitle>
            <CardDescription>
              Mapped when the leads were imported.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-2 gap-2 text-sm">
              {(["website", "company", "first_name", "country"] as const).map(
                (k) => (
                  <div key={k}>
                    <dt className="text-xs text-muted-foreground capitalize">
                      {k.replace("_", " ")}
                    </dt>
                    <dd className="truncate">
                      {campaign.settings.columns[k] || (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </dd>
                  </div>
                )
              )}
            </dl>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
