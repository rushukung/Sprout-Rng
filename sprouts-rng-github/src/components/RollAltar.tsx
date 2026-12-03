import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  PART_SLOTS_ORDER,
  RARITY_COLORS,
  SLOT_DEFINITIONS,
  SPECIES_MAP,
} from '../data/botanyData'
import { botanicalAudio } from '../engine/audio'
import { computeLuckSummary, pickVisualDecoyPart } from '../engine/rng'
import { gameStore, useGameSelector } from '../store/gameStore'
import type {
  PartSlotId,
  RolledPartResult,
  SpeciesId,
} from '../types/game'

export const RollAltar = memo(function RollAltar() {
  const autoRollEnabled = useGameSelector((s) => s.autoRollEnabled)
  const skipAnimationEnabled = useGameSelector((s) => s.skipAnimationEnabled)
  const freeRollCharges = useGameSelector((s) => s.freeRollCharges)
  const nutrientSurgeRollsLeft = useGameSelector(
    (s) => s.nutrientSurgeRollsLeft,
  )
  const totalRolls = useGameSelector((s) => s.totalRolls)
  const lastRollResult = useGameSelector((s) => s.lastRollResult)
  const shopLevels = useGameSelector((s) => s.shopLevels)
  const activeTropism = useGameSelector((s) => s.activeTropism)
  const activePotIndex = useGameSelector((s) => s.activePotIndex)
  const activePot = useGameSelector((s) => s.pots[s.activePotIndex])
  const pots = useGameSelector((s) => s.pots)

  const [isSpinning, setIsSpinning] = useState(false)
  const [decoyPreview, setDecoyPreview] = useState<{
    speciesId: SpeciesId
    slotId: PartSlotId
  } | null>(null)
  const [flashColor, setFlashColor] = useState<string | null>(null)

  const spinRafRef = useRef<number>(0)
  const pendingUseFreeRef = useRef(false)
  const isSpinningRef = useRef(false)

  const duckweedCount = useMemo(() => {
    let count = 0
    for (const pot of pots) {
      if (!pot.unlocked || pot.assignedSpeciesId !== 'duckweed') continue
      for (const s of PART_SLOTS_ORDER) {
        if (pot.slots[s]?.speciesId === 'duckweed') count += 1
      }
    }
    return count
  }, [pots])

  const luckSummary = useMemo(
    () => computeLuckSummary(gameStore.getState()),
    [shopLevels, activeTropism, nutrientSurgeRollsLeft],
  )

  const finishRollNow = useCallback(() => {
    if (spinRafRef.current) {
      window.cancelAnimationFrame(spinRafRef.current)
      spinRafRef.current = 0
    }
    isSpinningRef.current = false
    setIsSpinning(false)
    setDecoyPreview(null)

    const rolled: RolledPartResult = gameStore.performRoll(
      pendingUseFreeRef.current,
    )
    pendingUseFreeRef.current = false

    const sp = SPECIES_MAP[rolled.speciesId]
    setFlashColor(
      rolled.completedPlant
        ? '#FFC845'
        : rolled.autoFused
          ? '#C96BFF'
          : RARITY_COLORS[sp.rarity].glow,
    )
    window.setTimeout(() => {
      setFlashColor(null)
    }, 520)
  }, [])

  const startRoll = useCallback(
    (useFreeCharge = false) => {
      if (isSpinningRef.current) return
      pendingUseFreeRef.current = useFreeCharge

      const skip = gameStore.getState().skipAnimationEnabled
      if (skip) {
        finishRollNow()
        return
      }

      const fastLv = gameStore.getState().shopLevels.fast_roll || 0
      const speedDivisor = (1 + fastLv * 0.45) * (1 + duckweedCount * 0.07)
      const totalDurationMs = Math.max(320, 1280 / speedDivisor)

      isSpinningRef.current = true
      setIsSpinning(true)
      const startTime = performance.now()
      let lastSwap = startTime - 90

      const step = (now: number) => {
        const elapsed = now - startTime
        const progress = Math.min(1, elapsed / totalDurationMs)
        const swapInterval = 52 + Math.pow(progress, 2.2) * 165

        if (now - lastSwap >= swapInterval) {
          lastSwap = now
          setDecoyPreview(pickVisualDecoyPart())
          botanicalAudio.playSpinTick(progress)
        }

        if (progress >= 1) {
          finishRollNow()
          return
        }
        spinRafRef.current = window.requestAnimationFrame(step)
      }

      setDecoyPreview(pickVisualDecoyPart())
      spinRafRef.current = window.requestAnimationFrame(step)
    },
    [duckweedCount, finishRollNow],
  )

  useEffect(() => {
    if (!autoRollEnabled) return
    const autoLv = shopLevels.auto_roll || 0
    const intervalMs = Math.max(520, Math.round(2200 * Math.pow(0.72, autoLv)))

    const id = window.setInterval(() => {
      if (!isSpinningRef.current) {
        const hasFree = gameStore.getState().freeRollCharges > 0
        startRoll(hasFree)
      }
    }, intervalMs)

    return () => window.clearInterval(id)
  }, [autoRollEnabled, shopLevels.auto_roll, startRoll])

  useEffect(() => {
    return () => {
      if (spinRafRef.current) window.cancelAnimationFrame(spinRafRef.current)
    }
  }, [])

  const displayPart =
    isSpinning && decoyPreview
      ? {
          species: SPECIES_MAP[decoyPreview.speciesId],
          slot: SLOT_DEFINITIONS[decoyPreview.slotId],
          isLiveResult: false,
          roll: null as RolledPartResult | null,
        }
      : lastRollResult
        ? {
            species: SPECIES_MAP[lastRollResult.speciesId],
            slot: SLOT_DEFINITIONS[lastRollResult.slotId],
            isLiveResult: true,
            roll: lastRollResult,
          }
        : null

  const activePotSpeciesName = activePot?.assignedSpeciesId
    ? SPECIES_MAP[activePot.assignedSpeciesId].name
    : null

  return (
    <div className="relative overflow-hidden rounded-2xl border border-[#2D4B3E] bg-[#152820] p-3.5 shadow-lg">
      {flashColor ? (
        <div
          className="pointer-events-none absolute inset-0 z-10 transition-opacity duration-500"
          style={{
            background: `radial-gradient(circle at 50% 50%, ${flashColor}55 0%, transparent 72%)`,
          }}
        />
      ) : null}

      {/* Capsule Reel / Latest Pull Display with Auto-Equip & Auto-Fuse Badges */}
      <div className="mb-3 flex min-h-[84px] items-center justify-between gap-3 rounded-xl border border-[#254035] bg-[#0D1A15] px-3.5 py-2.5">
        {displayPart ? (
          <>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className="inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-extrabold tabular-nums"
                  style={{
                    backgroundColor:
                      RARITY_COLORS[displayPart.species.rarity].badgeBg,
                    borderColor:
                      RARITY_COLORS[displayPart.species.rarity].badgeBorder,
                    color: RARITY_COLORS[displayPart.species.rarity].text,
                  }}
                >
                  {displayPart.species.rarity} (1 in{' '}
                  {displayPart.species.oddsOneIn.toLocaleString()})
                </span>
                <span className="rounded-md bg-[#1B3329] px-2 py-0.5 text-xs font-semibold text-[#9EC2B0]">
                  {displayPart.species.group}
                </span>

                {/* Live Outcome Badges: AUTO-EQUIPPED, PLANT COMPLETE, AUTO-FUSED, or Stored */}
                {displayPart.isLiveResult && displayPart.roll ? (
                  <>
                    {displayPart.roll.completedPlant ? (
                      <span className="rounded-md bg-[#FFC845] px-2 py-0.5 text-[11px] font-black text-[#120E02] shadow-[0_0_12px_rgba(255,200,69,0.45)]">
                        PLANT COMPLETE! Photosynthesis Live!
                      </span>
                    ) : null}

                    {displayPart.roll.autoEquipped ? (
                      <span className="rounded-md bg-[#3CF281] px-2 py-0.5 text-[11px] font-black text-[#071810]">
                        AUTO-EQUIPPED!
                        {displayPart.roll.autoEquippedPotIndex !== null
                          ? ` (Pot ${displayPart.roll.autoEquippedPotIndex + 1})`
                          : ''}
                      </span>
                    ) : null}

                    {displayPart.roll.autoFused ? (
                      <span className="rounded-md bg-[#C96BFF] px-2 py-0.5 text-[11px] font-black text-[#160722] shadow-[0_0_12px_rgba(201,107,255,0.35)]">
                        AUTO-FUSED! Tier {displayPart.roll.previousTier} → Tier{' '}
                        {displayPart.roll.newTier}
                      </span>
                    ) : null}

                    {!displayPart.roll.autoEquipped &&
                    !displayPart.roll.autoFused ? (
                      <span className="rounded-md border border-[#FB923C]/50 bg-[#FB923C]/15 px-2 py-0.5 text-[11px] font-bold text-[#FDBA74]">
                        Stored in Vault (Pot {activePotIndex + 1}:{' '}
                        {activePotSpeciesName ?? 'Other Species'})
                      </span>
                    ) : null}
                  </>
                ) : null}
              </div>

              <div className="mt-1 flex flex-wrap items-baseline gap-2">
                <span
                  className="font-['Young_Serif',serif] text-lg tracking-tight"
                  style={{ color: displayPart.species.primaryColor }}
                >
                  {displayPart.species.name}
                </span>
                <span className="text-sm font-bold text-[#ECF5EC]">
                  {displayPart.slot.label}
                </span>
                <span className="hidden truncate text-xs text-[#9EC2B0] sm:inline">
                  ({displayPart.species.partFlavourNames[displayPart.slot.id]})
                </span>

                {/* Stat Increase Preview on Auto-Fuse */}
                {displayPart.isLiveResult &&
                displayPart.roll &&
                displayPart.roll.autoFused ? (
                  <span className="rounded bg-[#1C352B] px-2 py-0.5 text-xs font-extrabold tabular-nums text-[#86EFAC]">
                    {displayPart.roll.statBefore} → {displayPart.roll.statAfter}
                  </span>
                ) : null}
              </div>
            </div>

            {isSpinning ? (
              <button
                type="button"
                onClick={finishRollNow}
                className="shrink-0 cursor-pointer rounded-lg border border-[#3CF281]/50 bg-[#1B352B] px-3 py-1.5 text-xs font-bold text-[#3CF281] hover:bg-[#234538]"
              >
                Skip spin
              </button>
            ) : null}
          </>
        ) : (
          <div className="flex w-full items-center justify-between text-sm text-[#9EC2B0]">
            <span>
              Press <strong className="text-[#ECF5EC]">Roll seed</strong> — matching parts <strong className="text-[#3CF281]">auto-equip</strong> and duplicates <strong className="text-[#C96BFF]">auto-fuse</strong>!
            </span>
            <span className="text-xs tabular-nums text-[#6EE7B7]">
              Species-locked 7/7
            </span>
          </div>
        )}
      </div>

      {/* Big Tactile Roll Controls */}
      <div className="flex flex-wrap items-stretch gap-2.5">
        <button
          type="button"
          disabled={isSpinning}
          onClick={() => startRoll(freeRollCharges > 0)}
          className="group relative flex min-w-[180px] flex-1 cursor-pointer items-center justify-center gap-3 rounded-xl border-b-4 border-[#199A4C] bg-[#3CF281] px-6 py-3 text-[#071810] shadow-[0_0_24px_rgba(60,242,129,0.28)] transition hover:brightness-105 active:translate-y-0.5 active:border-b-2 disabled:cursor-wait disabled:opacity-75"
        >
          <span className="font-['Young_Serif',serif] text-xl tracking-tight">
            {isSpinning
              ? 'Spinning...'
              : freeRollCharges > 0
                ? `Free Pollination Roll (${freeRollCharges})`
                : 'Roll seed'}
          </span>
          <span className="rounded-full bg-[#071810]/15 px-2.5 py-0.5 text-xs font-extrabold tabular-nums">
            #{totalRolls + 1}
          </span>
        </button>

        <button
          type="button"
          onClick={() => gameStore.setAutoRoll(!autoRollEnabled)}
          aria-pressed={autoRollEnabled}
          className={`cursor-pointer rounded-xl border px-3.5 py-2 text-xs font-extrabold transition ${
            autoRollEnabled
              ? 'border-[#FFC845] bg-[#FFC845]/20 text-[#FFC845]'
              : 'border-[#2D4B3E] bg-[#102019] text-[#9EC2B0] hover:border-[#497562] hover:text-[#ECF5EC]'
          }`}
        >
          Auto-roll: {autoRollEnabled ? 'On' : 'Off'}
        </button>

        <button
          type="button"
          onClick={() => gameStore.setSkipAnimation(!skipAnimationEnabled)}
          aria-pressed={skipAnimationEnabled}
          className={`cursor-pointer rounded-xl border px-3.5 py-2 text-xs font-extrabold transition ${
            skipAnimationEnabled
              ? 'border-[#C96BFF] bg-[#C96BFF]/20 text-[#E9D5FF]'
              : 'border-[#2D4B3E] bg-[#102019] text-[#9EC2B0] hover:border-[#497562] hover:text-[#ECF5EC]'
          }`}
        >
          Skip spin: {skipAnimationEnabled ? 'On' : 'Off'}
        </button>
      </div>

      {/* Bottom Luck & Active Buff Bar */}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#9EC2B0]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-md bg-[#0E1C16] px-2 py-0.5 font-bold tabular-nums text-[#6EE7B7]">
            Luck: {luckSummary.baseLuckMultiplier.toFixed(2)}x
          </span>
          {luckSummary.angiospermBonus > 0 ? (
            <span className="rounded-md bg-[#0E1C16] px-2 py-0.5 font-semibold text-[#F472B6]">
              +{Math.round(luckSummary.angiospermBonus * 100)}% Angiosperm
            </span>
          ) : null}
          {luckSummary.gymnospermBonus > 0 ? (
            <span className="rounded-md bg-[#0E1C16] px-2 py-0.5 font-semibold text-[#38BDF8]">
              +{Math.round(luckSummary.gymnospermBonus * 100)}% Gymnosperm
            </span>
          ) : null}
          {nutrientSurgeRollsLeft > 0 ? (
            <span className="rounded-md border border-[#C084FC]/50 bg-[#C084FC]/15 px-2 py-0.5 font-bold text-[#E9D5FF]">
              Nutrient Surge +100% Luck ({nutrientSurgeRollsLeft} rolls)
            </span>
          ) : null}
        </div>
        {duckweedCount > 0 ? (
          <span className="font-semibold text-[#2DD4BF]">
            Duckweed reel haste: +{duckweedCount * 7}%
          </span>
        ) : null}
      </div>
    </div>
  )
})
