import { BUCKET_TEMPLATE } from './bucketList'
import { getMeta, setMeta } from './db'

const HANDLE_KEY = 'bucket.fileHandle'
const SNAPSHOT_KEY = 'bucket.snapshot'
const PICKER_TYPES = [
  { description: 'Markdown', accept: { 'text/markdown': ['.md', '.markdown'] } },
]

export type BucketFileSession = {
  handle: FileSystemFileHandle
  text: string | null
  needsPermission: boolean
}

export function supportsBucketFileAccess(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.showOpenFilePicker === 'function' &&
    typeof window.showSaveFilePicker === 'function'
  )
}

export async function hasWritePermission(handle: FileSystemFileHandle, request = false): Promise<boolean> {
  if (typeof handle.queryPermission !== 'function' || typeof handle.requestPermission !== 'function') {
    return true
  }
  const options = { mode: 'readwrite' as const }
  if ((await handle.queryPermission(options)) === 'granted') return true
  if (!request) return false
  return (await handle.requestPermission(options)) === 'granted'
}

export async function readBucketFile(handle: FileSystemFileHandle): Promise<string> {
  return (await handle.getFile()).text()
}

export async function writeBucketFile(handle: FileSystemFileHandle, text: string): Promise<void> {
  const writable = await handle.createWritable()
  try {
    await writable.write(text)
    await writable.close()
  } catch (error) {
    await writable.abort().catch(() => undefined)
    throw error
  }
}

export async function restoreBucketFile(): Promise<BucketFileSession | null> {
  const handle = await getMeta<FileSystemFileHandle>(HANDLE_KEY)
  if (!handle) return null
  if (!(await hasWritePermission(handle))) {
    return { handle, text: null, needsPermission: true }
  }
  const text = await readBucketFile(handle)
  await setMeta(SNAPSHOT_KEY, text)
  return { handle, text, needsPermission: false }
}

export async function grantBucketFilePermission(handle: FileSystemFileHandle): Promise<string | null> {
  if (!(await hasWritePermission(handle, true))) return null
  const text = await readBucketFile(handle)
  await setMeta(SNAPSHOT_KEY, text)
  return text
}

export async function pickBucketFile(): Promise<{ handle: FileSystemFileHandle; text: string }> {
  if (!supportsBucketFileAccess()) throw new Error('This browser cannot open local files. Use desktop Chrome or Edge.')
  const [handle] = await window.showOpenFilePicker!({
    multiple: false,
    types: PICKER_TYPES,
    excludeAcceptAllOption: false,
  })
  if (!(await hasWritePermission(handle, true))) throw new Error('Write permission is required to edit and save the file.')
  const text = await readBucketFile(handle)
  await setMeta(HANDLE_KEY, handle)
  await setMeta(SNAPSHOT_KEY, text)
  return { handle, text }
}

export async function createBucketFile(): Promise<{ handle: FileSystemFileHandle; text: string }> {
  if (!supportsBucketFileAccess()) throw new Error('This browser cannot create local files. Use desktop Chrome or Edge.')
  const handle = await window.showSaveFilePicker!({
    suggestedName: 'achievements.md',
    types: PICKER_TYPES,
  })
  const text = BUCKET_TEMPLATE
  await writeBucketFile(handle, text)
  await setMeta(HANDLE_KEY, handle)
  await setMeta(SNAPSHOT_KEY, text)
  return { handle, text }
}

export async function recordBucketSnapshot(text: string): Promise<void> {
  await setMeta(SNAPSHOT_KEY, text)
}

const DRAFT_KEY = 'career-desk.bucketDraft'

/** In-tab draft so switching app tabs does not lose unsaved Markdown. */
export function readBucketDraft(handleName: string, currentDiskText: string): string | null {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY)
    if (!raw) return null
    const draft = JSON.parse(raw) as { handleName?: unknown; text?: unknown; baseText?: unknown }
    if (draft.handleName !== handleName || typeof draft.text !== 'string' || draft.baseText !== currentDiskText) {
      return null
    }
    return draft.text
  } catch {
    return null
  }
}

export function writeBucketDraft(handleName: string, text: string, baseText: string): void {
  try {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ handleName, text, baseText }))
  } catch {
    // Draft recovery is best-effort; saving to disk still works.
  }
}

export function clearBucketDraft(): void {
  try {
    sessionStorage.removeItem(DRAFT_KEY)
  } catch {
    // Ignore unavailable sessionStorage.
  }
}

/** Reads the current disk copy for an AI request. Throws a user-facing message when unavailable. */
export async function readBucketTextForAi(): Promise<string> {
  const session = await restoreBucketFile()
  if (!session) {
    throw new Error(
      'No bucket list is connected. Open the Bucket List tab, choose or create achievements.md, then try again.',
    )
  }
  if (session.needsPermission || session.text === null) {
    throw new Error(
      `Chrome needs permission to read ${session.handle.name}. Open the Bucket List tab and click "Allow file access", then try again.`,
    )
  }
  return session.text
}
