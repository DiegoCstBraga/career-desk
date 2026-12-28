export type LinkItem = {
  label: string
  url: string
}

export type WorkEntry = {
  id: string
  company: string
  title: string
  location: string
  start: string
  end: string
}

export type EducationEntry = {
  id: string
  institution: string
  degree: string
  start: string
  end: string
  details: string
}

export type Profile = {
  fullName: string
  headline: string
  email: string
  phone: string
  location: string
  links: LinkItem[]
  summary: string
  skills: string[]
  work: WorkEntry[]
  education: EducationEntry[]
  updatedAt: string
}

export function emptyProfile(): Profile {
  return {
    fullName: '',
    headline: '',
    email: '',
    phone: '',
    location: '',
    links: [],
    summary: '',
    skills: [],
    work: [],
    education: [],
    updatedAt: '',
  }
}

export type Job = {
  id: string
  title: string
  company: string
  url: string
  description: string
  createdAt: string
  updatedAt: string
}

export type CvBullet = {
  text: string
}

export type CvExperience = {
  workId: string
  bullets: CvBullet[]
}

/** Structured CV content. Profile facts (employers, dates, education) are resolved by workId. */
export type CvContent = {
  summary: string
  skills: string[]
  experience: CvExperience[]
}

export type Cv = {
  jobId: string
  content: CvContent
  tex: string
  /** True once the .tex has been edited by hand since it was last generated. */
  texDirty: boolean
  createdAt: string
  updatedAt: string
}

export type ProposalBullet = {
  text: string
  sourceIds: string[]
}

export type ProposalExperience = {
  workId: string
  bullets: ProposalBullet[]
}

export type CvProposal = {
  summary: string
  skills: string[]
  experience: ProposalExperience[]
}

export type ProposalMode = 'generate' | 'update'

export type AiAvailability = 'checking' | 'available' | 'downloadable' | 'downloading' | 'unavailable'

export type AiStatus = {
  status: AiAvailability
  message: string
}
