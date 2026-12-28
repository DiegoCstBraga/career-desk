import { useSyncExternalStore } from 'react'

export type ThemePreference = 'system' | 'light' | 'dark'
export type ResolvedTheme = 'light' | 'dark'

export const THEME_STORAGE_KEY = 'career-desk.theme'
const DARK_QUERY = '(prefers-color-scheme: dark)'

export function parseThemePreference(value: string | null): ThemePreference {
  return value === 'light' || value === 'dark' || value === 'system' ? value : 'system'
}

export function resolveTheme(preference: ThemePreference, systemDark: boolean): ResolvedTheme {
  return preference === 'dark' || (preference === 'system' && systemDark) ? 'dark' : 'light'
}

function readStoredPreference(): ThemePreference {
  try {
    return parseThemePreference(localStorage.getItem(THEME_STORAGE_KEY))
  } catch {
    return 'system'
  }
}

function systemPrefersDark(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia(DARK_QUERY).matches
    : false
}

type ThemeState = {
  preference: ThemePreference
  resolved: ResolvedTheme
}

const SERVER_STATE: ThemeState = { preference: 'system', resolved: 'light' }
const initialPreference = readStoredPreference()
let state: ThemeState = {
  preference: initialPreference,
  resolved: resolveTheme(initialPreference, systemPrefersDark()),
}
const listeners = new Set<() => void>()
let started = false

function applyTheme() {
  if (typeof document !== 'undefined') document.documentElement.dataset.theme = state.resolved
}

function updateState(next: ThemeState) {
  state = next
  applyTheme()
  for (const listener of listeners) listener()
}

export function startTheme() {
  if (started || typeof window === 'undefined') return
  started = true
  applyTheme()
  window.matchMedia(DARK_QUERY).addEventListener('change', (event) => {
    if (state.preference !== 'system') return
    updateState({ preference: 'system', resolved: resolveTheme('system', event.matches) })
  })
}

export function setThemePreference(preference: ThemePreference) {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, preference)
  } catch {
    // Blocked storage still allows the choice to apply for this session.
  }
  updateState({ preference, resolved: resolveTheme(preference, systemPrefersDark()) })
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useTheme() {
  const snapshot = useSyncExternalStore(
    subscribe,
    () => state,
    () => SERVER_STATE,
  )
  return { preference: snapshot.preference, resolved: snapshot.resolved, setPreference: setThemePreference }
}
