import { memo, useMemo, useState } from 'react'
import {
  computeConservatoryStats,
  formatCompactNumber,
} from '../engine/photosynthesis'
import { gameStore, useGameSelector } from '../store/gameStore'

interface TopConservatoryBarProps {
  onOpenGuide: () => void
}

export const TopConservatoryBar = memo(function TopConservatoryBar({
  onOpenGuide,
}: TopConservatoryBarProps) {
  const soundMuted = useGameSelector((s) => s.soundMuted)
  const discoveredSpecies = useGameSelector((s) => s.discoveredSpecies)
  const [confirmReset, setConfirmReset] = useState(false)

  const speciesCount = Object.values(discoveredSpecies).filter(Boolean).length

  return (
    <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#29473A] bg-[#13251E] px-4 py-3 shadow-md">
      {/* Brand Title */}
      <div className="flex items-center gap-3">
        <div
          aria-hidden="true"
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#3CF281]/40 bg-[#0D1C16] shadow-[0_0_16px_rgba(60,242,129,0.2)]"
        >
          <svg
            viewBox="0 0 28 28"
            className="h-6 w-6"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M14 24V12"
              stroke="#3CF281"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <path
              d="M14 15C9 15 6 11.5 6 6.5C11 6.5 14 9.5 14 15Z"
              fill="#3CF281"
            />
            <path
              d="M14 12C19 12 22 8.5 22 4C17 4 14 7 14 12Z"
              fill="#86EFAC"
            />
          </svg>
        </div>
        <div>
          <h1 className="font-['Young_Serif',serif] text-xl leading-tight text-[#ECF5EC] sm:text-2xl">
            Sprout’s RNG
          </h1>
          <p className="text-xs text-[#9EC2B0]">
            Botanical Gacha & Auto-Photosynthesis Conservatory
          </p>
        </div>
      </div>

      {/* Isolated High-Frequency Glucose Readout */}
      <GlucoseReadoutPill />

      {/* Right Utility Controls */}
      <div className="flex flex-wrap items-center gap-2">
        {typeof window !== 'undefined' &&
        (window.location.hostname === '127.0.0.1' ||
          window.location.hostname === 'localhost') ? (
          <a
            href="/sprouts-rng-github.zip"
            download="sprouts-rng-github.zip"
            className="rounded-xl border border-[#FFC845]/50 bg-[#FFC845]/15 px-3 py-2 text-xs font-extrabold text-[#FFC845] transition hover:bg-[#FFC845]/25"
          >
            Download .zip
          </a>
        ) : null}

        <button
          type="button"
          onClick={onOpenGuide}
          className="cursor-pointer rounded-xl border border-[#37614F] bg-[#193228] px-3.5 py-2 text-xs font-extrabold text-[#ECF5EC] transition hover:border-[#3CF281]"
        >
          Field Guide ({speciesCount}/10)
        </button>

        <button
          type="button"
          onClick={() => gameStore.setSoundMuted(!soundMuted)}
          aria-pressed={soundMuted}
          className="cursor-pointer rounded-xl border border-[#29473A] bg-[#0E1C16] px-3 py-2 text-xs font-bold text-[#9EC2B0] hover:text-[#ECF5EC]"
        >
          Sound: {soundMuted ? 'Off' : 'On'}
        </button>

        {confirmReset ? (
          <div className="flex items-center gap-1.5 rounded-xl border border-[#FB7185]/60 bg-[#2A141A] px-2.5 py-1">
            <button
              type="button"
              onClick={() => {
                gameStore.resetProgress()
                setConfirmReset(false)
              }}
              className="cursor-pointer rounded-lg bg-[#F43F5E] px-2.5 py-1 text-xs font-extrabold text-white"
            >
              Confirm reset
            </button>
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="cursor-pointer px-1.5 text-xs font-bold text-[#FECDD3]"
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="cursor-pointer rounded-xl border border-[#29473A] bg-[#0E1C16] px-3 py-2 text-xs font-bold text-[#8BAFA0] hover:border-[#FB7185]/50 hover:text-[#FDA4AF]"
          >
            Reset save
          </button>
        )}
      </div>
    </header>
  )
})

const GlucoseReadoutPill = memo(function GlucoseReadoutPill() {
  const gp = useGameSelector((s) => s.gp)
  const pots = useGameSelector((s) => s.pots)
  const activeTropism = useGameSelector((s) => s.activeTropism)
  const shopLevels = useGameSelector((s) => s.shopLevels)

  const totalGpPerSec = useMemo(() => {
    return computeConservatoryStats({
      ...gameStore.getState(),
      pots,
      activeTropism,
      shopLevels,
    }).totalGpPerSecond
  }, [pots, activeTropism, shopLevels])

  return (
    <div className="flex items-center gap-3 rounded-2xl border border-[#3B634F] bg-[#0C1914] px-4 py-2">
      <div>
        <div className="text-[11px] font-bold text-[#9EC2B0]">
          Glucose Points (GP)
        </div>
        <div className="font-['Young_Serif',serif] text-xl leading-none tabular-nums text-[#FFC845]">
          {formatCompactNumber(gp)} GP
        </div>
      </div>
      <div className="h-7 w-px bg-[#233E32]" />
      <div>
        <div className="text-[11px] font-bold text-[#9EC2B0]">
          Photosynthesis
        </div>
        <div className="text-sm font-extrabold tabular-nums text-[#3CF281]">
          +{formatCompactNumber(totalGpPerSec)}/s
        </div>
      </div>
    </div>
  )
})
