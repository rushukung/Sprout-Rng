import { memo, useMemo, useState } from 'react'
import {
  GLOSSARY_ENTRIES,
  makePartKey,
  PART_SLOTS_ORDER,
  RARITY_COLORS,
  SLOT_DEFINITIONS,
  SPECIES_LIST,
} from '../data/botanyData'
import { computeLuckSummary } from '../engine/rng'
import { gameStore, useGameSelector } from '../store/gameStore'

interface BotanyIndexModalProps {
  open: boolean
  onClose: () => void
}

export const BotanyIndexModal = memo(function BotanyIndexModal({
  open,
  onClose,
}: BotanyIndexModalProps) {
  const [tab, setTab] = useState<'species' | 'glossary'>('species')
  const discoveredParts = useGameSelector((s) => s.discoveredParts)
  const discoveredSpecies = useGameSelector((s) => s.discoveredSpecies)
  const discoveredTropisms = useGameSelector((s) => s.discoveredTropisms)
  const shopLevels = useGameSelector((s) => s.shopLevels)
  const activeTropism = useGameSelector((s) => s.activeTropism)
  const nutrientSurge = useGameSelector((s) => s.nutrientSurgeRollsLeft)
  const totalGpEarned = useGameSelector((s) => s.totalGpEarned)

  const luckSummary = useMemo(
    () => computeLuckSummary(gameStore.getState()),
    [shopLevels, activeTropism, nutrientSurge],
  )

  if (!open) return null

  const isGlossaryUnlocked = (id: string): boolean => {
    switch (id) {
      case 'photosynthesis':
        return (
          totalGpEarned > 0 ||
          SPECIES_LIST.some(
            (sp) => discoveredParts[makePartKey(sp.id, 'chloroplast')],
          )
        )
      case 'cuticle':
        return SPECIES_LIST.some(
          (sp) => discoveredParts[makePartKey(sp.id, 'cuticle')],
        )
      case 'cell_wall':
        return SPECIES_LIST.some(
          (sp) => discoveredParts[makePartKey(sp.id, 'cellWall')],
        )
      case 'monocot':
        return Boolean(
          discoveredSpecies.duckweed ||
            discoveredSpecies.bamboo ||
            discoveredSpecies.moth_orchid,
        )
      case 'dicot':
        return Boolean(
          discoveredSpecies.sunflower ||
            discoveredSpecies.sweet_pea ||
            discoveredSpecies.venus_flytrap,
        )
      case 'non_vascular':
        return Boolean(
          discoveredSpecies.cushion_moss || discoveredSpecies.boston_fern,
        )
      case 'gymnosperm':
        return Boolean(
          discoveredSpecies.bonsai_pine || discoveredSpecies.giant_sequoia,
        )
      case 'angiosperm':
        return Boolean(
          discoveredSpecies.moth_orchid ||
            discoveredSpecies.venus_flytrap ||
            discoveredSpecies.sunflower ||
            discoveredSpecies.sweet_pea,
        )
      case 'phototropism':
      case 'hydrotropism':
      case 'thigmotropism':
      case 'gravitropism':
      case 'thermotropism':
      case 'chemotropism':
        return Boolean(discoveredTropisms[id])
      default:
        return true
    }
  }

  const speciesUnlockedCount = Object.values(discoveredSpecies).filter(Boolean).length

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#06100C]/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-[#345949] bg-[#10201A] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#244034] bg-[#142820] px-6 py-4">
          <div>
            <h2 className="font-['Young_Serif',serif] text-2xl text-[#ECF5EC]">
              Botany Field Guide
            </h2>
            <p className="text-xs text-[#9EC2B0]">
              Discovered {speciesUnlockedCount}/10 species • Real plant anatomy, taxonomy & tropisms
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('species')}
              className={`cursor-pointer rounded-xl px-3.5 py-1.5 text-xs font-extrabold transition ${
                tab === 'species'
                  ? 'bg-[#3CF281] text-[#071810]'
                  : 'bg-[#0D1A15] text-[#9EC2B0] hover:text-[#ECF5EC]'
              }`}
            >
              10 Plant Species
            </button>
            <button
              type="button"
              onClick={() => setTab('glossary')}
              className={`cursor-pointer rounded-xl px-3.5 py-1.5 text-xs font-extrabold transition ${
                tab === 'glossary'
                  ? 'bg-[#3CF281] text-[#071810]'
                  : 'bg-[#0D1A15] text-[#9EC2B0] hover:text-[#ECF5EC]'
              }`}
            >
              Biology & Tropisms
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Field Guide"
              className="ml-2 cursor-pointer rounded-xl border border-[#2F5243] bg-[#0D1A15] px-3 py-1.5 text-xs font-bold text-[#ECF5EC] hover:border-[#3CF281]"
            >
              Close
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto p-6">
          {tab === 'species' ? (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {SPECIES_LIST.map((sp) => {
                const isDiscovered = Boolean(discoveredSpecies[sp.id])
                const rStyle = RARITY_COLORS[sp.rarity]
                const effectiveOneIn =
                  luckSummary.effectiveOddsBySpecies[sp.id] ?? sp.oddsOneIn
                const partsFound = PART_SLOTS_ORDER.filter(
                  (s) => discoveredParts[makePartKey(sp.id, s)],
                )

                return (
                  <div
                    key={sp.id}
                    className="rounded-2xl border bg-[#142720] p-4"
                    style={{
                      borderColor: isDiscovered
                        ? rStyle.badgeBorder
                        : 'rgba(45, 75, 62, 0.6)',
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className="rounded-md px-2 py-0.5 text-xs font-extrabold tabular-nums"
                        style={{
                          backgroundColor: rStyle.badgeBg,
                          color: rStyle.text,
                        }}
                      >
                        {sp.rarity} • Base 1/{sp.oddsOneIn.toLocaleString()} (Now 1/
                        {effectiveOneIn.toLocaleString()})
                      </span>
                      <span className="rounded-md bg-[#0E1B16] px-2 py-0.5 text-xs font-bold text-[#9EC2B0]">
                        {sp.group}
                      </span>
                    </div>

                    <div className="mt-2 flex items-baseline justify-between gap-2">
                      <h3
                        className="font-['Young_Serif',serif] text-lg"
                        style={{
                          color: isDiscovered ? sp.primaryColor : '#8BAFA0',
                        }}
                      >
                        {sp.name}
                      </h3>
                      <span className="text-xs italic text-[#7EA392]">
                        {sp.scientificName}
                      </span>
                    </div>

                    <p className="mt-1 text-xs font-bold text-[#FFC845]">
                      {sp.passiveName}: {sp.passiveSummary}
                    </p>

                    <p className="mt-1.5 text-xs leading-relaxed text-[#CFE4D8]">
                      {isDiscovered
                        ? sp.biologyFact
                        : `Roll a ${sp.name} part to record field observations (${sp.group}).`}
                    </p>

                    {/* 7-Part Collection Pills */}
                    <div className="mt-3 flex flex-wrap gap-1">
                      {PART_SLOTS_ORDER.map((slotId) => {
                        const hasIt = Boolean(
                          discoveredParts[makePartKey(sp.id, slotId)],
                        )
                        return (
                          <span
                            key={slotId}
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              hasIt
                                ? 'bg-[#3CF281]/20 text-[#86EFAC]'
                                : 'bg-[#0B1612] text-[#4E6D5F]'
                            }`}
                          >
                            {SLOT_DEFINITIONS[slotId].shortLabel}
                          </span>
                        )
                      })}
                      <span className="ml-auto text-[11px] font-extrabold tabular-nums text-[#9EC2B0]">
                        {partsFound.length}/7
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {GLOSSARY_ENTRIES.map((entry) => {
                const unlocked = isGlossaryUnlocked(entry.id)
                return (
                  <div
                    key={entry.id}
                    className={`rounded-2xl border p-4 ${
                      unlocked
                        ? 'border-[#315847] bg-[#142720]'
                        : 'border-[#20382E] bg-[#0E1C17]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-['Young_Serif',serif] text-base text-[#ECF5EC]">
                        {entry.term}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                          unlocked
                            ? 'bg-[#3CF281]/20 text-[#86EFAC]'
                            : 'bg-[#1A2F27] text-[#789B8B]'
                        }`}
                      >
                        {unlocked ? `${entry.category} • Observed` : entry.category}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#CFE4D8]">
                      {entry.oneSentenceExplanation}
                    </p>
                    {!unlocked ? (
                      <p className="mt-1.5 text-[11px] font-semibold text-[#FFC845]/85">
                        Field milestone: {entry.unlockHint}
                      </p>
                    ) : null}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
})
