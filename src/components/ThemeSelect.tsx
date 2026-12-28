import { parseThemePreference, useTheme } from '../theme'

export function ThemeSelect() {
  const { preference, setPreference } = useTheme()
  return (
    <label className="theme-picker">
      <span>Theme</span>
      <select value={preference} onChange={(event) => setPreference(parseThemePreference(event.target.value))}>
        <option value="system">System</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </label>
  )
}
