import type { Profile } from '../types'

export type ParsedAchievement = {
  text: string
  line: number
}

export type ParsedCompany = {
  name: string
  key: string
  achievements: ParsedAchievement[]
}

export type ParseWarning = {
  line: number
  message: string
}

export type ParsedBucketList = {
  companies: ParsedCompany[]
  warnings: ParseWarning[]
  achievementCount: number
}

export type MatchedAchievement = {
  id: string
  text: string
  companyKey: string
  companyName: string
  line: number
}

export type BucketMatch = {
  matched: MatchedAchievement[]
  unmatched: ParsedCompany[]
  matchedCompanyKeys: Set<string>
}

export const BUCKET_TEMPLATE = `# Achievements

## Company Name
- Led a project that delivered a measurable result
- Improved a process or system, with the outcome you want remembered
`

export function normalizeCompany(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase()
}

const HEADING = /^(#{1,6})[ \t]+(.*)$/
const LIST_ITEM = /^([ \t]*)([-*+]|\d+[.)])[ \t]+(.*)$/
const FENCE = /^[ \t]*(`{3,}|~{3,})/

/**
 * Parses the bucket-list Markdown contract:
 * - `## Company` starts a company section (duplicates merged).
 * - Top-level `-`, `*`, or `+` bullets are achievements.
 * - Indented non-bullet lines continue the current achievement.
 * - Everything else is ignored; nested/numbered lists produce warnings.
 */
export function parseBucketList(markdown: string): ParsedBucketList {
  const lines = markdown.split(/\r?\n/)
  const companies: ParsedCompany[] = []
  const byKey = new Map<string, ParsedCompany>()
  const warnings: ParseWarning[] = []
  let currentCompany: ParsedCompany | null = null
  let currentAchievement: ParsedAchievement | null = null
  let fenceChar: string | null = null
  let achievementCount = 0

  lines.forEach((raw, index) => {
    const line = index + 1
    const trimmed = raw.trim()

    const fence = raw.match(FENCE)
    if (fence) {
      const char = fence[1][0]
      if (fenceChar === null) {
        fenceChar = char
        currentAchievement = null
      } else if (fenceChar === char) {
        fenceChar = null
      }
      return
    }
    if (fenceChar !== null) return

    if (trimmed === '') {
      currentAchievement = null
      return
    }

    const heading = raw.match(HEADING)
    if (heading) {
      currentAchievement = null
      const level = heading[1].length
      const text = heading[2].replace(/[ \t]+#+[ \t]*$/, '').replace(/\s+/g, ' ').trim()
      if (level === 1) {
        currentCompany = null
        return
      }
      if (level === 2) {
        if (!text) {
          warnings.push({ line, message: 'Empty company heading was ignored.' })
          currentCompany = null
          return
        }
        const key = normalizeCompany(text)
        let company = byKey.get(key)
        if (!company) {
          company = { name: text, key, achievements: [] }
          byKey.set(key, company)
          companies.push(company)
        }
        currentCompany = company
        return
      }
      warnings.push({ line, message: `Heading level ${level} is ignored; only "## Company" headings start a section.` })
      return
    }

    const item = raw.match(LIST_ITEM)
    if (item) {
      const indent = item[1]
      const marker = item[2]
      const text = item[3].trim()
      if (indent.length > 0) {
        warnings.push({ line, message: 'Nested list items are ignored; use top-level bullets.' })
        currentAchievement = null
        return
      }
      if (/^\d/.test(marker)) {
        warnings.push({ line, message: 'Numbered list items are ignored; use "-" bullets.' })
        currentAchievement = null
        return
      }
      if (!currentCompany) {
        warnings.push({ line, message: 'Bullet is outside a company section; add a "## Company" heading above it.' })
        currentAchievement = null
        return
      }
      if (!text) {
        currentAchievement = null
        return
      }
      currentAchievement = { text, line }
      currentCompany.achievements.push(currentAchievement)
      achievementCount += 1
      return
    }

    if (/^[ \t]+/.test(raw) && currentAchievement) {
      currentAchievement.text = `${currentAchievement.text} ${trimmed}`.replace(/\s+/g, ' ').trim()
      return
    }
    currentAchievement = null
  })

  return { companies, warnings, achievementCount }
}

export function matchAchievements(parsed: ParsedBucketList, profile: Profile): BucketMatch {
  const workKeys = new Set(profile.work.map((work) => normalizeCompany(work.company)).filter(Boolean))
  const matched: MatchedAchievement[] = []
  const unmatched: ParsedCompany[] = []
  let nextId = 1

  for (const company of parsed.companies) {
    if (!workKeys.has(company.key)) {
      unmatched.push(company)
      continue
    }
    for (const achievement of company.achievements) {
      matched.push({
        id: `a${nextId++}`,
        text: achievement.text,
        companyKey: company.key,
        companyName: company.name,
        line: achievement.line,
      })
    }
  }

  return {
    matched,
    unmatched,
    matchedCompanyKeys: new Set(matched.map((item) => item.companyKey)),
  }
}
