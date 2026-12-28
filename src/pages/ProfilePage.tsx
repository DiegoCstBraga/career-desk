import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react'
import { newId } from '../lib/id'
import { mergeImportedProfile, readLinkedInPdf, type ImportMergeResult } from '../lib/linkedinPdf'
import { useApp } from '../appContext'
import type { EducationEntry, LinkItem, Profile, WorkEntry } from '../types'

function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : pluralForm}`
}

function importSummary(fileName: string, result: ImportMergeResult): string {
  const parts: string[] = []
  if (result.filled > 0) parts.push(`filled ${plural(result.filled, 'blank field')}`)
  if (result.addedLinks > 0) parts.push(`added ${plural(result.addedLinks, 'link')}`)
  if (result.addedSkills > 0) parts.push(`added ${plural(result.addedSkills, 'skill')}`)
  if (result.addedWork > 0) parts.push(`added ${plural(result.addedWork, 'role')}`)
  if (result.addedEducation > 0) parts.push(`added ${plural(result.addedEducation, 'education entry', 'education entries')}`)
  if (parts.length === 0) return `Nothing new to add from ${fileName}. Existing profile values were kept.`
  return `Imported ${fileName}: ${parts.join(', ')}. Existing values were kept.`
}

function Field({
  label,
  hint,
  wide = false,
  children,
}: {
  label: string
  hint?: string
  wide?: boolean
  children: ReactNode
}) {
  return (
    <label className={`field ${wide ? 'field-wide' : ''}`}>
      <span className="field-label">{label}</span>
      {children}
      {hint ? <span className="field-hint">{hint}</span> : null}
    </label>
  )
}

function parseSkillsInput(text: string): string[] {
  const seen = new Set<string>()
  const skills: string[] = []
  for (const part of text.split(',')) {
    const skill = part.trim()
    const key = skill.toLowerCase()
    if (!skill || seen.has(key)) continue
    seen.add(key)
    skills.push(skill)
  }
  return skills
}

export function ProfilePage() {
  const { profile: storedProfile, saveProfile } = useApp()
  const [draft, setDraft] = useState<Profile>(() => structuredClone(storedProfile))
  const [skillsText, setSkillsText] = useState(() => storedProfile.skills.join(', '))
  const [dirty, setDirty] = useState(false)
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [importing, setImporting] = useState(false)
  const [importNotice, setImportNotice] = useState<{ tone: 'ok' | 'info' | 'error'; text: string } | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const draftRef = useRef(draft)
  useEffect(() => {
    draftRef.current = draft
  }, [draft])

  function touch() {
    setDirty(true)
    setSaved(false)
    setError(null)
    setImportNotice(null)
  }

  function update(patch: Partial<Profile>) {
    setDraft((previous) => ({ ...previous, ...patch }))
    touch()
  }

  function updateWork(id: string, patch: Partial<WorkEntry>) {
    setDraft((previous) => ({
      ...previous,
      work: previous.work.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry)),
    }))
    touch()
  }

  function addWork() {
    setDraft((previous) => ({
      ...previous,
      work: [
        ...previous.work,
        { id: newId('work'), company: '', title: '', location: '', start: '', end: '' },
      ],
    }))
    touch()
  }

  function removeWork(id: string) {
    setDraft((previous) => ({ ...previous, work: previous.work.filter((entry) => entry.id !== id) }))
    touch()
  }

  function updateEducation(id: string, patch: Partial<EducationEntry>) {
    setDraft((previous) => ({
      ...previous,
      education: previous.education.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry)),
    }))
    touch()
  }

  function addEducation() {
    setDraft((previous) => ({
      ...previous,
      education: [
        ...previous.education,
        { id: newId('edu'), institution: '', degree: '', start: '', end: '', details: '' },
      ],
    }))
    touch()
  }

  function removeEducation(id: string) {
    setDraft((previous) => ({
      ...previous,
      education: previous.education.filter((entry) => entry.id !== id),
    }))
    touch()
  }

  function updateLink(indexToUpdate: number, patch: Partial<LinkItem>) {
    setDraft((previous) => ({
      ...previous,
      links: previous.links.map((link, index) => (index === indexToUpdate ? { ...link, ...patch } : link)),
    }))
    touch()
  }

  function addLink() {
    setDraft((previous) => ({
      ...previous,
      links: [...previous.links, { label: '', url: '' }],
    }))
    touch()
  }

  function removeLink(index: number) {
    setDraft((previous) => ({ ...previous, links: previous.links.filter((_, i) => i !== index) }))
    touch()
  }

  async function handleImport(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setImporting(true)
    setError(null)
    setImportNotice(null)
    try {
      const imported = await readLinkedInPdf(file)
      const result = mergeImportedProfile(draftRef.current, imported)
      const changed = result.filled + result.addedLinks + result.addedSkills + result.addedWork + result.addedEducation > 0
      if (changed) {
        setDraft(result.profile)
        setSkillsText(result.profile.skills.join(', '))
        setDirty(true)
        setSaved(false)
      }
      const skipped = imported.skipped.length > 0 ? ` Not imported: ${imported.skipped.join(', ')}.` : ''
      setImportNotice({
        tone: changed ? 'ok' : 'info',
        text: `${importSummary(file.name, result)}${skipped}${changed ? ' Review the form, then click Save profile.' : ''}`,
      })
    } catch (importError) {
      setImportNotice({
        tone: 'error',
        text: importError instanceof Error ? importError.message : 'Could not import that PDF.',
      })
    } finally {
      setImporting(false)
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setError(null)
    setImportNotice(null)
    const next: Profile = {
      ...draft,
      skills: parseSkillsInput(skillsText),
      updatedAt: new Date().toISOString(),
    }
    try {
      await saveProfile(next)
      setDraft(next)
      setSkillsText(next.skills.join(', '))
      setDirty(false)
      setSaved(true)
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Could not save the profile.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Master profile</p>
          <h1>Your career facts</h1>
          <p className="page-sub">
            Enter these details once. Every CV pulls its contact details, employers, dates, and education from here.
          </p>
        </div>
        <div className="button-row">
          <button
            className="btn btn-secondary"
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={importing || saving}
          >
            {importing ? 'Reading PDF...' : 'Import LinkedIn PDF'}
          </button>
          <button className="btn btn-primary" type="submit" form="profile-form" disabled={!dirty || saving || importing}>
            {saving ? 'Saving...' : dirty ? 'Save profile' : saved ? 'Saved' : 'Save profile'}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,.pdf"
            hidden
            onChange={(event) => void handleImport(event)}
          />
        </div>
      </header>

      {importNotice ? (
        <div
          className={`notice notice-${importNotice.tone}`}
          role={importNotice.tone === 'error' ? 'alert' : 'status'}
        >
          {importNotice.text}
        </div>
      ) : null}

      {error ? (
        <div className="notice notice-error" role="alert">
          {error}
        </div>
      ) : null}

      <form id="profile-form" className="stack" onSubmit={handleSubmit}>
        <section className="card">
          <div className="card-head">
            <div>
              <h2>Identity and contact</h2>
              <p>This appears in the header of every CV.</p>
            </div>
          </div>
          <div className="form-grid">
            <Field label="Full name">
              <input
                value={draft.fullName}
                onChange={(event) => update({ fullName: event.target.value })}
                placeholder="Jane Doe"
                autoComplete="name"
              />
            </Field>
            <Field label="Headline" hint="A short professional title, e.g. Senior Backend Engineer.">
              <input
                value={draft.headline}
                onChange={(event) => update({ headline: event.target.value })}
                placeholder="Senior Backend Engineer"
              />
            </Field>
            <Field label="Email">
              <input
                type="email"
                value={draft.email}
                onChange={(event) => update({ email: event.target.value })}
                placeholder="jane@example.com"
                autoComplete="email"
              />
            </Field>
            <Field label="Phone">
              <input
                value={draft.phone}
                onChange={(event) => update({ phone: event.target.value })}
                placeholder="+1 555 010 2030"
                autoComplete="tel"
              />
            </Field>
            <Field label="Location" hint="City, Country or Remote.">
              <input
                value={draft.location}
                onChange={(event) => update({ location: event.target.value })}
                placeholder="Berlin, Germany"
              />
            </Field>
          </div>
        </section>

        <section className="card">
          <div className="card-head">
            <div>
              <h2>Links</h2>
              <p>Portfolio, LinkedIn, GitHub, or anything worth a line in the header.</p>
            </div>
            <button className="btn btn-secondary btn-sm" type="button" onClick={addLink}>
              Add link
            </button>
          </div>
          {draft.links.length === 0 ? (
            <p className="empty-inline">No links yet.</p>
          ) : (
            <div className="repeat-list">
              {draft.links.map((link, index) => (
                <div className="repeat-row" key={index}>
                  <Field label="Label">
                    <input
                      value={link.label}
                      onChange={(event) => updateLink(index, { label: event.target.value })}
                      placeholder="LinkedIn"
                    />
                  </Field>
                  <Field label="URL">
                    <input
                      value={link.url}
                      onChange={(event) => updateLink(index, { url: event.target.value })}
                      placeholder="https://linkedin.com/in/janedoe"
                    />
                  </Field>
                  <button
                    className="btn btn-ghost btn-sm danger-text repeat-remove"
                    type="button"
                    onClick={() => removeLink(index)}
                    aria-label={`Remove ${link.label || 'link'}`}
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card">
          <div className="card-head">
            <div>
              <h2>Summary and skills</h2>
              <p>The base summary is reference material for the AI. Skills are the only names a CV may use.</p>
            </div>
          </div>
          <div className="form-grid">
            <Field label="Base summary" hint="Optional. A short baseline the AI can draw from." wide>
              <textarea
                rows={3}
                value={draft.summary}
                onChange={(event) => update({ summary: event.target.value })}
                placeholder="Backend engineer with 6 years of experience building reliable payment systems..."
              />
            </Field>
            <Field
              label="Skills"
              hint="Comma-separated. The AI can select, reorder, or omit these, but cannot add new ones."
              wide
            >
              <input
                value={skillsText}
                onChange={(event) => {
                  setSkillsText(event.target.value)
                  update({ skills: parseSkillsInput(event.target.value) })
                }}
                placeholder="TypeScript, Go, PostgreSQL, Docker, AWS"
              />
            </Field>
          </div>
        </section>

        <section className="card">
          <div className="card-head">
            <div>
              <h2>Work history</h2>
              <p>List roles most recent first. Use the same company name as your bucket-list headings.</p>
            </div>
            <button className="btn btn-secondary btn-sm" type="button" onClick={addWork}>
              Add role
            </button>
          </div>
          {draft.work.length === 0 ? (
            <div className="empty-inline">
              <p>No roles yet. Add at least one so achievements can attach to it.</p>
            </div>
          ) : (
            <div className="entry-list">
              {draft.work.map((work, index) => (
                <div className="entry-card" key={work.id}>
                  <div className="entry-head">
                    <span className="entry-index">Role {index + 1}</span>
                    <button
                      className="btn btn-ghost btn-sm danger-text"
                      type="button"
                      onClick={() => removeWork(work.id)}
                    >
                      Remove
                    </button>
                  </div>
                  <div className="form-grid">
                    <Field label="Job title">
                      <input
                        value={work.title}
                        onChange={(event) => updateWork(work.id, { title: event.target.value })}
                        placeholder="Senior Software Engineer"
                      />
                    </Field>
                    <Field label="Company" hint={'Must match the "## Company" heading in bucket list.'}>
                      <input
                        value={work.company}
                        onChange={(event) => updateWork(work.id, { company: event.target.value })}
                        placeholder="Acme Corp"
                      />
                    </Field>
                    <Field label="Location">
                      <input
                        value={work.location}
                        onChange={(event) => updateWork(work.id, { location: event.target.value })}
                        placeholder="Remote"
                      />
                    </Field>
                    <div className="field-pair">
                      <Field label="Start">
                        <input
                          value={work.start}
                          onChange={(event) => updateWork(work.id, { start: event.target.value })}
                          placeholder="2022"
                        />
                      </Field>
                      <Field label="End">
                        <input
                          value={work.end}
                          onChange={(event) => updateWork(work.id, { end: event.target.value })}
                          placeholder="Present"
                        />
                      </Field>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card">
          <div className="card-head">
            <div>
              <h2>Education</h2>
              <p>Every education entry is included on every CV.</p>
            </div>
            <button className="btn btn-secondary btn-sm" type="button" onClick={addEducation}>
              Add education
            </button>
          </div>
          {draft.education.length === 0 ? (
            <p className="empty-inline">No education entries yet.</p>
          ) : (
            <div className="entry-list">
              {draft.education.map((entry, index) => (
                <div className="entry-card" key={entry.id}>
                  <div className="entry-head">
                    <span className="entry-index">Education {index + 1}</span>
                    <button
                      className="btn btn-ghost btn-sm danger-text"
                      type="button"
                      onClick={() => removeEducation(entry.id)}
                    >
                      Remove
                    </button>
                  </div>
                  <div className="form-grid">
                    <Field label="Degree">
                      <input
                        value={entry.degree}
                        onChange={(event) => updateEducation(entry.id, { degree: event.target.value })}
                        placeholder="BSc Computer Science"
                      />
                    </Field>
                    <Field label="Institution">
                      <input
                        value={entry.institution}
                        onChange={(event) => updateEducation(entry.id, { institution: event.target.value })}
                        placeholder="Technical University"
                      />
                    </Field>
                    <div className="field-pair">
                      <Field label="Start">
                        <input
                          value={entry.start}
                          onChange={(event) => updateEducation(entry.id, { start: event.target.value })}
                          placeholder="2016"
                        />
                      </Field>
                      <Field label="End">
                        <input
                          value={entry.end}
                          onChange={(event) => updateEducation(entry.id, { end: event.target.value })}
                          placeholder="2020"
                        />
                      </Field>
                    </div>
                    <Field label="Details" hint="Optional: honours, focus areas." wide>
                      <input
                        value={entry.details}
                        onChange={(event) => updateEducation(entry.id, { details: event.target.value })}
                        placeholder="Graduated with honours"
                      />
                    </Field>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <div className="form-footer">
          <span className="muted">
            {dirty ? 'You have unsaved changes.' : saved ? 'Profile saved.' : 'Changes are saved when you click Save profile.'}
          </span>
          <button className="btn btn-primary" type="submit" disabled={!dirty || saving || importing}>
            {saving ? 'Saving...' : 'Save profile'}
          </button>
        </div>
      </form>
    </div>
  )
}
