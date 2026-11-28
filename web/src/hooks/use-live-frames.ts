import { useEffect, useState } from "react"

type Frames = { job: number | null; bySlot: Record<number, string> }

/** Every browser's latest screen over one SSE connection. Returns slot index → image src. */
export function useLiveFrames(enabled = true): Frames {
  const [frames, setFrames] = useState<Frames>({ job: null, bySlot: {} })

  useEffect(() => {
    if (!enabled) return
    const source = new EventSource("/api/live/frames")
    source.onmessage = (ev) => {
      const f = JSON.parse(ev.data) as {
        job: number | null
        slot: number
        id: number
        jpeg: string
      }
      setFrames((cur) => ({
        job: f.job,
        bySlot: {
          ...(cur.job === f.job ? cur.bySlot : {}),
          [f.slot]: `data:image/jpeg;base64,${f.jpeg}`,
        },
      }))
    }
    return () => source.close()
  }, [enabled])

  return frames
}
