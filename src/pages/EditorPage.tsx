import { useCallback, useEffect, useRef, useState } from 'react'
import { AiNotice } from '../components/AiStatus'
import { CodeEditor } from '../components/CodeEditor'
import { ReviewModal } from '../components/ReviewModal'
import { AiError, proposalToContent, requestProposal } from '../lib/ai'
import { readBucketTextForAi } from '../lib/bucketFile'
import { parseBucketList } from '../lib/bucketList'
import { CompileError, compileLatex } from '../lib/compiler'
import { renderLatex } from '../lib/latex'
import { useApp } from '../appContext'
import type { Cv, CvProposal, Job } from '../types'

function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function triggerDownloadFromUrl(url: string, filename: string) {
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
}

function triggerDownloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  triggerDownloadFromUrl(url, filename)
  window.setTimeout(() => URL.revokeObjectURL(url), 1500)
}

export function EditorPage({ jobId }: { jobId: string }) {
  const { jobs, cvs } = useApp()
  const job = jobs.find((item) => item.id === jobId)
  const cv = cvs.find((item) => item.jobId === jobId)

  if (!job) {
    return (
      <div className="page">
        <div className="card empty-state">
          <h2>Job not found</h2>
          <p>This job may have been deleted from this browser.</p>
          <a className="btn btn-primary" href="#/jobs">
            Back to Job board
          </a>
        </div>
      </div>
    )
  }

  if (!cv) {
    return (
      <div className="page">
        <div className="card empty-state">
          <h2>No CV for this job yet</h2>
          <p>
            Generate a CV for <strong>{job.title}</strong> at <strong>{job.company}</strong> from the job page; it will
            open here in the LaTeX editor.
          </p>
          <a className="btn btn-primary" href={`#/jobs/${encodeURIComponent(job.id)}`}>
            Back to job
          </a>
        </div>
      </div>
    )
  }

  return <EditorWorkspace key={job.id} job={job} initialCv={cv} />
}

function EditorWorkspace({ job, initialCv }: { job: Job; initialCv: Cv }) {
  const { profile, ai, refreshAi, saveCv } = useApp()

  const [cv, setCv] = useState<Cv>(initialCv)
  const cvRef = useRef<Cv>(initialCv)
  const [tex, setTex] = useState(initialCv.tex)

  const [aiError, setAiError] = useState<string | null>(null)
  const [updating, setUpdating] = useState(false)
  const [aiProgress, setAiProgress] = useState('')
  const [proposal, setProposal] = useState<CvProposal | null>(null)
  const [reviewOpen, setReviewOpen] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const [compiling, setCompiling] = useState(false)
  const [compileProgress, setCompileProgress] = useState('')
  const [compileError, setCompileError] = useState<{ message: string; log: string } | null>(null)
  const [pdfUrl, setPdfUrl] = useState<string | null>(null)
  const [lastCompiledTex, setLastCompiledTex] = useState<string | null>(null)

  const mountedRef = useRef(true)
  const pdfUrlRef = useRef<string | null>(null)
  const initialTexRef = useRef(initialCv.tex)
  const compileSeqRef = useRef(0)

  const runCompile = useCallback(async (source: string) => {
    const seq = ++compileSeqRef.current
    setCompiling(true)
    setCompileError(null)
    setCompileProgress('Starting the TeX engine...')
    try {
      const result = await compileLatex(source, (message) => {
        if (mountedRef.current && seq === compileSeqRef.current) setCompileProgress(message)
      })
      if (!mountedRef.current || seq !== compileSeqRef.current) return
      const blob = new Blob([result.pdf], { type: 'application/pdf' })
      const url = URL.createObjectURL(blob)
      if (pdfUrlRef.current) URL.revokeObjectURL(pdfUrlRef.current)
      pdfUrlRef.current = url
      setPdfUrl(url)
      setLastCompiledTex(source)
    } catch (error) {
      if (!mountedRef.current || seq !== compileSeqRef.current) return
      if (error instanceof CompileError) {
        setCompileError({ message: error.message, log: error.log })
      } else {
        setCompileError({
          message: error instanceof Error ? error.message : 'LaTeX compilation failed.',
          log: '',
        })
      }
    } finally {
      if (mountedRef.current && seq === compileSeqRef.current) setCompiling(false)
    }
  }, [])

  useEffect(() => {
    mountedRef.current = true
    void runCompile(initialTexRef.current)
    return () => {
      mountedRef.current = false
      if (pdfUrlRef.current) {
        URL.revokeObjectURL(pdfUrlRef.current)
        pdfUrlRef.current = null
      }
    }
  }, [runCompile])

  function handleTexChange(nextTex: string) {
    setTex(nextTex)
    setSaveError(null)
    const updated: Cv = {
      ...cvRef.current,
      tex: nextTex,
      texDirty: true,
      updatedAt: new Date().toISOString(),
    }
    cvRef.current = updated
    setCv(updated)
    void saveCv(updated).catch((error: unknown) => {
      if (mountedRef.current) {
        setSaveError(error instanceof Error ? error.message : 'Could not save the LaTeX changes in this browser.')
      }
    })
  }

  async function handleRegenerate() {
    const current = cvRef.current
    if (!current.texDirty) return
    if (!window.confirm('Discard your manual LaTeX edits and regenerate the .tex from the structured CV content?')) {
      return
    }
    const newTex = renderLatex(profile, current.content)
    const updated: Cv = {
      ...current,
      tex: newTex,
      texDirty: false,
      updatedAt: new Date().toISOString(),
    }
    setSaveError(null)
    try {
      await saveCv(updated)
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Could not save the regenerated LaTeX.')
      return
    }
    cvRef.current = updated
    setCv(updated)
    setTex(newTex)
    void runCompile(newTex)
  }

  async function handleUpdate() {
    setAiError(null)
    if (!profile.fullName.trim() || profile.work.length === 0) {
      setAiError('Complete your Profile (full name and at least one work entry) before updating the CV.')
      return
    }
    setUpdating(true)
    setAiProgress('Reading achievements.md...')
    try {
      const bucketText = await readBucketTextForAi()
      const parsed = parseBucketList(bucketText)
      setAiProgress('Preparing on-device AI...')
      const nextProposal = await requestProposal(
        {
          mode: 'update',
          job,
          profile,
          parsedBucketList: parsed,
          currentContent: cvRef.current.content,
        },
        (fraction) => {
          setAiProgress(
            fraction < 1
              ? `Downloading on-device model... ${Math.round(fraction * 100)}%`
              : 'Drafting CV updates...',
          )
        },
      )
      setProposal(nextProposal)
      setReviewOpen(true)
    } catch (error) {
      setAiError(error instanceof Error ? error.message : 'Could not update the CV.')
      if (error instanceof AiError && error.code === 'unavailable') void refreshAi()
    } finally {
      setUpdating(false)
      setAiProgress('')
    }
  }

  async function applyUpdate(): Promise<boolean> {
    if (!proposal) return false
    if (cvRef.current.texDirty) {
      const confirmed = window.confirm(
        'Applying this proposal will replace your hand-edited LaTeX (.tex) file. Continue?',
      )
      if (!confirmed) return false
    }
    const content = proposalToContent(proposal)
    const newTex = renderLatex(profile, content)
    const updated: Cv = {
      ...cvRef.current,
      content,
      tex: newTex,
      texDirty: false,
      updatedAt: new Date().toISOString(),
    }
    await saveCv(updated)
    cvRef.current = updated
    setCv(updated)
    setTex(newTex)
    setProposal(null)
    setReviewOpen(false)
    void runCompile(newTex)
    return true
  }

  function discardProposal() {
    setReviewOpen(false)
    setProposal(null)
  }

  const profileIncomplete = !profile.fullName.trim() || profile.work.length === 0
  const canUpdate =
    !updating && ai.status !== 'unavailable' && ai.status !== 'checking' && !profileIncomplete
  const previewStale = lastCompiledTex !== null && lastCompiledTex !== tex
  const fileNameBase = slugify(`${profile.fullName || 'candidate'} ${job.company || 'cv'}`) || 'cv'
  const jobLabel = `${job.title} · ${job.company}`

  function handleDownloadPdf() {
    if (!pdfUrl) return
    triggerDownloadFromUrl(pdfUrl, `${fileNameBase}-cv.pdf`)
  }

  function handleDownloadTex() {
    triggerDownloadBlob(new Blob([tex], { type: 'text/x-tex' }), `${fileNameBase}-cv.tex`)
  }

  return (
    <div className="page page-wide editor-page">
      <div className="editor-topbar">
        <div>
          <a className="back-link" href={`#/jobs/${encodeURIComponent(job.id)}`}>
            ← {job.title} at {job.company}
          </a>
          <p className="eyebrow">LaTeX CV editor</p>
          <h1>{job.title}</h1>
        </div>
        <div className="editor-actions">
          {cv.texDirty ? (
            <button
              className="btn btn-secondary"
              type="button"
              onClick={() => void handleRegenerate()}
              disabled={updating || compiling}
              title="Replace hand-edited LaTeX with a fresh render of the structured CV content"
            >
              Regenerate .tex
            </button>
          ) : null}
          <button
            className="btn btn-primary"
            type="button"
            onClick={() => void handleUpdate()}
            disabled={!canUpdate}
          >
            {updating ? 'Updating CV...' : 'Update with AI'}
          </button>
        </div>
      </div>

      {updating ? (
        <div className="ai-progress" role="status">
          <span className="spinner" aria-hidden="true" />
          <span>{aiProgress || 'Working on your update...'}</span>
        </div>
      ) : null}
      {saveError ? (
        <div className="notice notice-error" role="alert">
          {saveError}
        </div>
      ) : null}
      {aiError ? (
        <div className="notice notice-error" role="alert">
          {aiError}
        </div>
      ) : null}
      {profileIncomplete && ai.status !== 'unavailable' ? (
        <div className="notice notice-info">
          Update with AI needs your full name and at least one work entry. <a href="#/profile">Complete Profile</a>.
        </div>
      ) : null}
      {cv.texDirty ? (
        <div className="notice notice-warn">
          This .tex has manual edits. An AI update starts from the structured CV content, not from your hand edits, and
          will ask before replacing them.
        </div>
      ) : null}
      <AiNotice />

      <div className="editor-grid">
        <section className="card editor-pane">
          <div className="pane-head">
            <div>
              <h2>LaTeX source</h2>
              <p>Changes save automatically in this browser. Download the .tex to keep a copy.</p>
            </div>
            <span className={`badge ${cv.texDirty ? 'badge-warm' : 'badge-ok'}`}>
              {cv.texDirty ? 'Manual edits' : 'Generated'}
            </span>
          </div>
          <CodeEditor
            value={tex}
            onChange={handleTexChange}
            language="latex"
            ariaLabel="CV LaTeX source editor"
            className="cv-code-editor"
          />
        </section>

        <section className="card preview-pane">
          <div className="pane-head preview-head">
            <div>
              <h2>PDF preview</h2>
              <p>Compiled locally in your browser with WebAssembly.</p>
            </div>
            <div className="button-row">
              <button
                className="btn btn-secondary btn-sm"
                type="button"
                onClick={() => void runCompile(tex)}
                disabled={compiling}
              >
                {compiling ? 'Compiling...' : 'Compile'}
              </button>
              <button
                className="btn btn-ghost btn-sm"
                type="button"
                onClick={handleDownloadPdf}
                disabled={!pdfUrl || previewStale || compiling}
                title={previewStale ? 'Compile to refresh the PDF before downloading' : undefined}
              >
                Download PDF
              </button>
              <button className="btn btn-ghost btn-sm" type="button" onClick={handleDownloadTex}>
                Download .tex
              </button>
            </div>
          </div>

          {previewStale && !compiling && !compileError ? (
            <div className="preview-stale" role="status">
              Source changed since the last compile. Click Compile to refresh the preview.
            </div>
          ) : null}

          <div className="preview-body">
            {compileError ? (
              <div className="compile-error" role="alert">
                <h3>Compilation failed</h3>
                <p>{compileError.message}</p>
                {compileError.log ? (
                  <details>
                    <summary>Compiler log</summary>
                    <pre>{compileError.log}</pre>
                  </details>
                ) : null}
                <button className="btn btn-secondary btn-sm" type="button" onClick={() => void runCompile(tex)}>
                  Try again
                </button>
              </div>
            ) : pdfUrl ? (
              <iframe className="pdf-frame" title="CV PDF preview" src={`${pdfUrl}#navpanes=0&view=FitH`} />
            ) : (
              <div className="preview-placeholder">
                {compiling ? (
                  <>
                    <span className="spinner spinner-lg" aria-hidden="true" />
                    <strong>Preparing your preview...</strong>
                    <span>{compileProgress || 'Loading the TeX engine.'}</span>
                    <span className="placeholder-note">
                      The first compile downloads and caches the TeX runtime; later compiles are faster.
                    </span>
                  </>
                ) : (
                  <>
                    <strong>No PDF yet</strong>
                    <span>Click Compile to render the LaTeX source.</span>
                  </>
                )}
              </div>
            )}

            {compiling && pdfUrl && !compileError ? (
              <div className="preview-overlay" role="status">
                <span className="spinner" aria-hidden="true" />
                <span>{compileProgress || 'Compiling...'}</span>
              </div>
            ) : null}
          </div>
        </section>
      </div>

      {reviewOpen && proposal ? (
        <ReviewModal
          mode="update"
          jobLabel={jobLabel}
          profile={profile}
          proposal={proposal}
          current={cv.content}
          manualEdits={cv.texDirty}
          onApply={applyUpdate}
          onDiscard={discardProposal}
        />
      ) : null}
    </div>
  )
}
