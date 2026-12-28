import { LOADING_VERBS } from '../../lib/composer/mockGenerate'
import type { ComposerBackstory } from '../../lib/database.types'

type Phase = 'idle' | 'looking' | 'ready' | 'complete'

export function ComposerAiAssistPanel({
  photoOnly,
  phase,
  verbIndex,
  who,
  where,
  whatHappened,
  error,
  onChange,
  onWrite,
  onStartOver,
}: {
  photoOnly: boolean
  phase: Phase
  verbIndex: number
  who: string
  where: string
  whatHappened: string
  error: string | null
  onChange: (field: keyof ComposerBackstory, value: string) => void
  onWrite: () => void
  onStartOver: () => void
}) {
  const canWrite = whatHappened.trim().length > 0 && phase === 'ready'

  return (
    <div className="flex h-full flex-col gap-3 px-4 py-5">
      <h3 className="text-sm font-semibold text-neutral-100">AI Assist</h3>

      {!photoOnly && (
        <p className="text-sm text-neutral-400">
          Photo only for now. Switch the post type to Photo to write from a
          Drive image.
        </p>
      )}

      {photoOnly && phase === 'idle' && (
        <p className="text-sm text-neutral-400">
          Pick a design from the brand Drive folder.
        </p>
      )}

      {photoOnly && phase === 'looking' && (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
          <span
            className="h-8 w-8 animate-spin rounded-full border-2 border-neutral-600 border-t-accent-500"
            aria-hidden
          />
          <p className="text-sm text-neutral-300">
            {LOADING_VERBS[verbIndex] ?? 'Looking at the photo…'}
          </p>
        </div>
      )}

      {photoOnly && (phase === 'ready' || phase === 'complete') && (
        <div className="flex flex-1 flex-col gap-3">
          <label className="block text-xs font-medium text-neutral-300">
            Who
            <input
              value={who}
              onChange={(e) => onChange('who', e.target.value)}
              disabled={phase === 'complete'}
              className="mt-1 w-full rounded-lg border border-neutral-600 bg-neutral-700 px-3 py-2 text-sm text-neutral-100 focus:border-accent-500 focus:outline-none focus:ring-1 focus:ring-accent-500 disabled:opacity-70"
            />
          </label>
          <label className="block text-xs font-medium text-neutral-300">
            Where
            <input
              value={where}
              onChange={(e) => onChange('where', e.target.value)}
              disabled={phase === 'complete'}
              className="mt-1 w-full rounded-lg border border-neutral-600 bg-neutral-700 px-3 py-2 text-sm text-neutral-100 focus:border-accent-500 focus:outline-none focus:ring-1 focus:ring-accent-500 disabled:opacity-70"
            />
          </label>
          <label className="block text-xs font-medium text-neutral-300">
            What happened
            <textarea
              value={whatHappened}
              onChange={(e) => onChange('what_happened', e.target.value)}
              disabled={phase === 'complete'}
              rows={4}
              className="mt-1 w-full resize-none rounded-lg border border-neutral-600 bg-neutral-700 px-3 py-2 text-sm text-neutral-100 focus:border-accent-500 focus:outline-none focus:ring-1 focus:ring-accent-500 disabled:opacity-70"
            />
          </label>

          {phase === 'ready' && (
            <button
              type="button"
              onClick={onWrite}
              disabled={!canWrite}
              className="self-start rounded-md bg-accent-600 px-4 py-2 text-sm font-medium text-neutral-950 hover:bg-accent-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Write caption
            </button>
          )}

          {phase === 'complete' && (
            <p className="text-sm text-neutral-300">
              Caption is in the post. Edit it on the left.
            </p>
          )}

          <button
            type="button"
            onClick={onStartOver}
            className="self-start text-xs text-neutral-500 underline-offset-2 hover:text-neutral-300 hover:underline"
          >
            Start over
          </button>
        </div>
      )}

      {error && (
        <p className="text-xs text-rose-300" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
