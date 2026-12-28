import { useApp } from '../appContext'
import type { AiStatus } from '../types'

const LABELS: Record<AiStatus['status'], string> = {
  checking: 'Checking AI...',
  available: 'On-device AI ready',
  downloadable: 'AI model download needed',
  downloading: 'AI model downloading',
  unavailable: 'On-device AI unavailable',
}

export function AiStatusPill() {
  const { ai } = useApp()
  return (
    <span className={`ai-pill ai-${ai.status}`} title={ai.message}>
      <span className="ai-dot" aria-hidden="true" />
      {LABELS[ai.status]}
    </span>
  )
}

export function AiNotice() {
  const { ai, refreshAi } = useApp()
  if (ai.status === 'available' || ai.status === 'checking') return null
  return (
    <div className={`notice ${ai.status === 'unavailable' ? 'notice-warn' : 'notice-info'}`} role="status">
      <div>
        <strong>{ai.status === 'unavailable' ? 'On-device AI is not available.' : 'On-device AI needs setup.'}</strong>{' '}
        {ai.message}
      </div>
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => void refreshAi()}>
        Check again
      </button>
    </div>
  )
}
