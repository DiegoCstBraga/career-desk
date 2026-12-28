import { describe, expect, it } from 'vitest'
import { emptyProfile, type Profile } from '../types'
import { mergeImportedProfile, parseLinkedInPages, type PdfLine, type PdfPage } from './linkedinPdf'

function line(text: string, x: number, y: number, height: number, width = 150): PdfLine {
  return { text, x, y, width, height }
}

const pageOne: PdfPage = {
  width: 612,
  height: 792,
  lines: [
    line('Contact', 22, 738, 13),
    line('+1 555 010 2030 (Mobile)', 22, 718, 11),
    line('jane@example.com', 22, 706, 11),
    line('www.linkedin.com/in/janedoe', 22, 681, 11),
    line('(LinkedIn)', 22, 667, 11),
    line('github.com/janedoe', 22, 653, 11),
    line('(Portfolio)', 22, 640, 11),
    line('janedoe.dev/port-', 22, 627, 11),
    line('folio/ (Personal)', 22, 614, 11),
    line('Top Skills', 22, 579, 13),
    line('TypeScript', 22, 560, 11),
    line('React', 22, 542, 11),
    line('Languages', 22, 490, 13),
    line('English (Native)', 22, 470, 11),
    line('Certifications', 22, 400, 13),
    line('Cloud Certificate', 22, 381, 11),
    line('Jane Doe', 224, 726, 26, 100),
    line('Staff Engineer | Web & Mobile | React & React', 224, 705, 12, 341),
    line('Native', 224, 691, 12, 34),
    line('Berlin, Germany', 224, 675, 12, 60),
    line('Summary', 224, 638, 16),
    line('Builds &amp; ships web apps for', 224, 612, 12, 340),
    line('teams.', 224, 594, 12, 30),
    line('Experience', 224, 500, 16),
    line('Acme Corp', 224, 480, 12),
    line('Senior Engineer', 224, 464, 12),
    line('May 2022 - Present (2 years 4 months)', 224, 449, 11),
    line('Berlin, Germany', 224, 434, 11),
    line('- Built things', 224, 412, 11),
    line('across teams', 224, 394, 11),
    line('- Led migration', 224, 376, 11),
    line('covering APIs', 224, 358, 11),
    line('Page 1 of 2', 384, 14, 9),
  ],
}

const pageTwo: PdfPage = {
  width: 612,
  height: 792,
  lines: [
    line('and mobile.', 224, 737, 11),
    line('Globex', 224, 719, 12),
    line('Engineer', 224, 703, 12),
    line('September 2021 - April 2022 (8 months)', 224, 688, 11),
    line('Remote', 224, 673, 11),
    line('- Shipped reports', 224, 650, 11),
    line('Education', 224, 620, 16),
    line('Tech University', 224, 600, 12),
    line('BSc Computer Science · (2018 - 2020)', 224, 583, 11),
    line('Graduated with honours', 224, 566, 11),
    line('Business School', 224, 532, 12),
    line('MSc Software Engineering, Mobile', 224, 515, 11),
    line('Applications · (April 2024 - April 2025)', 224, 497, 11),
    line('Page 2 of 2', 384, 14, 9),
  ],
}

describe('parseLinkedInPages', () => {
  it('reads the two-column LinkedIn layout across page breaks', () => {
    const imported = parseLinkedInPages([pageOne, pageTwo])

    expect(imported.fullName).toBe('Jane Doe')
    expect(imported.headline).toBe('Staff Engineer | Web & Mobile | React & React Native')
    expect(imported.location).toBe('Berlin, Germany')
    expect(imported.email).toBe('jane@example.com')
    expect(imported.phone).toBe('+1 555 010 2030')
    expect(imported.links).toEqual([
      { label: 'LinkedIn', url: 'https://www.linkedin.com/in/janedoe' },
      { label: 'Portfolio', url: 'https://github.com/janedoe' },
      { label: 'Personal', url: 'https://janedoe.dev/port-folio' },
    ])
    expect(imported.summary).toBe('Builds & ships web apps for teams.')
    expect(imported.skills).toEqual(['TypeScript', 'React'])
    expect(imported.work).toEqual([
      {
        company: 'Acme Corp',
        title: 'Senior Engineer',
        location: 'Berlin, Germany',
        start: 'May 2022',
        end: 'Present',
      },
      {
        company: 'Globex',
        title: 'Engineer',
        location: 'Remote',
        start: 'September 2021',
        end: 'April 2022',
      },
    ])
    expect(imported.education).toEqual([
      {
        institution: 'Tech University',
        degree: 'BSc Computer Science',
        start: '2018',
        end: '2020',
        details: 'Graduated with honours',
      },
      {
        institution: 'Business School',
        degree: 'MSc Software Engineering, Mobile Applications',
        start: 'April 2024',
        end: 'April 2025',
        details: '',
      },
    ])
    expect(imported.skipped).toEqual(['Languages', 'Certifications', 'Work descriptions'])
  })

  it('joins wrapped company names, skills and links that use separators and labels', () => {
    const imported = parseLinkedInPages([
      {
        width: 612,
        height: 792,
        lines: [
          line('Summary', 224, 600, 16),
          line('Short bio.', 224, 580, 12),
          line('Experience', 224, 540, 16),
          line('LSI-TEC - LABORATÓRIO DE SISTEMAS INTEGRÁVEIS', 224, 500, 12, 300),
          line('TECNOLÓGICO', 224, 484, 12, 90),
          line('Software Developer', 224, 468, 12),
          line('May 2022 – Present (4 years 8 months)', 224, 452, 11),
          line('São Paulo, Brazil', 224, 437, 11),
          line('- Built apps', 224, 415, 11),
          line('Education', 224, 380, 16),
          line('Fatec', 224, 360, 12),
          line('Technology degree, Systems · (2018 - 2020)', 224, 343, 11),
        ],
      },
    ])

    expect(imported.work[0]).toEqual({
      company: 'LSI-TEC - LABORATÓRIO DE SISTEMAS INTEGRÁVEIS TECNOLÓGICO',
      title: 'Software Developer',
      location: 'São Paulo, Brazil',
      start: 'May 2022',
      end: 'Present',
    })
  })

  it('finds the gap between a wide sidebar and a main column that starts further left', () => {
    const imported = parseLinkedInPages([
      {
        width: 612,
        height: 792,
        lines: [
          line('Contact', 36, 738, 12),
          line('jane@example.com', 36, 718, 9.5),
          line('Top Skills', 36, 680, 12),
          line('Go', 36, 660, 9.5),
          line('Jane Doe', 184, 726, 22, 100),
          line('Staff Engineer | Payments | Go', 184, 705, 10.5, 320),
          line('Berlin, Germany', 184, 684, 10, 70),
          line('Summary', 184, 650, 14),
          line('Backend engineer building reliable payment services for teams.', 184, 630, 10.5, 370),
          line('Experience', 184, 600, 14),
          line('Acme Corp', 184, 580, 10.5),
          line('Engineer', 184, 565, 10.5),
          line('May 2022 - Present (2 years)', 184, 550, 9.5),
          line('Remote', 184, 536, 9.5),
          line('- Built payment services.', 196, 518, 9.5),
        ],
      },
    ])

    expect(imported.fullName).toBe('Jane Doe')
    expect(imported.headline).toBe('Staff Engineer | Payments | Go')
    expect(imported.location).toBe('Berlin, Germany')
    expect(imported.email).toBe('jane@example.com')
    expect(imported.skills).toEqual(['Go'])
    expect(imported.work[0]).toMatchObject({ company: 'Acme Corp', title: 'Engineer', start: 'May 2022', end: 'Present' })
    expect(imported.skipped).toEqual(['Work descriptions'])
  })

  it('returns no facts for an unrelated text PDF', () => {
    const imported = parseLinkedInPages([
      {
        width: 612,
        height: 792,
        lines: [line('Invoice', 72, 700, 16), line('Total: 42 EUR', 72, 670, 12)],
      },
    ])

    expect(imported.fullName).toBe('')
    expect(imported.work).toEqual([])
    expect(imported.education).toEqual([])
    expect(imported.skills).toEqual([])
  })
})

function existingProfile(): Profile {
  return {
    ...emptyProfile(),
    fullName: 'Jane Existing',
    headline: 'Old headline',
    email: '',
    summary: '',
    links: [{ label: '', url: 'https://www.linkedin.com/in/janedoe/' }],
    skills: ['typescript'],
    work: [
      { id: 'w_keep', company: 'Acme Corp', title: 'Senior Engineer', location: '', start: 'May 2022', end: '' },
      { id: 'w_old', company: 'Old Co', title: 'Analyst', location: 'Paris', start: '2019', end: '2020' },
    ],
    education: [
      { id: 'e_keep', institution: 'Tech University', degree: 'BSc Computer Science', start: '', end: '2020', details: '' },
    ],
  }
}

describe('mergeImportedProfile', () => {
  it('fills an empty profile and is idempotent on re-import', () => {
    const imported = parseLinkedInPages([pageOne, pageTwo])
    const first = mergeImportedProfile(emptyProfile(), imported)

    expect(first.profile.fullName).toBe('Jane Doe')
    expect(first.profile.links).toHaveLength(3)
    expect(first.profile.skills).toEqual(['TypeScript', 'React'])
    expect(first.profile.work).toHaveLength(2)
    expect(first.profile.work[0].id).toMatch(/^work_/)
    expect(first.profile.education).toHaveLength(2)
    expect(first.filled).toBe(6)
    expect(first.addedLinks).toBe(3)
    expect(first.addedSkills).toBe(2)
    expect(first.addedWork).toBe(2)
    expect(first.addedEducation).toBe(2)

    const second = mergeImportedProfile(first.profile, imported)
    expect(second.profile).toEqual(first.profile)
    expect(second.filled).toBe(0)
    expect(second.addedLinks).toBe(0)
    expect(second.addedSkills).toBe(0)
    expect(second.addedWork).toBe(0)
    expect(second.addedEducation).toBe(0)
  })

  it('keeps existing values, fills blanks and preserves IDs', () => {
    const result = mergeImportedProfile(existingProfile(), parseLinkedInPages([pageOne, pageTwo]))

    expect(result.profile.fullName).toBe('Jane Existing')
    expect(result.profile.headline).toBe('Old headline')
    expect(result.profile.email).toBe('jane@example.com')
    expect(result.profile.summary).toBe('Builds & ships web apps for teams.')
    expect(result.profile.links).toEqual([
      { label: 'LinkedIn', url: 'https://www.linkedin.com/in/janedoe/' },
      { label: 'Portfolio', url: 'https://github.com/janedoe' },
      { label: 'Personal', url: 'https://janedoe.dev/port-folio' },
    ])
    expect(result.profile.skills).toEqual(['typescript', 'React'])
    expect(result.profile.work).toEqual([
      { id: 'w_keep', company: 'Acme Corp', title: 'Senior Engineer', location: 'Berlin, Germany', start: 'May 2022', end: 'Present' },
      { id: 'w_old', company: 'Old Co', title: 'Analyst', location: 'Paris', start: '2019', end: '2020' },
      expect.objectContaining({ company: 'Globex', title: 'Engineer', location: 'Remote', start: 'September 2021', end: 'April 2022' }),
    ])
    expect(result.profile.work[2].id).toMatch(/^work_/)
    expect(result.profile.education).toEqual([
      { id: 'e_keep', institution: 'Tech University', degree: 'BSc Computer Science', start: '2018', end: '2020', details: 'Graduated with honours' },
      expect.objectContaining({
        institution: 'Business School',
        degree: 'MSc Software Engineering, Mobile Applications',
        start: 'April 2024',
        end: 'April 2025',
      }),
    ])
    expect(result.filled).toBe(9)
    expect(result.addedLinks).toBe(2)
    expect(result.addedSkills).toBe(1)
    expect(result.addedWork).toBe(1)
    expect(result.addedEducation).toBe(1)
  })

  it('adds a role with a conflicting start date rather than overwriting the existing one', () => {
    const profile = existingProfile()
    profile.work[0].start = '2020'
    const result = mergeImportedProfile(profile, parseLinkedInPages([pageOne, pageTwo]))

    expect(result.profile.work.find((work) => work.id === 'w_keep')?.start).toBe('2020')
    expect(result.profile.work.filter((work) => work.company === 'Acme Corp')).toHaveLength(2)
  })
})
