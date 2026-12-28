import { describe, expect, it } from 'vitest'
import type { Profile } from '../types'
import { BUCKET_TEMPLATE, matchAchievements, normalizeCompany, parseBucketList } from './bucketList'

function makeProfile(companies: string[]): Profile {
  return {
    fullName: 'Jane Doe',
    headline: '',
    email: '',
    phone: '',
    location: '',
    links: [],
    summary: '',
    skills: [],
    work: companies.map((company, index) => ({
      id: `w${index + 1}`,
      company,
      title: 'Engineer',
      location: '',
      start: '',
      end: '',
    })),
    education: [],
    updatedAt: '',
  }
}

describe('normalizeCompany', () => {
  it('trims, collapses whitespace, and ignores case', () => {
    expect(normalizeCompany('  Acme   Corp ')).toBe('acme corp')
  })
})

describe('parseBucketList', () => {
  it('parses companies and top-level bullets, continues lines, and merges duplicate headings', () => {
    const markdown = `# Achievements

- Bullet before any company

## Acme Corp
- Led the payments migration
  for the checkout team
- Cut p95 latency by 40%

### Not a company
  - A nested bullet
1. A numbered item

## Globex
* Shipped the reporting pipeline

## acme   corp
+ Added a second achievement to Acme

\`\`\`md
## Fake Company
- Ignored bullet
\`\`\`
`
    const parsed = parseBucketList(markdown)

    expect(parsed.companies.map((company) => company.name)).toEqual(['Acme Corp', 'Globex'])
    expect(parsed.companies[0].achievements.map((item) => item.text)).toEqual([
      'Led the payments migration for the checkout team',
      'Cut p95 latency by 40%',
      'Added a second achievement to Acme',
    ])
    expect(parsed.companies[1].achievements.map((item) => item.text)).toEqual([
      'Shipped the reporting pipeline',
    ])
    expect(parsed.achievementCount).toBe(4)
    expect(parsed.warnings.map((warning) => warning.line)).toEqual([3, 10, 11, 12])
    expect(parsed.warnings[0].message).toContain('outside a company section')
    expect(parsed.warnings[1].message).toContain('Heading level 3')
    expect(parsed.warnings[2].message).toContain('Nested list items')
    expect(parsed.warnings[3].message).toContain('Numbered list items')
  })

  it('resets the current company on a level-1 heading', () => {
    const parsed = parseBucketList(`## Acme\n- One achievement\n# Other\n- Orphan bullet\n`)
    expect(parsed.companies[0].achievements).toHaveLength(1)
    expect(parsed.warnings).toHaveLength(1)
    expect(parsed.warnings[0].line).toBe(4)
  })

  it('parses the starter template', () => {
    const parsed = parseBucketList(BUCKET_TEMPLATE)
    expect(parsed.companies).toHaveLength(1)
    expect(parsed.achievementCount).toBe(2)
    expect(parsed.warnings).toEqual([])
  })

  it('returns empty structures for empty input', () => {
    expect(parseBucketList('')).toEqual({ companies: [], warnings: [], achievementCount: 0 })
  })
})

describe('matchAchievements', () => {
  it('attaches achievements to matching Profile companies and excludes unmatched ones', () => {
    const parsed = parseBucketList(`## Acme Corp
- Led migration
- Cut latency
## Initech
- Built a thing
## Globex
- Shipped reporting
`)
    const match = matchAchievements(parsed, makeProfile(['globex', 'ACME   CORP']))

    expect(match.matched.map((item) => item.id)).toEqual(['a1', 'a2', 'a3'])
    expect(match.matched.map((item) => item.companyKey)).toEqual(['acme corp', 'acme corp', 'globex'])
    expect(match.matched.map((item) => item.text)).toEqual(['Led migration', 'Cut latency', 'Shipped reporting'])
    expect(match.unmatched.map((company) => company.name)).toEqual(['Initech'])
    expect([...match.matchedCompanyKeys].sort()).toEqual(['acme corp', 'globex'])
  })

  it('treats a matched company with zero achievements as no usable achievements', () => {
    const parsed = parseBucketList(`## Acme Corp\n\n## Globex\n- Shipped reporting\n`)
    const match = matchAchievements(parsed, makeProfile(['Acme Corp']))
    expect(match.matched).toEqual([])
    expect(match.unmatched.map((company) => company.name)).toEqual(['Globex'])
  })
})
