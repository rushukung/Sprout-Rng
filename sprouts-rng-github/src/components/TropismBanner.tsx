import { memo, useEffect, useRef, useState } from 'react'
import { TROPISM_DEFINITIONS } from '../data/botanyData'
import { gameStore, useGameSelector } from '../store/gameStore'

export const TropismBanner = memo(function TropismBanner() {
  const activeTropism = useGameSelector((s) => s.activeTropism)
  const startedAt = useGameSelector((s) => s.tropismStartedAt)
  const durationMs = useGameSelector((s) => s.tropismDurationMs)

  const [secondsLeft, setSecondsLeft] = useState(() =>
    Math.max(0, Math.ceil((startedAt + durationMs - Date.now()) / 1000)),
  )
  const progressBarRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    let rafId = 0
    const updateProgress = () => {
      const now = Date.now()
      const elapsed = now - startedAt
      const remaining = Math.max(0, durationMs - elapsed)
      const ratio = durationMs > 0 ? remaining / durationMs : 0
      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${ratio.toFixed(4)})`
      }
      if (remaining <= 0) {
        gameStore.rotateTropismIfDue()
      }
      rafId = window.requestAnimationFrame(updateProgress)
    }

    const secInterval = window.setInterval(() => {
      const rem = Math.max(
        0,
        Math.ceil((startedAt + durationMs - Date.now()) / 1000),
      )
      setSecondsLeft(rem)
      if (rem <= 0) {
        gameStore.rotateTropismIfDue()
      }
    }, 500)

    rafId = window.requestAnimationFrame(updateProgress)
    return () => {
      window.cancelAnimationFrame(rafId)
      window.clearInterval(secInterval)
    }
  }, [startedAt, durationMs])

  const tropism = TROPISM_DEFINITIONS[activeTropism]
  const mins = Math.floor(secondsLeft / 60)
  const secs = String(secondsLeft % 60).padStart(2, '0')

  return (
    <div
      className="relative overflow-hidden rounded-2xl border px-4 py-2.5 transition-colors duration-500"
      style={{
        backgroundColor: tropism.bgTint,
        borderColor: `${tropism.accentColor}55`,
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-extrabold tracking-wide text-[#091410]"
            style={{ backgroundColor: tropism.accentColor }}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[#091410] animate-pulse" />
            {tropism.name}: {tropism.weatherTitle}
          </span>
          <span className="text-sm font-bold text-[#ECF5EC]">
            {tropism.effectSummary}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <span className="hidden text-xs text-[#9EC2B0] xl:inline">
            {tropism.biologyRule}
          </span>
          <span
            className="rounded-lg bg-[#091410]/70 px-2.5 py-1 text-xs font-bold tabular-nums"
            style={{ color: tropism.accentColor }}
            title="Time until greenhouse climate shifts to the next Tropism event"
          >
            {mins}:{secs}
          </span>
        </div>
      </div>

      {/* Smooth GPU-composited countdown bar updated via ref */}
      <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-[#091410]/60">
        <div
          ref={progressBarRef}
          className="h-full w-full origin-left rounded-full"
          style={{
            backgroundColor: tropism.accentColor,
            transform: 'scaleX(1)',
          }}
        />
      </div>
    </div>
  )
})
