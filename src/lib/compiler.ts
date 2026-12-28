import { SiglumCompiler, resolveRuntime } from '@siglum/engine'
import workerUrl from '@siglum/engine/worker?url'

export class CompileError extends Error {
  log: string

  constructor(message: string, log = '') {
    super(message)
    this.name = 'CompileError'
    this.log = log
  }
}

export type CompiledPdf = {
  pdf: Uint8Array<ArrayBuffer>
  log: string
}

let compilerPromise: Promise<SiglumCompiler> | null = null
let progressListener: ((message: string) => void) | null = null

async function getCompiler(): Promise<SiglumCompiler> {
  if (!compilerPromise) {
    compilerPromise = (async () => {
      progressListener?.('Loading TeX runtime...')
      const runtime = await resolveRuntime()
      const compiler = new SiglumCompiler({
        ...runtime,
        workerUrl,
        onProgress: (stage, detail) => {
          progressListener?.(detail ? `${stage}: ${detail}` : stage)
        },
        onLog: () => undefined,
      })
      await compiler.init()
      return compiler
    })().catch((error: unknown) => {
      compilerPromise = null
      throw error
    })
  }
  return compilerPromise
}

export async function compileLatex(
  source: string,
  onProgress?: (message: string) => void,
): Promise<CompiledPdf> {
  progressListener = onProgress ?? null
  try {
    const compiler = await getCompiler()
    onProgress?.('Compiling PDF...')
    const result = await compiler.compile(source, { engine: 'pdflatex' })
    if (!result.success) {
      throw new CompileError(result.error || 'LaTeX compilation failed.', result.log ?? '')
    }
    return { pdf: result.pdf, log: result.log ?? '' }
  } catch (error) {
    if (error instanceof CompileError) throw error
    throw new CompileError(error instanceof Error ? error.message : 'LaTeX compilation failed.')
  } finally {
    progressListener = null
  }
}
