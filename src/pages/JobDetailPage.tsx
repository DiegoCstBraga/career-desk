import { useMemo, useState } from 'react'
import { AiNotice } from '../components/AiStatus'
import { JobForm } from '../components/JobForm'
import { ReviewModal } from '../components/ReviewModal'
import { AiError, proposalToContent, requestProposal } from '../lib/ai'
import { readBucketTextForAi } from '../lib/bucketFile'
import { parseBucketList } from '../lib/bucketList'
import { renderLatex } from '../lib/latex'
import { useApp } from '../appContext'
import type { Cv, CvProposal, Job } from '../types'

function formatDate(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

export function JobDetailPage({ jobId }: { jobId: string }) {
  const { jobs, cvs, profile, ai, refreshAi, saveJob, removeJob, saveCv } = useApp()
  const job = jobs.find((item) => item.id === jobId)
  const cv = cvs.find((item) => item.jobId === jobId)
  const [editing, setEditing] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [progress, setProgress] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [proposal, setProposal] = useState<CvProposal | null>(null)
  const [reviewOpen, setReviewOpen] = useState(false)

  const missing = useMemo(() => {
    const items: string[] = []
    if (!profile.fullName.trim()) items.push('your full name')
    if (profile.work.length === 0) items.push('at least one work entry')
    return items
  }, [profile])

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

  async function handleEditSave(next: Job) {
    setError(null)
    try {
      await saveJob(next)
      setEditing(false)
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save the job.')
      throw saveError
    }
  }

  async function handleDelete(current: Job) {
    const message = cv
      ? `Delete "${current.title}" at ${current.company} and its CV? This cannot be undone.`
      : `Delete "${current.title}" at ${current.company}? This cannot be undone.`
    if (!window.confirm(message)) return
    setDeleting(true)
    setError(null)
    try {
      await removeJob(current.id)
      window.location.hash = '#/jobs'
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Could not delete the job.')
      setDeleting(false)
    }
  }

  async function handleGenerate(current: Job) {
    setError(null)
    if (missing.length > 0) {
      setError(`Complete your Profile first: add ${missing.join(' and ')}.`)
      return
    }
    setGenerating(true)
    setProgress('Reading achievements.md...')
    try {
      const bucketText = await readBucketTextForAi()
      const parsed = parseBucketList(bucketText)
      setProgress('Preparing on-device AI...')
      const nextProposal = await requestProposal(
        { mode: 'generate', job: current, profile, parsedBucketList: parsed },
        (fraction) => {
          setProgress(
            fraction < 1
              ? `Downloading on-device model... ${Math.round(fraction * 100)}%`
              : 'Drafting your CV...',
          )
        },
      )
      setProposal(nextProposal)
      setReviewOpen(true)
    } catch (generateError) {
      setError(generateError instanceof Error ? generateError.message : 'Could not generate a CV.')
      if (generateError instanceof AiError && generateError.code === 'unavailable') void refreshAi()
    } finally {
      setGenerating(false)
      setProgress('')
    }
  }

  async function applyGenerate(current: Job): Promise<boolean> {
    if (!proposal) return false
    const content = proposalToContent(proposal)
    const tex = renderLatex(profile, content)
    const now = new Date().toISOString()
    const nextCv: Cv = {
      jobId: current.id,
      content,
      tex,
      texDirty: false,
      createdAt: now,
      updatedAt: now,
    }
    await saveCv(nextCv)
    setReviewOpen(false)
    setProposal(null)
    window.location.hash = `#/jobs/${encodeURIComponent(current.id)}/cv`
    return true
  }

  function discardProposal() {
    setReviewOpen(false)
    setProposal(null)
  }

  if (editing) {
    return (
      <div className="page">
        <a className="back-link" href={`#/jobs/${encodeURIComponent(job.id)}`}>
          ← Back to job
        </a>
        <JobForm initial={job} onSaved={handleEditSave} onCancel={() => setEditing(false)} />
      </div>
    )
  }

  const canGenerate = !generating && ai.status !== 'unavailable' && ai.status !== 'checking' && missing.length === 0
  const bulletCount = cv?.content.experience.reduce((total, entry) => total + entry.bullets.length, 0) ?? 0
  const jobLabel = `${job.title} · ${job.company}`

  return (
    <div className="page">
      <a className="back-link" href="#/jobs">
        ← Job board
      </a>

      <header className="page-head job-detail-head">
        <div>
          <p className="eyebrow">{job.company}</p>
          <h1>{job.title}</h1>
          <p className="meta-line">
            <a href={job.url} target="_blank" rel="noreferrer" className="external-link">
              Open vacancy ↗
            </a>
            <span>Saved {formatDate(job.updatedAt)}</span>
          </p>
        </div>
        <div className="button-row">
          <button className="btn btn-secondary" type="button" onClick={() => setEditing(true)}>
            Edit job
          </button>
          <button
            className="btn btn-ghost danger-text"
            type="button"
            onClick={() => void handleDelete(job)}
            disabled={deleting}
          >
            {deleting ? 'Deleting...' : 'Delete'}
          </button>
        </div>
      </header>

      {error ? (
        <div className="notice notice-error" role="alert">
          {error}
        </div>
      ) : null}

      <div className="job-detail-grid">
        <section className="card jd-card">
          <div className="card-head">
            <div>
              <h2>Job description</h2>
              <p>Pasted by you. Nothing was fetched from the vacancy URL.</p>
            </div>
          </div>
          <div className="jd-text">{job.description}</div>
        </section>

        <aside className="job-aside">
          <section className="card cv-panel">
            <div className="cv-panel-head">
              <div>
                <p className="eyebrow">Tailored CV</p>
                <h2>{cv ? 'CV ready' : 'No CV yet'}</h2>
              </div>
              <span className={`badge ${cv ? (cv.texDirty ? 'badge-warm' : 'badge-ok') : 'badge-neutral'}`}>
                {cv ? (cv.texDirty ? 'Manual LaTeX edits' : 'Generated') : 'Not generated'}
              </span>
            </div>

            {cv ? (
              <>
                <p className="cv-panel-copy">
                  Generated for this job. Review the structuring, tailor it again against the job description, or edit the
                  LaTeX directly.
                </p>
                <dl className="mini-stats">
                  <div>
                    <dt>Bullets</dt>
                    <dd>{bulletCount}</dd>
                  </div>
                  <div>
                    <dt>Roles</dt>
                    <dd>{cv.content.experience.length}</dd>
                  </div>
                  <div>
                    <dt>Skills</dt>
                    <dd>{cv.content.skills.length}</dd>
                  </div>
                </dl>
                <p className="cv-panel-date">Updated {formatDate(cv.updatedAt)}</p>
                <a className="btn btn-primary btn-block" href={`#/jobs/${encodeURIComponent(job.id)}/cv`}>
                  Open CV editor
                </a>
              </>
            ) : (
              <>
                <p className="cv-panel-copy">
                  The on-device AI will select and rewrite achievements for this job. You review the proposal before
                  anything is saved.
                </p>
                <AiNotice />
                {missing.length > 0 ? (
                  <div className="notice notice-warn">
                    Complete <a href="#/profile">Profile</a> first: add {missing.join(' and ')}.
                  </div>
                ) : null}
                {generating ? (
                  <div className="ai-progress" role="status">
                    <span className="spinner" aria-hidden="true" />
                    <span>{progress || 'Working on your CV...'}</span>
                  </div>
                ) : null}
                <button
                  className="btn btn-primary btn-block"
                  type="button"
                  onClick={() => void handleGenerate(job)}
                  disabled={!canGenerate}
                >
                  {generating ? 'Generating...' : 'Generate CV'}
                </button>
                {ai.status === 'unavailable' ? (
                  <p className="panel-note">Generate and Update need on-device AI. Everything else still works.</p>
                ) : (
                  <p className="panel-note">
                    Uses your Profile and the matched companies in your bucket list. If the bucket file is not connected,
                    you will be sent there first.
                  </p>
                )}
              </>
            )}
          </section>

          <section className="card job-facts">
            <h2>Job facts</h2>
            <dl>
              <div>
                <dt>Company</dt>
                <dd>{job.company}</dd>
              </div>
              <div>
                <dt>Vacancy URL</dt>
                <dd>
                  <a href={job.url} target="_blank" rel="noreferrer" className="external-link">
                    {job.url}
                  </a>
                </dd>
              </div>
              <div>
                <dt>Description length</dt>
                <dd>{job.description.length.toLocaleString()} characters</dd>
              </div>
            </dl>
          </section>
        </aside>
      </div>

      {reviewOpen && proposal ? (
        <ReviewModal
          mode="generate"
          jobLabel={jobLabel}
          profile={profile}
          proposal={proposal}
          onApply={() => applyGenerate(job)}
          onDiscard={discardProposal}
        />
      ) : null}
    </div>
  )
}
