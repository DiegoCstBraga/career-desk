import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Cv, Job, Profile } from '../types'
import {
  deleteJob,
  getMeta,
  loadAllData,
  putCv,
  putJob,
  resetDbForTests,
  saveProfile,
  setMeta,
} from './db'

const profile: Profile = {
  fullName: 'Jane Doe',
  headline: '',
  email: '',
  phone: '',
  location: '',
  links: [],
  summary: '',
  skills: [],
  work: [],
  education: [],
  updatedAt: '2026-01-01T00:00:00.000Z',
}

function job(id: string): Job {
  return {
    id,
    title: `Role ${id}`,
    company: 'Acme',
    url: 'https://example.com/job',
    description: 'Description',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  }
}

function cv(jobId: string): Cv {
  return {
    jobId,
    content: { summary: 'Summary', skills: [], experience: [] },
    tex: '\\documentclass{article}',
    texDirty: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  }
}

beforeEach(async () => {
  await resetDbForTests()
})

describe('local database', () => {
  it('returns an empty profile and empty collections when nothing is stored', async () => {
    const data = await loadAllData()
    expect(data.profile.fullName).toBe('')
    expect(data.profile.work).toEqual([])
    expect(data.jobs).toEqual([])
    expect(data.cvs).toEqual([])
  })

  it('persists profile, jobs, CVs, and meta values', async () => {
    await saveProfile(profile)
    await putJob(job('j1'))
    await putJob(job('j2'))
    await putCv(cv('j1'))
    await setMeta('someKey', { hello: 'world' })

    const data = await loadAllData()
    expect(data.profile.fullName).toBe('Jane Doe')
    expect(data.jobs.map((item) => item.id).sort()).toEqual(['j1', 'j2'])
    expect(data.cvs.map((item) => item.jobId)).toEqual(['j1'])
    expect(await getMeta<{ hello: string }>('someKey')).toEqual({ hello: 'world' })
  })

  it('updates an existing job without duplicating it', async () => {
    await putJob(job('j1'))
    await putJob({ ...job('j1'), title: 'Updated Role' })
    const data = await loadAllData()
    expect(data.jobs).toHaveLength(1)
    expect(data.jobs[0].title).toBe('Updated Role')
  })

  it('deletes a job together with its CV but keeps unrelated jobs and CVs', async () => {
    await putJob(job('j1'))
    await putJob(job('j2'))
    await putCv(cv('j1'))
    await putCv(cv('j2'))

    await deleteJob('j1')

    const data = await loadAllData()
    expect(data.jobs.map((item) => item.id)).toEqual(['j2'])
    expect(data.cvs.map((item) => item.jobId)).toEqual(['j2'])
  })
})
