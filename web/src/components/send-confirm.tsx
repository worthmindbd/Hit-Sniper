import { SendIcon } from "lucide-react"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { useSettings, useSystem } from "@/hooks/queries"
import { num } from "@/lib/format"

/** Confirms a real send: how many forms go out after the caps, the pacing and the captcha mode. */
export function SendConfirm({
  open,
  onOpenChange,
  count,
  unapproved = 0,
  onConfirm,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  /** Leads that may be sent (before the daily cap and per-run limit). */
  count: number
  /** Selected leads left out because the campaign requires approval. */
  unapproved?: number
  onConfirm: () => void
}) {
  const { data: settings } = useSettings()
  const { data: sys } = useSystem()
  const left = sys ? Math.max(0, sys.daily_cap - sys.sent_today) : 0
  const willSend = Math.min(
    count,
    left,
    settings?.limits.max_submissions_per_run ?? count
  )
  const captcha = settings?.captcha.mode
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            Submit {num(willSend)} contact form{willSend === 1 ? "" : "s"}?
          </AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="flex flex-col gap-2">
              <p>
                Hit-Sniper will open each contact page, fill in your details and
                message, and press send. This can't be undone.
              </p>
              <ul className="list-disc pl-5 text-sm">
                {unapproved > 0 && (
                  <li>
                    {num(unapproved)} selected lead
                    {unapproved === 1 ? " isn't" : "s aren't"} approved and
                    won't be sent.
                  </li>
                )}
                {willSend < count && (
                  <li>
                    {num(count)} approved — limited to {num(willSend)} by your
                    daily cap ({sys?.sent_today}/{sys?.daily_cap} used) or
                    per-run limit.
                  </li>
                )}
                <li>
                  Waits {settings?.browser.delay_min_seconds}–
                  {settings?.browser.delay_max_seconds}s between submissions.
                </li>
                <li>
                  Captcha:{" "}
                  {captcha === "2captcha"
                    ? "solved by 2captcha"
                    : captcha === "manual"
                      ? "you'll solve visible ones in the browser window"
                      : "invisible ones run on their own; sites with a visible captcha will fail"}
                  .
                </li>
              </ul>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction disabled={willSend === 0} onClick={onConfirm}>
            <SendIcon data-icon="inline-start" />
            Start sending
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
