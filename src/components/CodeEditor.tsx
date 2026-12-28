import { useEffect, useRef } from 'react'
import { basicSetup } from 'codemirror'
import { Compartment, EditorState, Prec } from '@codemirror/state'
import { EditorView, keymap } from '@codemirror/view'
import { StreamLanguage } from '@codemirror/language'
import { stex } from '@codemirror/legacy-modes/mode/stex'
import { markdown } from '@codemirror/lang-markdown'
import { oneDark } from '@codemirror/theme-one-dark'
import { useTheme } from '../theme'

type Props = {
  value: string
  onChange: (value: string) => void
  language: 'latex' | 'markdown'
  onSave?: () => void
  ariaLabel?: string
  className?: string
}

const editorTheme = EditorView.theme({
  '&': {
    height: '100%',
    fontSize: '13px',
    backgroundColor: 'var(--editor-bg)',
    color: 'var(--ink)',
  },
  '.cm-scroller': {
    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
    lineHeight: '1.6',
  },
  '.cm-content': { padding: '10px 0', caretColor: 'var(--ink)' },
  '.cm-cursor, .cm-dropCursor': { borderLeftColor: 'var(--ink)' },
  '.cm-gutters': {
    backgroundColor: 'var(--editor-gutter-bg)',
    borderRight: '1px solid var(--editor-gutter-border)',
    color: 'var(--editor-gutter-ink)',
  },
  '.cm-activeLine': { backgroundColor: 'var(--editor-active-line)' },
  '.cm-activeLineGutter': { backgroundColor: 'var(--editor-active-gutter)' },
  '&.cm-focused': { outline: 'none' },
  '.cm-selectionBackground, &.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-content ::selection': {
    backgroundColor: 'var(--editor-selection)',
  },
  '.cm-selectionMatch': { backgroundColor: 'var(--editor-selection-match)' },
  '.cm-searchMatch': {
    backgroundColor: 'var(--editor-search-match)',
    outline: '1px solid var(--editor-search-outline)',
  },
  '.cm-searchMatch.cm-searchMatch-selected': { backgroundColor: 'var(--editor-search-selected)' },
  '&.cm-focused .cm-matchingBracket, &.cm-focused .cm-nonmatchingBracket': {
    backgroundColor: 'var(--editor-bracket)',
  },
  '.cm-panels': { backgroundColor: 'var(--surface-soft)', color: 'var(--ink)' },
  '.cm-panels.cm-panels-top': { borderBottom: '1px solid var(--border)' },
  '.cm-panels.cm-panels-bottom': { borderTop: '1px solid var(--border)' },
  '.cm-button': {
    color: 'var(--ink)',
    border: '1px solid var(--border-strong)',
    borderRadius: '6px',
    backgroundImage: 'none',
    backgroundColor: 'var(--surface)',
  },
  '.cm-textfield': {
    color: 'var(--ink)',
    border: '1px solid var(--border-strong)',
    borderRadius: '6px',
    backgroundColor: 'var(--field-bg)',
  },
  '.cm-tooltip': {
    backgroundColor: 'var(--surface)',
    color: 'var(--ink)',
    border: '1px solid var(--border-strong)',
  },
  '.cm-tooltip .cm-tooltip-arrow:before': {
    borderTopColor: 'var(--border-strong)',
    borderBottomColor: 'var(--border-strong)',
  },
  '.cm-tooltip .cm-tooltip-arrow:after': {
    borderTopColor: 'var(--surface)',
    borderBottomColor: 'var(--surface)',
  },
  '.cm-tooltip-autocomplete > ul > li[aria-selected]': {
    backgroundColor: 'var(--ghost-hover)',
    color: 'var(--ink)',
  },
  '.cm-foldPlaceholder': {
    backgroundColor: 'var(--surface-soft)',
    border: '1px solid var(--border)',
    color: 'var(--muted)',
  },
})

// oneDark is mounted after other theme extensions, so raise our token overrides above it.
const themedEditor = Prec.highest(editorTheme)
const darkThemedEditor = [oneDark, themedEditor]

export function CodeEditor({ value, onChange, language, onSave, ariaLabel, className }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const viewRef = useRef<EditorView | null>(null)
  const onChangeRef = useRef(onChange)
  const onSaveRef = useRef(onSave)
  const initialValueRef = useRef(value)
  const externalUpdateRef = useRef(false)
  const themeCompartmentRef = useRef(new Compartment())
  const { resolved: theme } = useTheme()
  const themeRef = useRef(theme)

  useEffect(() => {
    onChangeRef.current = onChange
    onSaveRef.current = onSave
  })

  useEffect(() => {
    themeRef.current = theme
  }, [theme])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const state = EditorState.create({
      doc: initialValueRef.current,
      extensions: [
        basicSetup,
        language === 'markdown' ? markdown() : StreamLanguage.define(stex),
        EditorView.lineWrapping,
        keymap.of([
          {
            key: 'Mod-s',
            preventDefault: true,
            run: () => {
              onSaveRef.current?.()
              return true
            },
          },
        ]),
        EditorView.updateListener.of((update) => {
          // External value syncs (AI apply, regenerate, reload) must not count as user edits.
          if (update.docChanged && !externalUpdateRef.current) {
            onChangeRef.current(update.state.doc.toString())
          }
        }),
        themeCompartmentRef.current.of(themeRef.current === 'dark' ? darkThemedEditor : themedEditor),
        EditorView.contentAttributes.of({ 'aria-label': ariaLabel ?? `${language} editor` }),
      ],
    })

    const view = new EditorView({ state, parent: container })
    viewRef.current = view
    return () => {
      view.destroy()
      viewRef.current = null
    }
  }, [language, ariaLabel])

  useEffect(() => {
    const view = viewRef.current
    if (!view) return
    view.dispatch({
      effects: themeCompartmentRef.current.reconfigure(theme === 'dark' ? darkThemedEditor : themedEditor),
    })
  }, [theme])

  useEffect(() => {
    const view = viewRef.current
    if (!view) return
    const current = view.state.doc.toString()
    if (value !== current) {
      externalUpdateRef.current = true
      view.dispatch({ changes: { from: 0, to: current.length, insert: value } })
      externalUpdateRef.current = false
    }
  }, [value])

  return <div ref={containerRef} className={`code-editor ${className ?? ''}`} />
}
