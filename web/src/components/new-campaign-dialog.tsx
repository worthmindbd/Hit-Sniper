import { PlusIcon } from "lucide-react"
import { useState } from "react"
import { useNavigate } from "react-router"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
import { useCampaigns, useCreateCampaign } from "@/hooks/queries"

export function NewCampaignDialog({ trigger }: { trigger?: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState("")
  const [copyFrom, setCopyFrom] = useState("none")
  const { data: campaigns } = useCampaigns()
  const create = useCreateCampaign()
  const navigate = useNavigate()

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    let c
    try {
      c = await create.mutateAsync({
        name,
        copy_from: copyFrom === "none" ? null : Number(copyFrom),
      })
    } catch {
      return // the mutation's onError already showed why
    }
    setOpen(false)
    setName("")
    navigate(`/campaigns/${c.id}?import=1`)
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button>
            <PlusIcon data-icon="inline-start" />
            New campaign
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="flex flex-col gap-6">
          <DialogHeader>
            <DialogTitle>New campaign</DialogTitle>
            <DialogDescription>
              A campaign is one lead list plus the message you want to send
              them.
            </DialogDescription>
          </DialogHeader>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="campaign-name">Name</FieldLabel>
              <Input
                id="campaign-name"
                autoFocus
                placeholder="e.g. Austin plumbers — March"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </Field>
            {campaigns && campaigns.length > 0 && (
              <Field>
                <FieldLabel>Copy message settings from</FieldLabel>
                <Select value={copyFrom} onValueChange={setCopyFrom}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="none">Start fresh</SelectItem>
                      {campaigns.map((c) => (
                        <SelectItem key={c.id} value={String(c.id)}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
                <FieldDescription>
                  Reuses the persona, offer and template.
                </FieldDescription>
              </Field>
            )}
          </FieldGroup>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" disabled={!name.trim() || create.isPending}>
              {create.isPending && <Spinner data-icon="inline-start" />}
              Create & import leads
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
