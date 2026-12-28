import { useEffect, useMemo, useState } from 'react'
import { CodeEditor } from '../components/CodeEditor'
import {
  clearBucketDraft,
  createBucketFile,
  grantBucketFilePermission,
  hasWritePermission,
  pickBucketFile,
  readBucketDraft,
  readBucketFile,
  recordBucketSnapshot,
  restoreBucketFile,
  supportsBucketFileAccess,
  writeBucketDraft,
  writeBucketFile,
} from '../lib/bucketFile'
import { matchAchievements, normalizeCompany, parseBucketList } from '../lib/bucketList'
import { useApp } from '../appContext'

type Busy = null | 'open' | 'create' | 'grant' | 'save' | 'reload'

export function BucketListPage() {
  const { profile } = useApp()
  const supported = supportsBucketFileAccess()
  const [loading, setLoading] = useState(true)
  const [handle, setHandle] = useState<FileSystemFileHandle | null>(null)
  const [needsPermission, setNeedsPermission] = useState(false)
  const [text, setText] = useState('')
  const [diskText, setDiskText] = useState<string | null>(null)
  const [dirty, setDirty] = useState(false)
  const [restoredDraft, setRestoredDraft] = useState(false)
  const [conflict, setConflict] = useState<string | null>(null)
  const [busy, setBusy] = useState<Busy>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  function applyLoadedFile(nextHandle: FileSystemFileHandle, loadedText: string) {
    setHandle(nextHandle)
    setNeedsPermission(false)
    setConflict(null)
    setError(null)
    const draft = readBucketDraft(nextHandle.name, loadedText)
    if (draft !== null && draft !== loadedText) {
      setText(draft)
      setDiskText(loadedText)
      setDirty(true)
      setRestoredDraft(true)
    } else {
      setText(loadedText)
      setDiskText(loadedText)
      setDirty(false)
      setRestoredDraft(false)
      clearBucketDraft()
    }
  }

  useEffect(() => {
    let cancelled = false
    restoreBucketFile()
      .then((session) => {
        if (cancelled || !session) return
        setHandle(session.handle)
        if (session.needsPermission || session.text === null) {
          setNeedsPermission(true)
        } else {
          applyLoadedFile(session.handle, session.text)
        }
      })
      .catch((restoreError: unknown) => {
        if (!cancelled) {
          setError(restoreError instanceof Error ? restoreError.message : 'Could not reopen the bucket list file.')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!dirty) return
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [dirty])

  const parsed = useMemo(() => parseBucketList(text), [text])
  const { matched } = useMemo(() => matchAchievements(parsed, profile), [parsed, profile])
  const workKeys = useMemo(
    () => new Set(profile.work.map((work) => normalizeCompany(work.company)).filter(Boolean)),
    [profile.work],
  )
  const matchedCompanies = parsed.companies.filter((company) => workKeys.has(company.key)).length

  async function handleOpen() {
    if (dirty && !window.confirm('Discard unsaved changes and choose another file?')) return
    setBusy('open')
    setError(null)
    setNotice(null)
    try {
      const picked = await pickBucketFile()
      applyLoadedFile(picked.handle, picked.text)
      setNotice(`Opened ${picked.handle.name}.`)
    } catch (openError) {
      if (openError instanceof DOMException && openError.name === 'AbortError') return
      setError(openError instanceof Error ? openError.message : 'Could not open the file.')
    } finally {
      setBusy(null)
    }
  }

  async function handleCreate() {
    if (dirty && !window.confirm('Discard unsaved changes and create a new file?')) return
    setBusy('create')
    setError(null)
    setNotice(null)
    try {
      const created = await createBucketFile()
      applyLoadedFile(created.handle, created.text)
      setNotice(`Created ${created.handle.name}.`)
    } catch (createError) {
      if (createError instanceof DOMException && createError.name === 'AbortError') return
      setError(createError instanceof Error ? createError.message : 'Could not create the file.')
    } finally {
      setBusy(null)
    }
  }

  async function handleGrant() {
    if (!handle) return
    setBusy('grant')
    setError(null)
    setNotice(null)
    try {
      const loadedText = await grantBucketFilePermission(handle)
      if (loadedText === null) {
        setError('File access was not granted. Click "Allow file access" and approve the browser prompt.')
        return
      }
      applyLoadedFile(handle, loadedText)
      setNotice(`Reconnected to ${handle.name}.`)
    } catch (grantError) {
      setError(grantError instanceof Error ? grantError.message : 'Could not access the file.')
    } finally {
      setBusy(null)
    }
  }

  function handleTextChange(value: string) {
    setText(value)
    setDirty(true)
    setNotice(null)
    setError(null)
    setRestoredDraft(false)
    if (handle && diskText !== null) writeBucketDraft(handle.name, value, diskText)
  }

  async function attemptSave(force = false) {
    if (!handle) return
    setBusy('save')
    setError(null)
    setNotice(null)
    try {
      if (!(await hasWritePermission(handle, true))) {
        throw new Error('Write permission was not granted, so the file was not saved.')
      }
      if (!force) {
        const disk = await readBucketFile(handle)
        if (diskText === null || disk !== diskText) {
          setConflict(disk)
          return
        }
      }
      await writeBucketFile(handle, text)
      setDiskText(text)
      setDirty(false)
      setConflict(null)
      setRestoredDraft(false)
      await recordBucketSnapshot(text)
      clearBucketDraft()
      setNotice(`Saved to ${handle.name}.`)
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save the file.')
    } finally {
      setBusy(null)
    }
  }

  async function reloadFromDisk(skipConfirm = false) {
    if (!handle) return
    if (!skipConfirm && dirty && !window.confirm('Discard unsaved changes and reload the file from disk?')) return
    setBusy('reload')
    setError(null)
    setNotice(null)
    try {
      const disk = await readBucketFile(handle)
      setText(disk)
      setDiskText(disk)
      setDirty(false)
      setConflict(null)
      setRestoredDraft(false)
      clearBucketDraft()
      await recordBucketSnapshot(disk)
      setNotice('Reloaded from disk.')
    } catch (reloadError) {
      setError(reloadError instanceof Error ? reloadError.message : 'Could not read the file.')
    } finally {
      setBusy(null)
    }
  }

  if (loading) {
    return (
      <div className="page">
        <header className="page-head">
          <div>
            <p className="eyebrow">Achievement bank</p>
            <h1>Bucket list</h1>
          </div>
        </header>
        <div className="card empty-state">
          <p className="muted">Checking for your achievements file...</p>
        </div>
      </div>
    )
  }

  if (!handle || needsPermission) {
    return (
      <div className="page">
        <header className="page-head">
          <div>
            <p className="eyebrow">Achievement bank</p>
            <h1>Bucket list</h1>
            <p className="page-sub">
              Your achievements live in a plain Markdown file you own. The AI reads it when generating or updating a CV.
            </p>
          </div>
        </header>

        {!supported ? (
          <div className="notice notice-warn">
            This browser cannot open local files. Career Desk needs desktop Chrome or Edge for the bucket list.
          </div>
        ) : null}
        {error ? (
          <div className="notice notice-error" role="alert">
            {error}
          </div>
        ) : null}

        {handle && needsPermission ? (
          <div className="card empty-state">
            <div className="empty-icon" aria-hidden="true">
              MD
            </div>
            <h2>Reconnect {handle.name}</h2>
            <p>
              Chrome needs your permission again to read and write this file. Nothing is uploaded; the file stays on this
              computer.
            </p>
            <div className="button-row">
              <button className="btn btn-primary" type="button" onClick={() => void handleGrant()} disabled={busy !== null}>
                {busy === 'grant' ? 'Waiting for permission...' : 'Allow file access'}
              </button>
              <button className="btn btn-secondary" type="button" onClick={() => void handleOpen()} disabled={busy !== null}>
                Choose another file
              </button>
            </div>
          </div>
        ) : (
          <div className="card empty-state">
            <div className="empty-icon" aria-hidden="true">
              MD
            </div>
            <h2>Pick your achievements file</h2>
            <p>
              Open an existing <code>.md</code> file, or create a new <code>achievements.md</code> with a starter template.
              You edit raw Markdown here and save straight back to disk.
            </p>
            <div className="button-row">
              <button
                className="btn btn-primary"
                type="button"
                onClick={() => void handleOpen()}
                disabled={!supported || busy !== null}
              >
                {busy === 'open' ? 'Opening...' : 'Open .md file'}
              </button>
              <button
                className="btn btn-secondary"
                type="button"
                onClick={() => void handleCreate()}
                disabled={!supported || busy !== null}
              >
                {busy === 'create' ? 'Creating...' : 'Create achievements.md'}
              </button>
            </div>
            <div className="contract-card">
              <p className="contract-title">Markdown contract</p>
              <pre>{`## Company Name
- One achievement per top-level bullet
- Indented lines continue the bullet above`}</pre>
              <p>Only level-2 headings and top-level bullets are read. Other content is ignored with a warning.</p>
            </div>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Achievement bank</p>
          <h1>Bucket list</h1>
          <p className="page-sub">
            Raw Markdown, saved to your file on disk. Group achievements under company headings; matched bullets become
            AI sources for your CVs.
          </p>
        </div>
      </header>

      {error ? (
        <div className="notice notice-error" role="alert">
          {error}
        </div>
      ) : null}
      {notice ? (
        <div className="notice notice-ok" role="status">
          {notice}
        </div>
      ) : null}
      {restoredDraft ? (
        <div className="notice notice-info" role="status">
          Restored an unsaved draft from this tab. Save to write it to disk.
        </div>
      ) : null}
      {conflict !== null ? (
        <div className="notice notice-warn conflict-notice" role="alert">
          <div>
            <strong>The file changed on disk since it was loaded.</strong> Saving now would overwrite those external
            changes. Reload the disk copy, or overwrite it with your version.
          </div>
          <div className="button-row">
            <button className="btn btn-secondary btn-sm" type="button" onClick={() => void attemptSave(true)} disabled={busy !== null}>
              {busy === 'save' ? 'Overwriting...' : 'Overwrite disk file'}
            </button>
            <button className="btn btn-secondary btn-sm" type="button" onClick={() => void reloadFromDisk(true)} disabled={busy !== null}>
              {busy === 'reload' ? 'Reloading...' : 'Reload from disk'}
            </button>
          </div>
        </div>
      ) : null}

      <div className="bucket-toolbar card">
        <div className="file-identity">
          <span className="file-mark" aria-hidden="true">
            MD
          </span>
          <div>
            <strong>{handle.name}</strong>
            <span className={`status-dot ${dirty ? 'status-dirty' : 'status-saved'}`}>
              {dirty ? 'Unsaved changes' : 'Saved to disk'}
            </span>
          </div>
        </div>
        <div className="button-row">
          <button className="btn btn-ghost btn-sm" type="button" onClick={() => void handleOpen()} disabled={busy !== null}>
            {busy === 'open' ? 'Opening...' : 'Choose another file'}
          </button>
          <button className="btn btn-secondary btn-sm" type="button" onClick={() => void reloadFromDisk()} disabled={busy !== null}>
            {busy === 'reload' ? 'Reloading...' : 'Reload'}
          </button>
          <button
            className="btn btn-primary btn-sm"
            type="button"
            onClick={() => void attemptSave()}
            disabled={!dirty || busy !== null}
          >
            {busy === 'save' ? 'Saving...' : 'Save'}
          </button>
        </div>
      </div>

      <div className="bucket-layout">
        <section className="card editor-card">
          <div className="editor-card-head">
            <div>
              <h2>Markdown</h2>
              <p>Ctrl/Cmd + S saves. Edits stay in this tab until you save.</p>
            </div>
          </div>
          <CodeEditor
            value={text}
            onChange={handleTextChange}
            language="markdown"
            onSave={() => void attemptSave()}
            ariaLabel="Achievements Markdown editor"
            className="bucket-editor"
          />
        </section>

        <aside className="bucket-insights">
          <div className="insight-grid">
            <div className="insight-card">
              <span className="insight-value">
                {matchedCompanies}/{parsed.companies.length}
              </span>
              <span className="insight-label">companies matched</span>
            </div>
            <div className="insight-card">
              <span className="insight-value">{parsed.achievementCount}</span>
              <span className="insight-label">achievements parsed</span>
            </div>
            <div className="insight-card">
              <span className="insight-value">{matched.length}</span>
              <span className="insight-label">usable by AI</span>
            </div>
          </div>

          <div className="card insight-card-list">
            <h2>Parsed companies</h2>
            {parsed.companies.length === 0 ? (
              <p className="empty-inline">No "## Company" headings found yet.</p>
            ) : (
              <ul className="company-list">
                {parsed.companies.map((company) => {
                  const isMatched = workKeys.has(company.key)
                  return (
                    <li key={company.key} className={isMatched ? '' : 'company-unmatched'}>
                      <div className="company-row">
                        <strong>{company.name}</strong>
                        <span className={`badge ${isMatched ? 'badge-ok' : 'badge-warn'}`}>
                          {isMatched ? `${company.achievements.length} bulle${company.achievements.length === 1 ? 't' : 'ts'}` : 'No Profile role'}
                        </span>
                      </div>
                      {!isMatched ? (
                        <p className="company-help">
                          Add a role with this company name in Profile, or rename the heading. These bullets are ignored
                          by the AI until then.
                        </p>
                      ) : company.achievements.length === 0 ? (
                        <p className="company-help">This section has no top-level bullets yet.</p>
                      ) : null}
                    </li>
                  )
                })}
              </ul>
            )}
            {profile.work.length === 0 ? (
              <p className="company-help">
                Your Profile has no work history yet. <a href="#/profile">Add a role</a> so achievements can match.
              </p>
            ) : null}
          </div>

          <div className="card insight-card-list">
            <h2>Parser warnings</h2>
            {parsed.warnings.length === 0 ? (
              <p className="empty-inline">No parsing warnings.</p>
            ) : (
              <ul className="warning-list">
                {parsed.warnings.slice(0, 20).map((warning, index) => (
                  <li key={`${warning.line}-${index}`}>
                    <span className="warning-line">Line {warning.line}</span>
                    {warning.message}
                  </li>
                ))}
                {parsed.warnings.length > 20 ? (
                  <li className="muted">...and {parsed.warnings.length - 20} more warnings.</li>
                ) : null}
              </ul>
            )}
          </div>

          <div className="card insight-card-list">
            <h2>Formatting rules</h2>
            <ul className="rule-list">
              <li>
                <code>## Company</code> starts a company section. Duplicate headings are merged.
              </li>
              <li>
                Top-level <code>-</code>, <code>*</code>, or <code>+</code> bullets are achievements.
              </li>
              <li>Indented non-bullet lines continue the bullet above.</li>
              <li>Nested bullets, numbered lists, and other headings are ignored with a warning.</li>
              <li>Bullets are plain text: inline Markdown such as **bold** appears literally in LaTeX.</li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  )
}
