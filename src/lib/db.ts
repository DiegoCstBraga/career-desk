import { deleteDB, openDB, type DBSchema, type IDBPDatabase } from 'idb'
import { emptyProfile, type Cv, type Job, type Profile } from '../types'

interface CareerDB extends DBSchema {
  profile: { key: string; value: Profile }
  jobs: { key: string; value: Job }
  cvs: { key: string; value: Cv }
  meta: { key: string; value: unknown }
}

const DB_NAME = 'career-desk'
const DB_VERSION = 1
let dbPromise: Promise<IDBPDatabase<CareerDB>> | null = null

export function getDb(): Promise<IDBPDatabase<CareerDB>> {
  if (!dbPromise) {
    dbPromise = openDB<CareerDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('profile')) db.createObjectStore('profile')
        if (!db.objectStoreNames.contains('jobs')) db.createObjectStore('jobs', { keyPath: 'id' })
        if (!db.objectStoreNames.contains('cvs')) db.createObjectStore('cvs', { keyPath: 'jobId' })
        if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta')
      },
    })
  }
  return dbPromise
}

export async function loadAllData(): Promise<{ profile: Profile; jobs: Job[]; cvs: Cv[] }> {
  const db = await getDb()
  const [profile, jobs, cvs] = await Promise.all([
    db.get('profile', 'master'),
    db.getAll('jobs'),
    db.getAll('cvs'),
  ])
  return { profile: profile ?? emptyProfile(), jobs, cvs }
}

export async function saveProfile(profile: Profile): Promise<void> {
  const db = await getDb()
  await db.put('profile', profile, 'master')
}

export async function putJob(job: Job): Promise<void> {
  const db = await getDb()
  await db.put('jobs', job)
}

/** Deletes a job and its CV atomically. */
export async function deleteJob(jobId: string): Promise<void> {
  const db = await getDb()
  const tx = db.transaction(['jobs', 'cvs'], 'readwrite')
  await tx.objectStore('jobs').delete(jobId)
  await tx.objectStore('cvs').delete(jobId)
  await tx.done
}

export async function putCv(cv: Cv): Promise<void> {
  const db = await getDb()
  await db.put('cvs', cv)
}

export async function getMeta<T>(key: string): Promise<T | undefined> {
  const db = await getDb()
  return (await db.get('meta', key)) as T | undefined
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  const db = await getDb()
  await db.put('meta', value, key)
}

export async function resetDbForTests(): Promise<void> {
  const db = await getDb()
  db.close()
  dbPromise = null
  await deleteDB(DB_NAME)
}
