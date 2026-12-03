import { memo, useMemo, useState } from 'react'
import {
  PART_SLOTS_ORDER,
  RARITY_COLORS,
  SLOT_DEFINITIONS,
  SPECIES_MAP,
} from '../data/botanyData'
import {
  formatCompactNumber,
  formatTierStars,
  getPartGpUpgradeCost,
  getSlotStatPreview,
  MAX_PART_GP_LEVEL,
} from '../engine/photosynthesis'
import { gameStore, useGameSelector } from '../store/gameStore'
import type { OwnedPartState, PartSlotId } from '../types/game'

export const SeedBagPanel = memo(function SeedBagPanel() {
  const ownedParts = useGameSelector((s) => s.ownedParts)
  const activePotIndex = useGameSelector((s) => s.activePotIndex)
  const pots = useGameSelector((s) => s.pots)
  const [slotFilter, setSlotFilter] = useState<PartSlotId | 'all'>('all')

  const activePot = pots[activePotIndex] ?? pots[0]
  const activePotSpecies = activePot.assignedSpeciesId
    ? SPECIES_MAP[activePot.assignedSpeciesId]
    : null

  const entries = useMemo(() => {
    const items: OwnedPartState[] = []
    for (const part of Object.values(ownedParts)) {
      if (!SPECIES_MAP[part.speciesId] || !SLOT_DEFINITIONS[part.slotId]) {
        continue
      }
      if (slotFilter !== 'all' && part.slotId !== slotFilter) continue
      items.push(part)
    }

    return items.sort((a, b) => {
      const aMatches = a.speciesId === activePot.assignedSpeciesId ? 1 : 0
      const bMatches = b.speciesId === activePot.assignedSpeciesId ? 1 : 0
      if (aMatches !== bMatches) return bMatches - aMatches
      return (
        SPECIES_MAP[b.speciesId].oddsOneIn - SPECIES_MAP[a.speciesId].oddsOneIn
      )
    })
  }, [ownedParts, slotFilter, activePot.assignedSpeciesId])

  return (
    <div className="flex flex-col gap-3">
      {/* Species Lock Explainer Strip */}
      <div className="rounded-xl border border-[#284539] bg-[#0E1D17] px-3 py-2 text-xs text-[#9EC2B0]">
        {activePotSpecies ? (
          <span>
            Active <strong className="text-[#ECF5EC]">Pot {activePotIndex + 1}</strong> grows{' '}
            <strong style={{ color: activePotSpecies.primaryColor }}>
              {activePotSpecies.name}
            </strong>
            . Parts from other species are locked until planted in their own matching pot.
          </span>
        ) : (
          <span>
            Active <strong className="text-[#ECF5EC]">Pot {activePotIndex + 1}</strong> is unassigned. Attach any species below to dedicate this pot.
          </span>
        )}
      </div>

      {/* Slot Filter Pills */}
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setSlotFilter('all')}
          className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-bold transition ${
            slotFilter === 'all'
              ? 'bg-[#3CF281] text-[#081A11]'
              : 'bg-[#11221B] text-[#9EC2B0] hover:text-[#ECF5EC]'
          }`}
        >
          All parts ({Object.keys(ownedParts).length})
        </button>
        {PART_SLOTS_ORDER.map((sId) => (
          <button
            key={sId}
            type="button"
            onClick={() => setSlotFilter(sId)}
            className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-bold transition ${
              slotFilter === sId
                ? 'bg-[#3CF281] text-[#081A11]'
                : 'bg-[#11221B] text-[#9EC2B0] hover:text-[#ECF5EC]'
            }`}
          >
            {SLOT_DEFINITIONS[sId].shortLabel}
          </button>
        ))}
      </div>

      {entries.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#2C4A3D] bg-[#0F1E18] p-6 text-center">
          <p className="text-sm font-bold text-[#ECF5EC]">
            No botanical parts collected in this filter yet
          </p>
          <p className="mt-1 text-xs text-[#9EC2B0]">
            Press Roll seed on the conservatory bench—matching parts auto-attach and duplicates auto-fuse!
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {entries.map((part) => (
            <VaultPartCard
              key={`${part.speciesId}:${part.slotId}`}
              part={part}
              activePotIndex={activePotIndex}
              activePotSpeciesId={activePot.assignedSpeciesId}
              isEquippedInActivePot={
                activePot.slots[part.slotId]?.speciesId === part.speciesId
              }
              otherPotGrowingIndex={pots.findIndex(
                (p, idx) =>
                  idx !== activePotIndex &&
                  p.unlocked &&
                  p.assignedSpeciesId === part.speciesId,
              )}
            />
          ))}
        </div>
      )}
    </div>
  )
})

interface VaultPartCardProps {
  part: OwnedPartState
  activePotIndex: number
  activePotSpeciesId: OwnedPartState['speciesId'] | null
  isEquippedInActivePot: boolean
  otherPotGrowingIndex: number
}

const VaultPartCard = memo(function VaultPartCard({
  part,
  activePotIndex,
  activePotSpeciesId,
  isEquippedInActivePot,
  otherPotGrowingIndex,
}: VaultPartCardProps) {
  const sp = SPECIES_MAP[part.speciesId]
  const slotDef = SLOT_DEFINITIONS[part.slotId]
  const rStyle = RARITY_COLORS[sp.rarity]
  const upgradeCost = getPartGpUpgradeCost(part)
  const canAfford = useGameSelector((s) => s.gp >= upgradeCost)

  const isSpeciesMismatch =
    activePotSpeciesId !== null && activePotSpeciesId !== part.speciesId
  const activeSpName = activePotSpeciesId
    ? SPECIES_MAP[activePotSpeciesId].name
    : ''

  return (
    <div
      className="flex flex-col justify-between rounded-xl border bg-[#13251E] p-3"
      style={{
        borderColor: isSpeciesMismatch
          ? 'rgba(251, 146, 60, 0.38)'
          : rStyle.badgeBorder,
      }}
    >
      <div>
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <span
            className="rounded px-1.5 py-0.5 text-[11px] font-extrabold"
            style={{
              backgroundColor: rStyle.badgeBg,
              color: rStyle.text,
            }}
          >
            {sp.rarity} • 1/{sp.oddsOneIn.toLocaleString()}
          </span>
          <span className="rounded bg-[#C96BFF]/20 px-1.5 py-0.5 text-[11px] font-extrabold tabular-nums text-[#E9D5FF]">
            {formatTierStars(part.tier)} Tier {part.tier}
          </span>
        </div>

        <div className="mt-1.5 font-['Young_Serif',serif] text-sm text-[#ECF5EC]">
          <span style={{ color: sp.primaryColor }}>{sp.name}</span>{' '}
          {slotDef.label}{' '}
          <span className="font-sans text-xs font-bold text-[#86EFAC]">
            Lv.{part.gpLevel}
          </span>
        </div>

        <p className="mt-0.5 text-xs font-bold text-[#3CF281]">
          {getSlotStatPreview(part)}
        </p>

        {/* Species Match / Mismatch Status Indicator */}
        {isSpeciesMismatch ? (
          <div className="mt-1.5 rounded-lg border border-[#FB923C]/40 bg-[#FB923C]/12 px-2 py-1 text-[11px] font-bold text-[#FDBA74]">
            Species Mismatch: Pot {activePotIndex + 1} grows {activeSpName}
          </div>
        ) : isEquippedInActivePot ? (
          <div className="mt-1.5 rounded-lg bg-[#3CF281]/15 px-2 py-1 text-[11px] font-bold text-[#86EFAC]">
            Equipped in Pot {activePotIndex + 1}
          </div>
        ) : null}
      </div>

      <div className="mt-2.5 flex items-center gap-1.5">
        {isEquippedInActivePot ? (
          part.gpLevel < MAX_PART_GP_LEVEL ? (
            <button
              type="button"
              disabled={!canAfford}
              onClick={() =>
                gameStore.upgradePartWithGp(part.speciesId, part.slotId)
              }
              className={`w-full cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-extrabold tabular-nums transition ${
                canAfford
                  ? 'bg-[#3CF281] text-[#071810] hover:brightness-105'
                  : 'cursor-not-allowed bg-[#0D1A15] text-[#678878]'
              }`}
            >
              +Lv ({formatCompactNumber(upgradeCost)} GP)
            </button>
          ) : (
            <span className="w-full rounded-lg bg-[#0D1A15] py-1.5 text-center text-xs font-bold text-[#86EFAC]">
              Max Level
            </span>
          )
        ) : isSpeciesMismatch ? (
          <>
            <button
              type="button"
              disabled
              title={`Cannot mix ${sp.name} part onto a ${activeSpName} plant`}
              className="flex-1 cursor-not-allowed rounded-lg border border-[#3A2D25] bg-[#161311] px-2 py-1.5 text-[11px] font-bold text-[#9A8478]"
            >
              Cannot mix species
            </button>
            {otherPotGrowingIndex === -1 ? (
              <button
                type="button"
                onClick={() =>
                  gameStore.assignSpeciesToPot(activePotIndex, part.speciesId)
                }
                className="shrink-0 cursor-pointer rounded-lg border border-[#3B6653] bg-[#173026] px-2 py-1.5 text-[11px] font-extrabold text-[#ECF5EC] hover:border-[#3CF281]"
              >
                Plant {sp.name}
              </button>
            ) : null}
          </>
        ) : (
          <button
            type="button"
            disabled={otherPotGrowingIndex !== -1}
            onClick={() =>
              gameStore.equipPartToSlot(
                activePotIndex,
                part.slotId,
                part.speciesId,
              )
            }
            className={`w-full cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-extrabold transition ${
              otherPotGrowingIndex !== -1
                ? 'cursor-not-allowed bg-[#0D1A15] text-[#678878]'
                : 'border-b-2 border-[#1FA855] bg-[#3CF281] text-[#071810] hover:brightness-105'
            }`}
          >
            {otherPotGrowingIndex !== -1
              ? `Growing in Pot ${otherPotGrowingIndex + 1}`
              : `Attach to Pot ${activePotIndex + 1}`}
          </button>
        )}
      </div>
    </div>
  )
})
