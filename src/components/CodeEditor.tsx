import { useEffect, useRef } from 'react'
import { basicSetup } from 'codemirror'
import { EditorState } from '@codemirror/state'
import { EditorView, keymap } from '@codemirror/view'
import { StreamLanguage } from '@codemirror/language'
import { stex } from '@codemirror/legacy-modes/mode/stex'
import { markdown } from '@codemirror/lang-markdown'

type Props = {
  value: string
  onChange: (value: string) => void
  language: 'latex' | 'markdown'
  onSave?: () => void
  ariaLabel?: string
  className?: string
}

export function CodeEditor({ value, onChange, language, onSave, ariaLabel, className }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const viewRef = useRef<EditorView | null>(null)
  const onChangeRef = useRef(onChange)
  const onSaveRef = useRef(onSave)
  const initialValueRef = useRef(value)
  const externalUpdateRef = useRef(false)

  useEffect(() => {
    onChangeRef.current = onChange
    onSaveRef.current = onSave
  })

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
        EditorView.theme({
          '&': { height: '100%', fontSize: '13px' },
          '.cm-scroller': {
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
            lineHeight: '1.6',
          },
          '.cm-content': { padding: '10px 0' },
          '.cm-gutters': { backgroundColor: '#faf9f6', borderRight: '1px solid #eceae4', color: '#9a978e' },
          '.cm-activeLine': { backgroundColor: '#f4f7f5' },
          '.cm-activeLineGutter': { backgroundColor: '#edf2ef' },
          '&.cm-focused': { outline: 'none' },
        }),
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
    const current = view.state.doc.toString()
    if (value !== current) {
      externalUpdateRef.current = true
      view.dispatch({ changes: { from: 0, to: current.length, insert: value } })
      externalUpdateRef.current = false
    }
  }, [value])

  return <div ref={containerRef} className={`code-editor ${className ?? ''}`} />
}
