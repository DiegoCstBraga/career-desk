import { describe, expect, it } from 'vitest'
import type { CvContent, Profile } from '../types'
import { escapeLatex, renderLatex, sanitizeUrl } from './latex'

const profile: Profile = {
  fullName: 'Jane Doe',
  headline: 'Senior Engineer',
  email: 'jane_doe@example.com',
  phone: '+1 (555) 010-2030',
  location: 'Berlin, Germany',
  links: [
    { label: 'LinkedIn', url: 'linkedin.com/in/janedoe' },
    { label: 'Bad link', url: 'javascript:alert(1)' },
  ],
  summary: 'Base summary that must not be used directly.',
  skills: ['TypeScript', 'Go'],
  work: [
    {
      id: 'w1',
      company: 'Acme Corp',
      title: 'Senior Engineer',
      location: 'Remote',
      start: '2022',
      end: 'Present',
    },
    {
      id: 'w2',
      company: 'Globex',
      title: 'Engineer',
      location: '',
      start: '2019',
      end: '2022',
    },
  ],
  education: [
    {
      id: 'e1',
      institution: 'TU Berlin',
      degree: 'BSc Computer Science',
      start: '2015',
      end: '2019',
      details: 'Graduated with honours',
    },
  ],
  updatedAt: '',
}

const content: CvContent = {
  summary: 'Built C++ & 100% reliable systems #1 with under_score $5 {x} ~ ^ \\ end.',
  skills: ['C++', 'Node_JS'],
  experience: [
    {
      workId: 'w1',
      bullets: [{ text: 'Cut latency by 50% using A&B.' }, { text: 'Led the payments migration.' }],
    },
  ],
}

describe('escapeLatex', () => {
  it('escapes all LaTeX-special characters in one pass', () => {
    expect(escapeLatex('\\ & % $ # _ { } ~ ^')).toBe(
      '\\textbackslash{} \\& \\% \\$ \\# \\_ \\{ \\} \\textasciitilde{} \\textasciicircum{}',
    )
  })
})

describe('sanitizeUrl', () => {
  it('accepts http(s), mailto, tel and bare domains, and rejects dangerous schemes', () => {
    expect(sanitizeUrl('linkedin.com/in/janedoe')).toBe('https://linkedin.com/in/janedoe')
    expect(sanitizeUrl('https://example.com/a?b=1')).toBe('https://example.com/a?b=1')
    expect(sanitizeUrl('mailto:jane@example.com')).toBe('mailto:jane@example.com')
    expect(sanitizeUrl('javascript:alert(1)')).toBeNull()
    expect(sanitizeUrl('data:text/html,hi')).toBeNull()
    expect(sanitizeUrl('not a url')).toBeNull()
  })
})

describe('renderLatex', () => {
  const tex = renderLatex(profile, content)

  it('uses the fixed template and resolves facts from the Profile', () => {
    expect(tex).toContain('\\documentclass[10pt,letterpaper]{article}')
    expect(tex).toContain('{\\LARGE\\bfseries Jane Doe}')
    expect(tex).toContain('\\textit{Senior Engineer}')
    expect(tex).toContain('\\textbf{Senior Engineer} \\hfill 2022 -- Present')
    expect(tex).toContain('\\textit{Acme Corp, Remote}')
    expect(tex).toContain('\\textbf{BSc Computer Science} \\hfill 2015 -- 2019')
    expect(tex).toContain('\\textit{TU Berlin}')
    expect(tex).toContain('\\end{document}')
  })

  it('escapes structured content, skills, and profile facts', () => {
    expect(tex).toContain(
      'Built C++ \\& 100\\% reliable systems \\#1 with under\\_score \\$5 \\{x\\} \\textasciitilde{} \\textasciicircum{} \\textbackslash{} end.',
    )
    expect(tex).toContain('C++, Node\\_JS')
    expect(tex).toContain('\\item Cut latency by 50\\% using A\\&B.')
    expect(tex).toContain('jane\\_doe@example.com')
    expect(tex).toContain('https://linkedin.com/in/janedoe')
  })

  it('drops unsafe link targets but keeps their label as plain text', () => {
    expect(tex).not.toContain('javascript:')
    expect(tex).toContain('Bad link')
  })

  it('ignores experience entries with unknown workIds and does not leak AI-invented facts', () => {
    const unknown = renderLatex(profile, {
      ...content,
      experience: [
        { workId: 'invented', bullets: [{ text: 'Should not render' }] },
        { workId: 'w1', bullets: [] },
      ],
    })
    expect(unknown).not.toContain('Should not render')
    expect(unknown).not.toContain('invented')
  })

  it('omits empty sections', () => {
    const sparse = renderLatex(
      { ...profile, education: [], summary: '', links: [], email: '', phone: '', location: '' },
      { summary: '', skills: [], experience: [] },
    )
    expect(sparse).not.toContain('\\cvsection{Summary}')
    expect(sparse).not.toContain('\\cvsection{Skills}')
    expect(sparse).not.toContain('\\cvsection{Experience}')
    expect(sparse).not.toContain('\\cvsection{Education}')
  })

  it('normalizes typographic characters and strips emoji', () => {
    const cleaned = renderLatex(profile, {
      ...content,
      summary: 'Built \u201Cfast\u201D tools \u2014 2x \u{1F680}',
    })
    expect(cleaned).toContain('Built "fast" tools --- 2x')
    expect(cleaned).not.toContain('\u{1F680}')
  })
})
