import { useMemo, useState } from 'react'
import { JobForm } from '../components/JobForm'
import { useApp } from '../appContext'
import type { Job } from '../types'

function formatSavedDate(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

function hostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

function excerpt(text: string, length = 180): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  return clean.length > length ? `${clean.slice(0, length).trimEnd()}...` : clean
}

export function JobsPage() {
  const { jobs, cvs, profile, saveJob } = useApp()
  const [formOpen, setFormOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const sortedJobs = useMemo(
    () => [...jobs].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [jobs],
  )
  const cvJobIds = useMemo(() => new Set(cvs.map((cv) => cv.jobId)), [cvs])

  async function handleCreate(job: Job) {
    setError(null)
    await saveJob(job)
    setFormOpen(false)
    window.location.hash = `#/jobs/${encodeURIComponent(job.id)}`
  }

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Saved vacancies</p>
          <h1>Job board</h1>
          <p className="page-sub">
            Keep the roles worth applying to. Paste each job description, then generate and tailor a CV for that job.
          </p>
        </div>
        <button
          className={`btn ${formOpen ? 'btn-secondary' : 'btn-primary'}`}
          type="button"
          onClick={() => setFormOpen((open) => !open)}
        >
          {formOpen ? 'Cancel' : 'Add job'}
        </button>
      </header>

      {error ? (
        <div className="notice notice-error" role="alert">
          {error}
        </div>
      ) : null}

      {formOpen ? (
        <JobForm
          onCancel={() => setFormOpen(false)}
          onSaved={async (job) => {
            try {
              await handleCreate(job)
            } catch (saveError) {
              setError(saveError instanceof Error ? saveError.message : 'Could not save the job.')
              throw saveError
            }
          }}
        />
      ) : null}

      {sortedJobs.length === 0 && !formOpen ? (
        <div className="card empty-state">
          <div className="empty-icon" aria-hidden="true">
            JB
          </div>
          <h2>Your next tailored CV starts with a job</h2>
          <p>
            Set up your Profile and achievements file once, then save a vacancy here. The on-device AI drafts a CV from
            your real achievements and the job description.
          </p>
          <div className="setup-steps">
            <a className={`setup-step ${profile.fullName.trim() ? 'step-done' : ''}`} href="#/profile">
              <span className="step-number">{profile.fullName.trim() ? 'OK' : '1'}</span>
              <span>
                <strong>Complete your Profile</strong>
                <small>Contact details, work history, skills, and education.</small>
              </span>
            </a>
            <a className="setup-step" href="#/bucket">
              <span className="step-number">2</span>
              <span>
                <strong>Connect achievements.md</strong>
                <small>Group your strongest achievements under company headings.</small>
              </span>
            </a>
            <div className="setup-step">
              <span className="step-number">3</span>
              <span>
                <strong>Add a job and paste its description</strong>
                <small>Then generate a CV and refine it in the LaTeX editor.</small>
              </span>
            </div>
          </div>
          <div className="button-row">
            <button className="btn btn-primary" type="button" onClick={() => setFormOpen(true)}>
              Add your first job
            </button>
            {!profile.fullName.trim() ? (
              <a className="btn btn-secondary" href="#/profile">
                Set up Profile
              </a>
            ) : null}
          </div>
        </div>
      ) : null}

      {sortedJobs.length > 0 ? (
        <div className="job-list">
          {sortedJobs.map((job) => {
            const hasCv = cvJobIds.has(job.id)
            return (
              <article className="card job-row" key={job.id}>
                <div className="job-row-main">
                  <div className="job-row-title">
                    <h2>
                      <a href={`#/jobs/${encodeURIComponent(job.id)}`}>{job.title}</a>
                    </h2>
                    <span className={`badge ${hasCv ? 'badge-ok' : 'badge-neutral'}`}>{hasCv ? 'CV ready' : 'No CV yet'}</span>
                  </div>
                  <p className="job-company">{job.company}</p>
                  <p className="job-excerpt">{excerpt(job.description)}</p>
                  <p className="job-meta">
                    <span>{hostname(job.url)}</span>
                    <span>Saved {formatSavedDate(job.updatedAt)}</span>
                  </p>
                </div>
                <div className="job-row-actions">
                  <a className="btn btn-secondary btn-sm" href={`#/jobs/${encodeURIComponent(job.id)}`}>
                    Open job
                  </a>
                  {hasCv ? (
                    <a className="btn btn-primary btn-sm" href={`#/jobs/${encodeURIComponent(job.id)}/cv`}>
                      Open CV
                    </a>
                  ) : null}
                </div>
              </article>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}
