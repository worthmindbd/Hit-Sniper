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
        let lastId = logs.at(-1)?.id ?? 0
        const addLogs = (entries: LogEntry[]) => {
          if (!entries.length) return
          lastId = Math.max(lastId, ...entries.map((l) => l.id))
          setState((s) => {
            const seen = new Set(s.logs.map((l) => l.id))
            const fresh = entries.filter((l) => !seen.has(l.id))
            if (!fresh.length) return s
            const merged = [...s.logs, ...fresh].sort((a, b) => a.id - b.id)
            return { ...s, logs: merged.slice(-3000) }
          })
        }
        source = new EventSource(`/api/jobs/${jobId}/events`)
        // Lines logged before the stream (re)connected aren't sent over it: fetch them once it's open.
        source.onopen = () => {
          api
            .get<Job>(`/jobs/${jobId}?after=${lastId}`)
            .then((j) => {
              if (!closed) addLogs(j.logs ?? [])
            })
            .catch(() => {})
        }
        source.onmessage = (ev) => {
          const event = JSON.parse(ev.data)
          if (event.type === "log") {
            const { type: _t, ...entry } = event
            void _t
            addLogs([entry as LogEntry])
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
