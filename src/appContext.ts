import { createContext, useContext } from 'react'
import type { AiStatus, Cv, Job, Profile } from './types'

export type AppContextValue = {
  ready: boolean
  loadError: string | null
  profile: Profile
  jobs: Job[]
  cvs: Cv[]
  ai: AiStatus
  refreshAi: () => Promise<void>
  saveProfile: (profile: Profile) => Promise<void>
  saveJob: (job: Job) => Promise<void>
  removeJob: (jobId: string) => Promise<void>
  saveCv: (cv: Cv) => Promise<void>
}

export const AppContext = createContext<AppContextValue | null>(null)

export function useApp(): AppContextValue {
  const context = useContext(AppContext)
  if (!context) throw new Error('useApp must be used inside AppProvider')
  return context
}
