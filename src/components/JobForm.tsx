import { useState, type FormEvent } from 'react'
import { newId } from '../lib/id'
import type { Job } from '../types'

type Props = {
  initial?: Job
  onSaved: (job: Job) => void | Promise<void>
  onCancel: () => void
}

function normalizeHttpUrl(value: string): string | null {
  let candidate = value.trim()
  if (!candidate) return null
  if (!/^[a-z][a-z0-9+.-]*:/i.test(candidate)) candidate = `https://${candidate}`
  try {
    const url = new URL(candidate)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null
  } catch {
    return null
  }
}

export function JobForm({ initial, onSaved, onCancel }: Props) {
  const [title, setTitle] = useState(initial?.title ?? '')
  const [company, setCompany] = useState(initial?.company ?? '')
  const [url, setUrl] = useState(initial?.url ?? '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)

    const cleanTitle = title.trim()
    const cleanCompany = company.trim()
    const cleanUrl = normalizeHttpUrl(url)
    const cleanDescription = description.trim()

    if (!cleanTitle) return setError('Add a job title.')
    if (!cleanCompany) return setError('Add the company name.')
    if (!cleanUrl) return setError('Enter a valid http(s) vacancy URL.')
    if (!cleanDescription) return setError('Paste the job description so the AI can tailor a CV.')

    const now = new Date().toISOString()
    const job: Job = initial
      ? {
          ...initial,
          title: cleanTitle,
          company: cleanCompany,
          url: cleanUrl,
          description: cleanDescription,
          updatedAt: now,
        }
      : {
          id: newId('job'),
          title: cleanTitle,
          company: cleanCompany,
          url: cleanUrl,
          description: cleanDescription,
          createdAt: now,
          updatedAt: now,
        }

    setSaving(true)
    try {
      await onSaved(job)
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save the job.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="card form-card" onSubmit={handleSubmit} noValidate>
      <div className="card-head">
        <div>
          <h2>{initial ? 'Edit job' : 'Add a job'}</h2>
          <p>Save the vacancy link and paste its description. Nothing is fetched from the URL.</p>
        </div>
      </div>
      {error ? (
        <div className="notice notice-error" role="alert">
          {error}
        </div>
      ) : null}
      <div className="form-grid">
        <label className="field">
          <span className="field-label">Job title</span>
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Senior Backend Engineer"
            autoFocus={!initial}
          />
        </label>
        <label className="field">
          <span className="field-label">Company</span>
          <input
            value={company}
            onChange={(event) => setCompany(event.target.value)}
            placeholder="Acme Corp"
          />
        </label>
        <label className="field field-wide">
          <span className="field-label">Vacancy URL</span>
          <input
            type="url"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="https://jobs.example.com/backend-engineer"
          />
          <span className="field-hint">Kept as a link on the job. Only http and https addresses are accepted.</span>
        </label>
        <label className="field field-wide">
          <span className="field-label">Job description</span>
          <textarea
            rows={11}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Paste the full vacancy description here: responsibilities, requirements, nice-to-haves..."
          />
          <span className="field-hint">
            Pasted manually. This text goes to the on-device AI when you generate or update the CV.
          </span>
        </label>
      </div>
      <div className="form-actions">
        <button className="btn btn-ghost" type="button" onClick={onCancel} disabled={saving}>
          Cancel
        </button>
        <button className="btn btn-primary" type="submit" disabled={saving}>
          {saving ? 'Saving...' : initial ? 'Save changes' : 'Add job'}
        </button>
      </div>
    </form>
  )
}
