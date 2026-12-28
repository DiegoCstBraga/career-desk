import type { EducationEntry, LinkItem, Profile, WorkEntry } from '../types'
import { newId } from './id'

export type ImportedProfile = {
  fullName: string
  headline: string
  email: string
  phone: string
  location: string
  links: LinkItem[]
  summary: string
  skills: string[]
  work: Omit<WorkEntry, 'id'>[]
  education: Omit<EducationEntry, 'id'>[]
  skipped: string[]
}

export type ImportMergeResult = {
  profile: Profile
  filled: number
  addedLinks: number
  addedSkills: number
  addedWork: number
  addedEducation: number
}

export type PdfLine = {
  text: string
  x: number
  y: number
  width: number
  height: number
}

export type PdfPage = {
  width: number
  height: number
  lines: PdfLine[]
}

export const MAX_PDF_BYTES = 10 * 1024 * 1024
export const MAX_PDF_PAGES = 20

export class LinkedInImportError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'LinkedInImportError'
  }
}

type PdfFragment = {
  str: string
  x: number
  y: number
  width: number
  height: number
  hasEOL: boolean
}

type TextLine = PdfLine

const SECTION_NAMES = new Map<string, string>([
  ['contact', 'Contact'],
  ['top skills', 'Top Skills'],
  ['skills', 'Top Skills'],
  ['summary', 'Summary'],
  ['experience', 'Experience'],
  ['education', 'Education'],
  ['languages', 'Languages'],
  ['certifications', 'Certifications'],
  ['licenses & certifications', 'Certifications'],
  ['licenses and certifications', 'Certifications'],
  ['honors & awards', 'Honors & Awards'],
  ['organizations', 'Organizations'],
  ['projects', 'Projects'],
  ['volunteer experience', 'Volunteer Experience'],
  ['interests', 'Interests'],
  ['recommendations', 'Recommendations'],
  ['courses', 'Courses'],
  ['publications', 'Publications'],
  ['patents', 'Patents'],
  ['test scores', 'Test Scores'],
  ['causes', 'Causes'],
  ['featured', 'Featured'],
])

const MONTH =
  '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)'
const WORK_DATE_RE = new RegExp(
  `^((?:${MONTH}\\.?\\s+\\d{4}|\\d{4}))\\s*[-–—]\\s*((?:${MONTH}\\.?\\s+\\d{4}|\\d{4})|Present|Current)(?:\\s*\\([^)]*\\))?$`,
  'i',
)
const EDUCATION_DATE_RE = /^(.*?)\s*(?:·\s*)?\(([^()]*\d{4}[^()]*)\)\s*$/
const EDUCATION_DATE_PART_RE = new RegExp(`^(?:${MONTH}\\.?\\s+)?\\d{4}$`, 'i')
const BULLET_RE = /^[-•▪●]\s+/

function clean(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

function decodeEntities(text: string): string {
  const named: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code: string) => {
    if (code[0] === '#') {
      const value = code[1].toLowerCase() === 'x' ? Number.parseInt(code.slice(2), 16) : Number.parseInt(code.slice(1), 10)
      return Number.isFinite(value) && value > 0 && value <= 0x10ffff ? String.fromCodePoint(value) : match
    }
    return named[code.toLowerCase()] ?? match
  })
}

function sectionName(text: string): string | null {
  const key = clean(text).replace(/:$/, '').toLowerCase()
  return SECTION_NAMES.get(key) ?? null
}

function isPageFooter(line: TextLine): boolean {
  return /^page \d+ of \d+$/i.test(clean(line.text))
}

function isBullet(text: string): boolean {
  return BULLET_RE.test(text.trim())
}

function fragmentLines(fragments: PdfFragment[]): PdfLine[] {
  const lines: PdfLine[] = []
  let parts: PdfFragment[] = []

  function flush() {
    const present = parts.filter((part) => part.str.trim() !== '')
    if (present.length > 0) {
      let text = ''
      let previous: PdfFragment | null = null
      for (const part of present) {
        if (previous) {
          const gap = part.x - (previous.x + previous.width)
          if (gap > Math.max(0.8, part.height * 0.08) && !/\s$/.test(text) && !/^\s/.test(part.str)) {
            text += ' '
          }
        }
        text += part.str
        previous = part
      }
      const x = Math.min(...present.map((part) => part.x))
      const right = Math.max(...present.map((part) => part.x + part.width))
      const y = present[present.length - 1].y
      const height = Math.max(...present.map((part) => part.height))
      const cleaned = clean(decodeEntities(text))
      if (cleaned) lines.push({ text: cleaned, x, y, width: right - x, height })
    }
    parts = []
  }

  for (const fragment of fragments) {
    if (fragment.str !== '') {
      if (parts.length > 0) {
        const previous = parts[parts.length - 1]
        const baselineShift = Math.abs(fragment.y - previous.y)
        const tolerance = Math.max(0.5, Math.min(previous.height, fragment.height) * 0.25)
        if (baselineShift > tolerance) flush()
      }
      parts.push(fragment)
    }
    if (fragment.hasEOL) flush()
  }
  flush()
  return lines
}

function splitSections(lines: TextLine[]): { preamble: TextLine[]; sections: Array<{ name: string; lines: TextLine[] }> } {
  const preamble: TextLine[] = []
  const sections: Array<{ name: string; lines: TextLine[] }> = []
  let current: { name: string; lines: TextLine[] } | null = null

  for (const line of lines) {
    const heading = sectionName(line.text)
    if (heading) {
      current = { name: heading, lines: [] }
      sections.push(current)
    } else if (current) {
      current.lines.push(line)
    } else {
      preamble.push(line)
    }
  }
  return { preamble, sections }
}

function linesFor(sections: Array<{ name: string; lines: TextLine[] }>, ...names: string[]): TextLine[] {
  return sections.filter((section) => names.includes(section.name)).flatMap((section) => section.lines)
}

function linesToText(lines: TextLine[]): string {
  return clean(lines.map((line) => clean(line.text)).join(' '))
}

function looksLikeLocation(text: string): boolean {
  const value = clean(text)
  if (!value || value.length > 80) return false
  if (/[|@]/.test(value) || /\d/.test(value)) return false
  if (/^(?:https?:|www\.)/i.test(value)) return false
  if (/[.!?;:]$/.test(value)) return false
  return true
}

function parseHeader(lines: TextLine[], mainRight: number) {
  if (lines.length === 0) return { fullName: '', headline: '', location: '' }
  let nameIndex = 0
  for (let index = 1; index < lines.length; index++) {
    if (lines[index].height > lines[nameIndex].height) nameIndex = index
  }
  const fullName = clean(lines[nameIndex].text)
  const rest = lines.filter((_, index) => index !== nameIndex)
  let headlineLines = rest
  let location = ''

  if (rest.length >= 3) {
    location = clean(rest[rest.length - 1].text)
    headlineLines = rest.slice(0, -1)
  } else if (rest.length === 2) {
    const previousReachedRightEdge = rest[0].x + rest[0].width >= mainRight - 20
    if (!previousReachedRightEdge && looksLikeLocation(rest[1].text)) {
      location = clean(rest[1].text)
      headlineLines = [rest[0]]
    }
  }

  return {
    fullName,
    headline: linesToText(headlineLines),
    location: decodeEntities(location),
  }
}

function normalizeUrl(raw: string): string {
  const compact = raw.trim().replace(/\s+/g, '')
  if (!compact) return ''
  const candidate = /^[a-z][a-z0-9+.-]*:\/\//i.test(compact) ? compact : `https://${compact}`
  try {
    const url = new URL(candidate)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return ''
    return url.toString().replace(/\/+$/, '')
  } catch {
    return ''
  }
}

function defaultLinkLabel(url: string): string {
  const hostname = new URL(url).hostname
  if (hostname === 'linkedin.com' || hostname.endsWith('.linkedin.com')) return 'LinkedIn'
  if (hostname === 'github.com' || hostname.endsWith('.github.com')) return 'GitHub'
  return hostname.replace(/^www\./i, '')
}

function looksLikeUrl(text: string): boolean {
  return /^(?:https?:\/\/)?(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:[/?#]\S*)?$/i.test(text.trim())
}

function parseContact(lines: TextLine[]): { email: string; phone: string; links: LinkItem[] } {
  let email = ''
  let phone = ''
  const links: LinkItem[] = []
  let pendingUrl = ''

  function addLink(rawUrl: string, label?: string) {
    const url = normalizeUrl(rawUrl)
    if (!url) return
    const existing = links.find((link) => link.url === url)
    const nextLabel = clean(label ?? '')
    if (existing) {
      if (!existing.label && nextLabel) existing.label = nextLabel
      return
    }
    links.push({ label: nextLabel || defaultLinkLabel(url), url })
  }

  for (const line of lines) {
    const text = clean(line.text)
    if (!text) continue

    const emailMatch = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)
    if (emailMatch && !email) {
      email = emailMatch[0]
      continue
    }

    const withoutPhoneLabel = text.replace(/\s*\([A-Za-z ]+\)\s*$/, '').trim()
    const digits = withoutPhoneLabel.replace(/\D/g, '')
    if (!phone && /^\+?[\d\s().-]+$/.test(withoutPhoneLabel) && digits.length >= 6 && digits.length <= 15) {
      phone = withoutPhoneLabel
      if (pendingUrl) {
        addLink(pendingUrl)
        pendingUrl = ''
      }
      continue
    }

    const labelOnly = text.match(/^\(([^()]+)\)$/)
    if (labelOnly) {
      if (pendingUrl) {
        addLink(pendingUrl, labelOnly[1])
        pendingUrl = ''
      }
      continue
    }

    const fragmentWithLabel = text.match(/^(.*?)\s*\(([^()]+)\)$/)
    if (fragmentWithLabel && pendingUrl) {
      addLink(`${pendingUrl}${fragmentWithLabel[1].trim()}`, fragmentWithLabel[2])
      pendingUrl = ''
      continue
    }

    if (looksLikeUrl(text)) {
      if (pendingUrl) addLink(pendingUrl)
      pendingUrl = text
      continue
    }

    if (pendingUrl && !/\s/.test(text)) {
      pendingUrl += text
      continue
    }

    if (pendingUrl) {
      addLink(pendingUrl)
      pendingUrl = ''
    }
  }

  if (pendingUrl) addLink(pendingUrl)
  return { email, phone, links }
}

function parseSkills(sections: Array<{ name: string; lines: TextLine[] }>): string[] {
  const seen = new Set<string>()
  const skills: string[] = []
  for (const line of linesFor(sections, 'Top Skills')) {
    const skill = clean(line.text)
    const key = skill.toLowerCase()
    if (!skill || seen.has(key)) continue
    seen.add(key)
    skills.push(skill)
  }
  return skills
}

function parseWork(lines: TextLine[]): { work: Omit<WorkEntry, 'id'>[]; hasDescriptions: boolean } {
  const dateIndexes: number[] = []
  for (let index = 0; index < lines.length; index++) {
    if (WORK_DATE_RE.test(clean(lines[index].text))) dateIndexes.push(index)
  }
  if (dateIndexes.length === 0) return { work: [], hasDescriptions: lines.some((line) => isBullet(line.text)) }

  type Header = { start: number; lines: TextLine[] }
  const headers: Header[] = dateIndexes.map((dateIndex, index) => {
    const rangeStart = index === 0 ? 0 : dateIndexes[index - 1] + 1
    const dateHeight = lines[dateIndex].height
    let candidates: Array<{ line: TextLine; index: number }> = []
    for (let lineIndex = rangeStart; lineIndex < dateIndex; lineIndex++) {
      const line = lines[lineIndex]
      if (line.height > dateHeight + 0.25 && !isBullet(line.text)) {
        candidates.push({ line, index: lineIndex })
      }
    }
    if (candidates.length === 0) {
      const fallback: Array<{ line: TextLine; index: number }> = []
      for (let lineIndex = dateIndex - 1; lineIndex >= rangeStart && fallback.length < 2; lineIndex--) {
        if (!isBullet(lines[lineIndex].text)) fallback.unshift({ line: lines[lineIndex], index: lineIndex })
      }
      candidates = fallback
    }
    return { start: candidates[0]?.index ?? dateIndex, lines: candidates.map((candidate) => candidate.line) }
  })

  const work: Omit<WorkEntry, 'id'>[] = []
  for (let index = 0; index < dateIndexes.length; index++) {
    const dateIndex = dateIndexes[index]
    const date = clean(lines[dateIndex].text).match(WORK_DATE_RE)
    if (!date) continue
    const header = headers[index]
    const title = header.lines.length > 0 ? clean(header.lines[header.lines.length - 1].text) : ''
    const company = linesToText(header.lines.slice(0, -1))
    if (!company && !title) continue
    const nextStart = index + 1 < headers.length ? headers[index + 1].start : lines.length
    const locationLine = dateIndex + 1 < nextStart ? lines[dateIndex + 1] : null
    const location = locationLine && !isBullet(locationLine.text) ? clean(locationLine.text) : ''
    work.push({ company, title, location, start: clean(date[1]), end: clean(date[2]) })
  }

  return { work, hasDescriptions: lines.some((line) => isBullet(line.text)) }
}

function parseEducation(lines: TextLine[]): Omit<EducationEntry, 'id'>[] {
  const dateEntries: Array<{ index: number; degreePrefix: string; start: string; end: string }> = []
  for (let index = 0; index < lines.length; index++) {
    const match = clean(lines[index].text).match(EDUCATION_DATE_RE)
    if (!match) continue
    const parts = match[2].split(/\s*[-–—]\s*/).map(clean)
    if (parts.length === 0 || parts.length > 2 || !parts.every((part) => EDUCATION_DATE_PART_RE.test(part))) continue
    dateEntries.push({
      index,
      degreePrefix: match[1].replace(/\s*·\s*$/, '').trim(),
      start: parts.length === 2 ? parts[0] : '',
      end: parts[parts.length - 1],
    })
  }
  if (dateEntries.length === 0) return []

  const entryStarts = dateEntries.map((entry, index) => {
    const rangeStart = index === 0 ? 0 : dateEntries[index - 1].index + 1
    const dateHeight = lines[entry.index].height
    for (let lineIndex = rangeStart; lineIndex < entry.index; lineIndex++) {
      if (lines[lineIndex].height > dateHeight + 0.25) return lineIndex
    }
    return rangeStart
  })

  const education: Omit<EducationEntry, 'id'>[] = []
  for (let index = 0; index < dateEntries.length; index++) {
    const entry = dateEntries[index]
    const start = entryStarts[index]
    const dateHeight = lines[entry.index].height
    let institutionEnd = start
    while (institutionEnd < entry.index && lines[institutionEnd].height > dateHeight + 0.25) institutionEnd++
    let institutionLines: TextLine[]
    let degreeLines: TextLine[]
    if (institutionEnd > start && institutionEnd <= entry.index) {
      institutionLines = lines.slice(start, institutionEnd)
      degreeLines = lines.slice(institutionEnd, entry.index)
    } else {
      institutionLines = lines.slice(start, Math.min(start + 1, entry.index))
      degreeLines = lines.slice(Math.min(start + 1, entry.index), entry.index)
    }
    const institution = linesToText(institutionLines)
    const degree = clean([...degreeLines.map((line) => clean(line.text)), entry.degreePrefix].join(' ')).replace(/\s+([,;])/g, '$1')
    if (!institution && !degree) continue
    const detailsEnd = index + 1 < entryStarts.length ? entryStarts[index + 1] : lines.length
    const details = linesToText(lines.slice(entry.index + 1, detailsEnd))
    education.push({ institution, degree, start: entry.start, end: entry.end, details })
  }
  return education
}

function firstPageSidebarSplit(lines: TextLine[]): number {
  const xs = [...new Set(lines.map((line) => Math.round(line.x * 2) / 2))].sort((a, b) => a - b)
  let largestGap = 0
  let splitX = 0
  for (let index = 0; index + 1 < xs.length; index++) {
    const gap = xs[index + 1] - xs[index]
    if (gap > largestGap) {
      largestGap = gap
      splitX = (xs[index] + xs[index + 1]) / 2
    }
  }
  return largestGap >= 40 ? splitX : 0
}

export function parseLinkedInPages(pages: PdfPage[]): ImportedProfile {
  const sideLines: TextLine[] = []
  const mainLines: TextLine[] = []
  let splitX = pages[0] ? pages[0].width * 0.34 : 0

  pages.forEach((page, pageIndex) => {
    const sorted = page.lines
      .filter((line) => !isPageFooter(line))
      .sort((a, b) => b.y - a.y || a.x - b.x)
    if (pageIndex === 0) splitX = firstPageSidebarSplit(sorted)
    for (const line of sorted) {
      if (pageIndex === 0 && line.x < splitX) sideLines.push(line)
      else mainLines.push(line)
    }
  })

  const side = splitSections(sideLines)
  const main = splitSections(mainLines)
  const linkedInSections = [...side.sections, ...main.sections].some((section) =>
    ['Contact', 'Top Skills', 'Summary', 'Experience', 'Education'].includes(section.name),
  )
  if (!linkedInSections) {
    return {
      fullName: '',
      headline: '',
      email: '',
      phone: '',
      location: '',
      links: [],
      summary: '',
      skills: [],
      work: [],
      education: [],
      skipped: [],
    }
  }
  const mainRight = Math.max(0, ...mainLines.map((line) => line.x + line.width))
  const header = parseHeader(main.preamble, mainRight)
  const contact = parseContact(linesFor(side.sections, 'Contact'))
  const summary = decodeEntities(linesToText(linesFor(main.sections, 'Summary')))
  const skills = parseSkills(side.sections)
  const experienceLines = linesFor(main.sections, 'Experience')
  const parsedWork = parseWork(experienceLines)
  const educationLines = linesFor(main.sections, 'Education')
  const education = parseEducation(educationLines)
  const skipped: string[] = []

  for (const section of [...side.sections, ...main.sections]) {
    const imported =
      section.name === 'Contact' ||
      section.name === 'Top Skills' ||
      section.name === 'Summary' ||
      section.name === 'Experience' ||
      section.name === 'Education'
    if (!imported && section.lines.length > 0 && !skipped.includes(section.name)) skipped.push(section.name)
  }
  if (parsedWork.hasDescriptions) skipped.push('Work descriptions')
  if (experienceLines.length > 0 && parsedWork.work.length === 0) skipped.push('Experience (format not recognised)')
  if (educationLines.length > 0 && education.length === 0) skipped.push('Education (format not recognised)')

  return {
    ...header,
    ...contact,
    summary,
    skills,
    work: parsedWork.work,
    education,
    skipped,
  }
}

function hasImportedFacts(imported: ImportedProfile): boolean {
  return Boolean(
    imported.fullName ||
      imported.headline ||
      imported.email ||
      imported.phone ||
      imported.location ||
      imported.links.length ||
      imported.summary ||
      imported.skills.length ||
      imported.work.length ||
      imported.education.length,
  )
}

export async function readLinkedInPdf(file: File): Promise<ImportedProfile> {
  if (file.size > MAX_PDF_BYTES) throw new LinkedInImportError('That PDF is larger than 10 MB.')
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (bytes.length < 5 || String.fromCharCode(...bytes.slice(0, 5)) !== '%PDF-') {
    throw new LinkedInImportError('That file is not a PDF.')
  }

  const [pdfjs, worker] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ])
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  const loadingTask = pdfjs.getDocument({ data: bytes, useWorkerFetch: false })

  try {
    const doc = await loadingTask.promise
    if (doc.numPages > MAX_PDF_PAGES) {
      throw new LinkedInImportError(`That PDF has more than ${MAX_PDF_PAGES} pages.`)
    }
    const pages: PdfPage[] = []
    for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber++) {
      const page = await doc.getPage(pageNumber)
      const content = await page.getTextContent()
      const fragments: PdfFragment[] = []
      for (const item of content.items) {
        if (!('str' in item)) continue
        fragments.push({
          str: item.str,
          x: item.transform[4],
          y: item.transform[5],
          width: item.width,
          height: item.height,
          hasEOL: item.hasEOL,
        })
      }
      pages.push({ width: page.view[2] - page.view[0], height: page.view[3] - page.view[1], lines: fragmentLines(fragments) })
      page.cleanup()
    }
    const imported = parseLinkedInPages(pages)
    if (!hasImportedFacts(imported)) {
      throw new LinkedInImportError(
        'Could not find LinkedIn profile details in that PDF. In LinkedIn, export your profile with Save to PDF and try that file.',
      )
    }
    return imported
  } catch (error) {
    if (error instanceof LinkedInImportError) throw error
    const name = error instanceof Error ? error.name : ''
    if (name === 'PasswordException') {
      throw new LinkedInImportError('That PDF is password-protected. Export an unlocked copy from LinkedIn and try again.')
    }
    if (name === 'InvalidPDFException') {
      throw new LinkedInImportError('That PDF is damaged or not a valid PDF.')
    }
    throw new LinkedInImportError(`Could not read that PDF${error instanceof Error && error.message ? `: ${error.message}` : '.'}`)
  } finally {
    await loadingTask.destroy().catch(() => undefined)
  }
}

function norm(value: string): string {
  return clean(value).toLowerCase()
}

function normalizedUrl(url: string): string {
  return url
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/\/+$/, '')
}

/**
 * Adds imported facts without overwriting existing values or removing entries.
 * Matching work roles keep their IDs so saved CVs continue to resolve them.
 */
export function mergeImportedProfile(profile: Profile, imported: ImportedProfile): ImportMergeResult {
  const next = structuredClone(profile)
  let filled = 0
  let addedLinks = 0
  let addedSkills = 0
  let addedWork = 0
  let addedEducation = 0

  for (const field of ['fullName', 'headline', 'email', 'phone', 'location', 'summary'] as const) {
    if (!next[field].trim() && imported[field].trim()) {
      next[field] = imported[field].trim()
      filled++
    }
  }

  for (const importedLink of imported.links) {
    if (!importedLink.url.trim()) continue
    const key = normalizedUrl(importedLink.url)
    const existing = next.links.find((link) => normalizedUrl(link.url) === key)
    if (existing) {
      if (!existing.label.trim() && importedLink.label.trim()) {
        existing.label = importedLink.label.trim()
        filled++
      }
      continue
    }
    next.links.push({ label: importedLink.label.trim(), url: importedLink.url.trim() })
    addedLinks++
  }

  const skillKeys = new Set(next.skills.map((skill) => norm(skill)))
  for (const skill of imported.skills) {
    const value = clean(skill)
    const key = value.toLowerCase()
    if (!value || skillKeys.has(key)) continue
    skillKeys.add(key)
    next.skills.push(value)
    addedSkills++
  }

  for (const importedWork of imported.work) {
    const companyKey = norm(importedWork.company)
    const titleKey = norm(importedWork.title)
    const startKey = norm(importedWork.start)
    let existing = next.work.find((work) => {
      if (norm(work.company) !== companyKey || norm(work.title) !== titleKey) return false
      const existingStart = norm(work.start)
      return !startKey || !existingStart || existingStart === startKey
    })
    if (!existing) {
      existing = { ...importedWork, id: newId('work') }
      next.work.push(existing)
      addedWork++
      continue
    }
    for (const field of ['location', 'start', 'end'] as const) {
      if (!existing[field].trim() && importedWork[field].trim()) {
        existing[field] = importedWork[field].trim()
        filled++
      }
    }
  }

  for (const importedEducation of imported.education) {
    const institutionKey = norm(importedEducation.institution)
    const degreeKey = norm(importedEducation.degree)
    let existing = next.education.find(
      (entry) => norm(entry.institution) === institutionKey && norm(entry.degree) === degreeKey,
    )
    if (!existing) {
      existing = { ...importedEducation, id: newId('edu') }
      next.education.push(existing)
      addedEducation++
      continue
    }
    for (const field of ['start', 'end', 'details'] as const) {
      if (!existing[field].trim() && importedEducation[field].trim()) {
        existing[field] = importedEducation[field].trim()
        filled++
      }
    }
  }

  return { profile: next, filled, addedLinks, addedSkills, addedWork, addedEducation }
}
