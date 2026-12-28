import { useEffect, useState } from 'react'
import type { CvContent, CvProposal, Profile, ProposalMode } from '../types'

type Props = {
  mode: ProposalMode
  jobLabel: string
  profile: Profile
  proposal: CvProposal
  current?: CvContent
  manualEdits?: boolean
  onApply: () => Promise<boolean>
  onDiscard: () => void
}

function normBullet(text: string): string {
  return text.trim().replace(/\s+/g, ' ').toLowerCase()
}

function roleDetails(profile: Profile, workId: string): { title: string; meta: string } {
  const work = profile.work.find((item) => item.id === workId)
  if (!work) return { title: workId, meta: 'Role not found in Profile' }
  const dates = [work.start, work.end].filter(Boolean).join(' - ')
  return {
    title: work.title || 'Role',
    meta: [work.company, work.location, dates].filter(Boolean).join(' · '),
  }
}

function SkillChips({
  skills,
  added,
  removed,
}: {
  skills: string[]
  added?: Set<string>
  removed?: Set<string>
}) {
  if (skills.length === 0) return <span className="muted">No skills selected.</span>
  return (
    <div className="chip-row">
      {skills.map((skill) => {
        const key = skill.toLowerCase()
        const className = added?.has(key) ? 'chip chip-added' : removed?.has(key) ? 'chip chip-removed' : 'chip'
        return (
          <span className={className} key={key}>
            {skill}
          </span>
        )
      })}
    </div>
  )
}

function ChangeBadge({ changed }: { changed: boolean }) {
  return <span className={`badge ${changed ? 'badge-warm' : 'badge-neutral'}`}>{changed ? 'Changed' : 'Unchanged'}</span>
}

export function ReviewModal({
  mode,
  jobLabel,
  profile,
  proposal,
  current,
  manualEdits = false,
  onApply,
  onDiscard,
}: Props) {
  const [applying, setApplying] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const isUpdate = mode === 'update' && Boolean(current)

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !applying) onDiscard()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [applying, onDiscard])

  async function handleApply() {
    setApplying(true)
    setError(null)
    try {
      const shouldClose = await onApply()
      if (!shouldClose) setApplying(false)
    } catch (applyError) {
      setError(applyError instanceof Error ? applyError.message : 'Could not apply the proposal.')
      setApplying(false)
    }
  }

  const summaryChanged = isUpdate && Boolean(current) && current!.summary.trim() !== proposal.summary.trim()
  const currentSkills = current?.skills ?? []
  const proposedSkills = proposal.skills
  const currentSkillSet = new Set(currentSkills.map((skill) => skill.toLowerCase()))
  const proposedSkillSet = new Set(proposedSkills.map((skill) => skill.toLowerCase()))
  const skillsChanged =
    isUpdate &&
    currentSkills.map((skill) => skill.toLowerCase()).join('|') !==
      proposedSkills.map((skill) => skill.toLowerCase()).join('|')
  const addedSkills = new Set([...proposedSkillSet].filter((skill) => !currentSkillSet.has(skill)))
  const removedSkills = new Set([...currentSkillSet].filter((skill) => !proposedSkillSet.has(skill)))

  const currentExperience = new Map((current?.experience ?? []).map((entry) => [entry.workId, entry]))
  const proposedExperience = new Map(proposal.experience.map((entry) => [entry.workId, entry]))
  const roleIds = isUpdate
    ? [
        ...proposal.experience.map((entry) => entry.workId),
        ...(current?.experience ?? [])
          .filter((entry) => !proposedExperience.has(entry.workId))
          .map((entry) => entry.workId),
      ]
    : proposal.experience.map((entry) => entry.workId)

  function renderBulletColumn(
    oldBullets: string[],
    newBullets: string[],
    side: 'current' | 'proposed',
  ) {
    const oldSet = new Set(oldBullets.map(normBullet))
    const newSet = new Set(newBullets.map(normBullet))
    if (side === 'current') {
      if (oldBullets.length === 0) return <p className="compare-empty">Not in the current CV.</p>
      return (
        <ul className="review-bullets">
          {oldBullets.map((bullet, index) => (
            <li key={`${index}-${bullet}`} className={newSet.has(normBullet(bullet)) ? '' : 'bullet-removed'}>
              {bullet}
            </li>
          ))}
        </ul>
      )
    }
    if (newBullets.length === 0) return <p className="compare-empty">Removed from the proposed CV.</p>
    return (
      <ul className="review-bullets">
        {newBullets.map((bullet, index) => (
          <li key={`${index}-${bullet}`} className={oldSet.has(normBullet(bullet)) ? '' : 'bullet-added'}>
            {bullet}
          </li>
        ))}
      </ul>
    )
  }

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !applying) onDiscard()
      }}
    >
      <div className="modal review-modal" role="dialog" aria-modal="true" aria-labelledby="review-title">
        <div className="modal-head">
          <div>
            <p className="eyebrow">AI proposal · {isUpdate ? 'Update' : 'New CV'}</p>
            <h2 id="review-title">{isUpdate ? 'Review proposed changes' : 'Review the generated CV'}</h2>
            <p className="modal-sub">{jobLabel}</p>
          </div>
          <button
            type="button"
            className="modal-close"
            onClick={onDiscard}
            disabled={applying}
            aria-label="Discard proposal and close"
          >
            ×
          </button>
        </div>

        <div className="modal-body">
          {error ? (
            <div className="notice notice-error" role="alert">
              {error}
            </div>
          ) : null}
          {manualEdits ? (
            <div className="notice notice-warn">
              This CV has hand-edited LaTeX. Applying the proposal will ask you to confirm replacing those edits.
            </div>
          ) : null}

          <section className="review-section">
            <div className="review-section-head">
              <h3>Summary</h3>
              {isUpdate ? <ChangeBadge changed={summaryChanged} /> : null}
            </div>
            {isUpdate && summaryChanged ? (
              <div className="compare-grid">
                <div className="compare-pane compare-old">
                  <span className="compare-label">Current</span>
                  <p className="removed-text">{current?.summary || 'No summary.'}</p>
                </div>
                <div className="compare-pane compare-new">
                  <span className="compare-label">Proposed</span>
                  <p>{proposal.summary}</p>
                </div>
              </div>
            ) : (
              <p className="review-summary">{proposal.summary}</p>
            )}
          </section>

          <section className="review-section">
            <div className="review-section-head">
              <h3>Skills</h3>
              {isUpdate ? <ChangeBadge changed={skillsChanged} /> : null}
            </div>
            {isUpdate ? (
              <div className="compare-grid">
                <div className="compare-pane compare-old">
                  <span className="compare-label">Current</span>
                  <SkillChips skills={currentSkills} removed={removedSkills} />
                </div>
                <div className="compare-pane compare-new">
                  <span className="compare-label">Proposed</span>
                  <SkillChips skills={proposedSkills} added={addedSkills} />
                </div>
              </div>
            ) : (
              <SkillChips skills={proposedSkills} />
            )}
          </section>

          <section className="review-section">
            <div className="review-section-head">
              <h3>Experience</h3>
              {isUpdate ? <span className="muted small">Facts are resolved from your Profile</span> : null}
            </div>

            {roleIds.length === 0 ? <p className="muted">No experience entries in this proposal.</p> : null}

            {roleIds.map((workId) => {
              const details = roleDetails(profile, workId)
              const oldEntry = currentExperience.get(workId)
              const newEntry = proposedExperience.get(workId)
              const oldBullets = oldEntry?.bullets.map((bullet) => bullet.text) ?? []
              const newBullets = newEntry?.bullets.map((bullet) => bullet.text) ?? []
              const roleChanged = isUpdate
                ? oldBullets.map(normBullet).join('\n') !== newBullets.map(normBullet).join('\n')
                : false
              const removedRole = isUpdate && oldEntry && !newEntry
              const addedRole = isUpdate && newEntry && !oldEntry

              return (
                <div className={`review-role ${removedRole ? 'review-role-removed' : ''}`} key={workId}>
                  <div className="review-role-head">
                    <div>
                      <h4>{details.title}</h4>
                      <p>{details.meta}</p>
                    </div>
                    {isUpdate ? (
                      <span className={`badge ${roleChanged ? 'badge-warm' : 'badge-neutral'}`}>
                        {removedRole ? 'Removed role' : addedRole ? 'Added role' : roleChanged ? 'Changed' : 'Unchanged'}
                      </span>
                    ) : null}
                  </div>
                  {!isUpdate ? (
                    <ul className="review-bullets">
                      {newBullets.map((bullet, index) => (
                        <li key={`${index}-${bullet}`} className="bullet-added">
                          {bullet}
                        </li>
                      ))}
                    </ul>
                  ) : roleChanged ? (
                    <div className="compare-grid">
                      <div className="compare-pane compare-old">
                        <span className="compare-label">Current</span>
                        {renderBulletColumn(oldBullets, newBullets, 'current')}
                      </div>
                      <div className="compare-pane compare-new">
                        <span className="compare-label">Proposed</span>
                        {renderBulletColumn(oldBullets, newBullets, 'proposed')}
                      </div>
                    </div>
                  ) : (
                    <ul className="review-bullets">
                      {newBullets.map((bullet, index) => (
                        <li key={`${index}-${bullet}`}>{bullet}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )
            })}
          </section>
        </div>

        <div className="modal-foot">
          <p className="modal-foot-note">Nothing is saved until you apply.</p>
          <div className="button-row">
            <button className="btn btn-secondary" type="button" onClick={onDiscard} disabled={applying}>
              Discard
            </button>
            <button className="btn btn-primary" type="button" onClick={() => void handleApply()} disabled={applying}>
              {applying ? 'Applying...' : isUpdate ? 'Apply changes' : 'Create CV'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
