import { useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"

import { api, type Job, type LogEntry, type Progress } from "@/lib/api"

type StreamState = {
  jobId?: number | null
  job: Job | null
  logs: LogEntry[]
  progress: Progress | null
  live: boolean
}

/** Loads a job's stored logs, then follows new events over SSE while it runs. */
export function useJobStream(jobId: number | null): StreamState {
  const qc = useQueryClient()
  const [state, setState] = useState<StreamState>({
    job: null,
    logs: [],
    progress: null,
    live: false,
  })
  const refreshTimer = useRef<number | null>(null)

  useEffect(() => {
    if (jobId === null) return
    let closed = false
    let source: EventSource | null = null

    const refreshData = () => {
      if (refreshTimer.current) return
      refreshTimer.current = window.setTimeout(() => {
        refreshTimer.current = null
        for (const key of ["leads", "campaign", "review", "lead"])
          qc.invalidateQueries({ queryKey: [key] })
      }, 1200)
    }

    api
      .get<Job>(`/jobs/${jobId}`)
      .then((job) => {
        if (closed) return
        const logs = job.logs ?? []
        setState({
          jobId,
          job,
          logs,
          progress: job.progress ?? (job.stats as Progress),
          live: job.status === "running",
        })
        if (job.status !== "running") return
        source = new EventSource(`/api/jobs/${jobId}/events`)
        source.onmessage = (ev) => {
          const event = JSON.parse(ev.data)
          if (event.type === "log") {
            setState((s) =>
              s.logs.some((l) => l.id === event.id)
                ? s
                : { ...s, logs: [...s.logs, event].slice(-3000) }
            )
          } else if (event.type === "progress") {
            const { type: _type, ...progress } = event
            void _type
            setState((s) => ({ ...s, progress }))
          } else if (event.type === "lead") {
            refreshData()
          } else if (event.type === "status") {
            setState((s) => ({
              ...s,
              live: false,
              progress: event.stats ?? s.progress,
              job: s.job
                ? {
                    ...s.job,
                    status:
                      event.status === "finished" ? s.job.status : event.status,
                    error: event.error ?? s.job.error,
                    stats: event.stats ?? s.job.stats,
                    finished_at:
                      event.finished_at ??
                      s.job.finished_at ??
                      new Date().toISOString(),
                  }
                : s.job,
            }))
            source?.close()
            for (const key of [
              "system",
              "jobs",
              "job",
              "dashboard",
              "campaigns",
              "campaign",
              "leads",
              "review",
              "emails",
            ]) {
              qc.invalidateQueries({ queryKey: [key] })
            }
          }
        }
        source.onerror = () => {
          // The server closes the stream when the job ends; EventSource would retry forever otherwise.
          if (source?.readyState === EventSource.CLOSED)
            setState((s) => ({ ...s, live: false }))
        }
      })
      .catch(() => {
        if (!closed) setState((s) => ({ ...s, live: false }))
      })

    return () => {
      closed = true
      if (refreshTimer.current !== null) {
        clearTimeout(refreshTimer.current)
        refreshTimer.current = null
      }
      source?.close()
    }
  }, [jobId, qc])

  return state.jobId === jobId ? state : EMPTY
}

const EMPTY: StreamState = { job: null, logs: [], progress: null, live: false }
