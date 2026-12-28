import { lazy, Suspense, useEffect, useState } from 'react'
import { AiStatusPill } from './components/AiStatus'
import { ThemeSelect } from './components/ThemeSelect'
import { JobDetailPage } from './pages/JobDetailPage'
import { JobsPage } from './pages/JobsPage'
import { ProfilePage } from './pages/ProfilePage'
import { AppProvider } from './store'
import { useApp } from './appContext'

const BucketListPage = lazy(() =>
  import('./pages/BucketListPage').then((module) => ({ default: module.BucketListPage })),
)
const EditorPage = lazy(() => import('./pages/EditorPage').then((module) => ({ default: module.EditorPage })))

type Route =
  | { name: 'profile' }
  | { name: 'bucket' }
  | { name: 'jobs' }
  | { name: 'editor' }
  | { name: 'job'; id: string }
  | { name: 'cv'; id: string }

function parseRoute(hash: string): Route {
  try {
    const path = hash.replace(/^#\/?/, '').split('?')[0]
    const parts = path.split('/').filter(Boolean).map(decodeURIComponent)
    if (parts[0] === 'profile') return { name: 'profile' }
    if (parts[0] === 'bucket') return { name: 'bucket' }
    if (parts[0] === 'editor') return { name: 'editor' }
    if (parts[0] === 'jobs') {
      if (parts[1] && parts[2] === 'cv') return { name: 'cv', id: parts[1] }
      if (parts[1]) return { name: 'job', id: parts[1] }
    }
    return { name: 'jobs' }
  } catch {
    return { name: 'jobs' }
  }
}

function useHashRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.hash))
  useEffect(() => {
    const onChange = () => setRoute(parseRoute(window.location.hash))
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return route
}

function brandMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <path d="M5 7h14M5 12h14M5 17h9" />
      </svg>
    </span>
  )
}

function EditorRedirect() {
  const { cvs, jobs } = useApp()
  const available = cvs.filter((cv) => jobs.some((job) => job.id === cv.jobId))
  if (available.length === 0) {
    return (
      <div className="page">
        <div className="card empty-state">
          <div className="empty-icon" aria-hidden="true">
            TeX
          </div>
          <h2>No CV in the editor yet</h2>
          <p>
            Generate a CV from a saved job first. It will open here with the LaTeX source and live PDF preview.
          </p>
          <a className="btn btn-primary" href="#/jobs">
            Go to Job board
          </a>
        </div>
      </div>
    )
  }
  const latest = [...available].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]
  return <EditorPage key={latest.jobId} jobId={latest.jobId} />
}

function Shell() {
  const { ready, loadError } = useApp()
  const route = useHashRoute()
  const routeKey =
    route.name === 'job' || route.name === 'cv' ? `${route.name}:${route.id}` : route.name

  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [routeKey])

  if (!ready) {
    return (
      <div className="boot-screen" role="status">
        <span className="spinner spinner-lg" aria-hidden="true" />
        <span>Opening Career Desk...</span>
      </div>
    )
  }

  if (loadError) {
    return (
      <div className="boot-screen">
        <div className="card empty-state">
          <h2>Could not open local storage</h2>
          <p>{loadError}</p>
          <button className="btn btn-primary" type="button" onClick={() => window.location.reload()}>
            Reload
          </button>
        </div>
      </div>
    )
  }

  let page
  let isEditor = false
  switch (route.name) {
    case 'profile':
      page = <ProfilePage />
      break
    case 'bucket':
      page = <BucketListPage />
      break
    case 'job':
      page = <JobDetailPage key={route.id} jobId={route.id} />
      break
    case 'cv':
      page = <EditorPage key={route.id} jobId={route.id} />
      isEditor = true
      break
    case 'editor':
      page = <EditorRedirect />
      isEditor = true
      break
    default:
      page = <JobsPage />
  }

  const jobsActive = route.name === 'jobs' || route.name === 'job'
  const editorActive = route.name === 'cv' || route.name === 'editor'

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <a className="brand" href="#/jobs" aria-label="Career Desk home">
            {brandMark()}
            <span>Career Desk</span>
          </a>
          <nav className="main-nav" aria-label="Main navigation">
            <a href="#/profile" className={route.name === 'profile' ? 'active' : ''} aria-current={route.name === 'profile' ? 'page' : undefined}>
              Profile
            </a>
            <a href="#/bucket" className={route.name === 'bucket' ? 'active' : ''} aria-current={route.name === 'bucket' ? 'page' : undefined}>
              Bucket List
            </a>
            <a href="#/jobs" className={jobsActive ? 'active' : ''} aria-current={jobsActive ? 'page' : undefined}>
              Job Board
            </a>
            <a href="#/editor" className={editorActive ? 'active' : ''} aria-current={editorActive ? 'page' : undefined}>
              CV Editor
            </a>
          </nav>
          <div className="topbar-tools">
            <ThemeSelect />
            <AiStatusPill />
          </div>
        </div>
      </header>
      <main className={isEditor ? 'main main-editor' : 'main'}>
        <Suspense
          fallback={
            <div className="route-loading" role="status">
              <span className="spinner" aria-hidden="true" />
              <span>Loading workspace...</span>
            </div>
          }
        >
          {page}
        </Suspense>
      </main>
      <footer className="app-footer">
        <span>Career Desk runs locally in Chrome. Profile, jobs, and CVs stay in this browser.</span>
      </footer>
    </div>
  )
}

export default function App() {
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  )
}
