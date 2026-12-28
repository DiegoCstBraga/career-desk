import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { AiStatus, Cv, Job, Profile } from './types'
import { emptyProfile } from './types'
import { AppContext, type AppContextValue } from './appContext'
import { checkAiAvailability } from './lib/ai'
import {
  deleteJob as dbDeleteJob,
  loadAllData,
  putCv as dbPutCv,
  putJob as dbPutJob,
  saveProfile as dbSaveProfile,
} from './lib/db'

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [profile, setProfile] = useState<Profile>(() => emptyProfile())
  const [jobs, setJobs] = useState<Job[]>([])
  const [cvs, setCvs] = useState<Cv[]>([])
  const [ai, setAi] = useState<AiStatus>({ status: 'checking', message: 'Checking for on-device AI...' })

  useEffect(() => {
    let cancelled = false
    loadAllData()
      .then((data) => {
        if (cancelled) return
        setProfile(data.profile)
        setJobs(data.jobs)
        setCvs(data.cvs)
      })
      .catch((error: unknown) => {
        if (cancelled) return
        setLoadError(error instanceof Error ? error.message : 'Could not open local storage.')
      })
      .finally(() => {
        if (!cancelled) setReady(true)
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    checkAiAvailability().then((status) => {
      if (!cancelled) setAi(status)
    })
    return () => {
      cancelled = true
    }
  }, [])

  const refreshAi = useCallback(async () => {
    setAi(await checkAiAvailability())
  }, [])

  const saveProfile = useCallback(async (next: Profile) => {
    await dbSaveProfile(next)
    setProfile(next)
  }, [])

  const saveJob = useCallback(async (job: Job) => {
    await dbPutJob(job)
    setJobs((previous) => {
      const exists = previous.some((item) => item.id === job.id)
      return exists ? previous.map((item) => (item.id === job.id ? job : item)) : [...previous, job]
    })
  }, [])

  const removeJob = useCallback(async (jobId: string) => {
    await dbDeleteJob(jobId)
    setJobs((previous) => previous.filter((item) => item.id !== jobId))
    setCvs((previous) => previous.filter((item) => item.jobId !== jobId))
  }, [])

  const saveCv = useCallback(async (cv: Cv) => {
    await dbPutCv(cv)
    setCvs((previous) => {
      const exists = previous.some((item) => item.jobId === cv.jobId)
      return exists ? previous.map((item) => (item.jobId === cv.jobId ? cv : item)) : [...previous, cv]
    })
  }, [])

  const value = useMemo<AppContextValue>(
    () => ({
      ready,
      loadError,
      profile,
      jobs,
      cvs,
      ai,
      refreshAi,
      saveProfile,
      saveJob,
      removeJob,
      saveCv,
    }),
    [ready, loadError, profile, jobs, cvs, ai, refreshAi, saveProfile, saveJob, removeJob, saveCv],
  )

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}
