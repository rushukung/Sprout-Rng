import { memo, useMemo, useState } from 'react'
import {
  GROWTH_STAGES,
  makePartKey,
  PART_SLOTS_ORDER,
  RARITY_COLORS,
  SLOT_DEFINITIONS,
  SPECIES_LIST,
  SPECIES_MAP,
} from '../data/botanyData'
import {
  formatCompactNumber,
  formatTierStars,
  getPartGpUpgradeCost,
  getPlantStageUpgradeCost,
  getSlotStatPreview,
  MAX_PART_GP_LEVEL,
} from '../engine/photosynthesis'
import { gameStore, useGameSelector } from '../store/gameStore'
import type {
  EquippedPart,
  OwnedPartState,
  PartSlotId,
  SpeciesId,
} from '../types/game'

export const BlueprintPanel = memo(function BlueprintPanel() {
  const activePotIndex = useGameSelector((s) => s.activePotIndex)
  const pots = useGameSelector((s) => s.pots)
  const ownedParts = useGameSelector((s) => s.ownedParts)
  const discoveredSpecies = useGameSelector((s) => s.discoveredSpecies)

  const [speciesPickerOpen, setSpeciesPickerOpen] = useState(false)

  const activePot = pots[activePotIndex] ?? pots[0]
  const assignedSpecies = activePot.assignedSpeciesId
    ? SPECIES_MAP[activePot.assignedSpeciesId]
    : null

  const currentStage =
    GROWTH_STAGES[activePot.growthStageIndex] ?? GROWTH_STAGES[0]
  const nextStage = GROWTH_STAGES[activePot.growthStageIndex + 1] ?? null
  const nextStageCost = nextStage
    ? getPlantStageUpgradeCost(activePotIndex, nextStage.index)
    : Infinity

  const canAffordStage = useGameSelector((s) => s.gp >= nextStageCost)

  const filledCount = PART_SLOTS_ORDER.filter(
    (s) =>
      activePot.slots[s] !== null &&
      activePot.slots[s]?.speciesId === activePot.assignedSpeciesId,
  ).length

  // Species choices with owned part counts for switching pot species
  const speciesOptions = useMemo(() => {
    return SPECIES_LIST.filter(
      (sp) =>
        discoveredSpecies[sp.id] ||
        PART_SLOTS_ORDER.some((s) => Boolean(ownedParts[makePartKey(sp.id, s)])),
    ).map((sp) => {
      const ownedCount = PART_SLOTS_ORDER.filter((s) =>
        Boolean(ownedParts[makePartKey(sp.id, s)]),
      ).length
      const otherPotIdx = pots.findIndex(
        (p, idx) =>
          idx !== activePotIndex &&
          p.unlocked &&
          p.assignedSpeciesId === sp.id,
      )
      return {
        species: sp,
        ownedCount,
        otherPotIdx,
      }
    })
  }, [discoveredSpecies, ownedParts, pots, activePotIndex])

  return (
    <div className="flex flex-col gap-3">
      {/* 1. Strict Species-Locked Planter Pot Assignment Card */}
      <div className="rounded-2xl border border-[#2F5243] bg-[#13251E] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-[#9EC2B0]">
                Pot {activePotIndex + 1} Assigned Species:
              </span>
              {assignedSpecies ? (
                <>
                  <span
                    className="font-['Young_Serif',serif] text-base"
                    style={{ color: assignedSpecies.primaryColor }}
                  >
                    {assignedSpecies.name}
                  </span>
                  <span
                    className="rounded px-1.5 py-0.5 text-[11px] font-extrabold"
                    style={{
                      backgroundColor:
                        RARITY_COLORS[assignedSpecies.rarity].badgeBg,
                      color: RARITY_COLORS[assignedSpecies.rarity].text,
                    }}
                  >
                    {assignedSpecies.rarity} • {assignedSpecies.group}
                  </span>
                </>
              ) : (
                <span className="font-['Young_Serif',serif] text-base text-[#86EFAC]">
                  Unassigned (Auto-claims next rolled species)
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-[#9EC2B0]">
              {assignedSpecies
                ? `Species-locked: only ${assignedSpecies.name} parts attach to this plant (${filledCount}/7 slots).`
                : 'Roll a seed to automatically assign and attach a species, or select one you own.'}
            </p>
          </div>

          {speciesOptions.length > 0 ? (
            <button
              type="button"
              onClick={() => setSpeciesPickerOpen((v) => !v)}
              className="cursor-pointer rounded-xl border border-[#3B6653] bg-[#1A3329] px-3 py-1.5 text-xs font-extrabold text-[#ECF5EC] hover:border-[#3CF281]"
            >
              {speciesPickerOpen ? 'Hide species list' : 'Change species'}
            </button>
          ) : null}
        </div>

        {/* Species Picker Drawer */}
        {speciesPickerOpen ? (
          <div className="mt-3 flex flex-col gap-1.5 border-t border-[#244034] pt-2.5">
            <div className="flex flex-wrap gap-1.5">
              {speciesOptions.map(({ species, ownedCount, otherPotIdx }) => {
                const isCurrent = activePot.assignedSpeciesId === species.id
                const isLockedOtherPot = otherPotIdx !== -1
                return (
                  <button
                    key={species.id}
                    type="button"
                    disabled={isLockedOtherPot}
                    onClick={() => {
                      gameStore.assignSpeciesToPot(activePotIndex, species.id)
                      setSpeciesPickerOpen(false)
                    }}
                    className={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-extrabold transition ${
                      isCurrent
                        ? 'border-[#3CF281] bg-[#3CF281]/20 text-[#ECF5EC]'
                        : isLockedOtherPot
                          ? 'cursor-not-allowed border-[#253D33] bg-[#0B1612] text-[#5B7A6C]'
                          : 'border-[#2D4D3F] bg-[#0E1C16] text-[#ECF5EC] hover:border-[#3CF281]'
                    }`}
                  >
                    <span style={{ color: species.primaryColor }}>
                      {species.name}
                    </span>{' '}
                    <span className="tabular-nums text-[#9EC2B0]">
                      ({ownedCount}/7)
                    </span>
                    {isLockedOtherPot ? ` • In Pot ${otherPotIdx + 1}` : ''}
                  </button>
                )
              })}

              {activePot.assignedSpeciesId !== null ? (
                <button
                  type="button"
                  onClick={() => {
                    gameStore.assignSpeciesToPot(activePotIndex, null)
                    setSpeciesPickerOpen(false)
                  }}
                  className="cursor-pointer rounded-xl border border-dashed border-[#476E5D] bg-[#0D1A15] px-3 py-1.5 text-xs font-bold text-[#9EC2B0] hover:text-[#ECF5EC]"
                >
                  Clear pot (Leave unassigned)
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>

      {/* 2. Whole-Plant Growth Stage Evolution Banner */}
      <div className="rounded-2xl border border-[#2D4B3E] bg-[#13241D] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-['Young_Serif',serif] text-base text-[#ECF5EC]">
                Growth Stage: {currentStage.name}
              </span>
              <span className="rounded-md bg-[#FFC845]/20 px-2 py-0.5 text-xs font-extrabold tabular-nums text-[#FFC845]">
                {currentStage.gpMultiplier.toFixed(2)}x GP
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[#9EC2B0]">
              {currentStage.description}
            </p>
          </div>

          {nextStage ? (
            <button
              type="button"
              disabled={!canAffordStage}
              onClick={() => gameStore.evolvePlantGrowthStage(activePotIndex)}
              className={`cursor-pointer rounded-xl px-3.5 py-2 text-xs font-extrabold tabular-nums transition ${
                canAffordStage
                  ? 'border-b-2 border-[#B47D09] bg-[#FFC845] text-[#141004] shadow-[0_0_16px_rgba(255,200,69,0.28)] hover:brightness-105 active:translate-y-0.5'
                  : 'cursor-not-allowed border border-[#2A4438] bg-[#0E1B16] text-[#68897A]'
              }`}
            >
              Grow to {nextStage.name} ({formatCompactNumber(nextStageCost)} GP)
            </button>
          ) : (
            <span className="rounded-xl border border-[#FFC845]/40 bg-[#FFC845]/15 px-3 py-1.5 text-xs font-extrabold text-[#FFC845]">
              Ancient Peak Reached
            </span>
          )}
        </div>

        <div className="mt-2.5 grid grid-cols-5 gap-1.5">
          {GROWTH_STAGES.map((stage) => {
            const reached = activePot.growthStageIndex >= stage.index
            const isCurrent = activePot.growthStageIndex === stage.index
            return (
              <div
                key={stage.id}
                className={`rounded-lg px-2 py-1 text-center text-[11px] font-bold transition ${
                  isCurrent
                    ? 'border border-[#FFC845] bg-[#FFC845]/20 text-[#FEF08A]'
                    : reached
                      ? 'bg-[#1F3B30] text-[#86EFAC]'
                      : 'bg-[#0C1713] text-[#5B7A6C]'
                }`}
              >
                {stage.name}
              </div>
            )
          })}
        </div>
      </div>

      {/* 3. Blueprint Header */}
      <div className="flex items-center justify-between px-0.5 text-xs">
        <span className="font-bold text-[#9EC2B0]">
          Species-Locked Blueprint ({filledCount}/7 attached)
        </span>
        <span className="text-[#86EFAC]">
          Duplicates auto-fuse • Matching rolls auto-equip
        </span>
      </div>

      {/* 4. All 7 Anatomical Blueprint Slots */}
      <div className="flex flex-col gap-2">
        {PART_SLOTS_ORDER.map((slotId) => (
          <BlueprintSlotCard
            key={slotId}
            potIndex={activePotIndex}
            assignedSpeciesId={activePot.assignedSpeciesId}
            slotId={slotId}
            equipped={activePot.slots[slotId]}
            ownedParts={ownedParts}
          />
        ))}
      </div>
    </div>
  )
})

interface BlueprintSlotCardProps {
  potIndex: number
  assignedSpeciesId: SpeciesId | null
  slotId: PartSlotId
  equipped: EquippedPart | null
  ownedParts: Record<string, OwnedPartState>
}

const BlueprintSlotCard = memo(function BlueprintSlotCard({
  potIndex,
  assignedSpeciesId,
  slotId,
  equipped,
  ownedParts,
}: BlueprintSlotCardProps) {
  const slotDef = SLOT_DEFINITIONS[slotId]
  const validEquipped =
    equipped && (!assignedSpeciesId || equipped.speciesId === assignedSpeciesId)
      ? equipped
      : null

  const upgradeCost = validEquipped
    ? getPartGpUpgradeCost(validEquipped)
    : Infinity
  const canAffordGpUpgrade = useGameSelector((s) => s.gp >= upgradeCost)

  if (!validEquipped) {
    const targetSp = assignedSpeciesId ? SPECIES_MAP[assignedSpeciesId] : null
    const matchingOwned = assignedSpeciesId
      ? ownedParts[makePartKey(assignedSpeciesId, slotId)]
      : null

    // Count how many mismatched species parts exist for this slot to show clear lock feedback
    const mismatchedCount = assignedSpeciesId
      ? SPECIES_LIST.filter(
          (sp) =>
            sp.id !== assignedSpeciesId &&
            Boolean(ownedParts[makePartKey(sp.id, slotId)]),
        ).length
      : 0

    return (
      <div className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-[#2C4A3D] bg-[#0F1E18]/80 px-3.5 py-2.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-extrabold text-[#ECF5EC]">
              {slotDef.label}
            </span>
            {targetSp ? (
              <span
                className="rounded bg-[#172D24] px-1.5 py-0.5 text-[11px] font-bold"
                style={{ color: targetSp.primaryColor }}
              >
                Requires {targetSp.name}
              </span>
            ) : (
              <span className="text-xs text-[#6E9382]">Unassigned slot</span>
            )}
            {mismatchedCount > 0 && targetSp ? (
              <span className="rounded border border-[#FB923C]/40 bg-[#FB923C]/10 px-1.5 py-0.5 text-[10px] font-bold text-[#FDBA74]">
                {mismatchedCount} other species incompatible
              </span>
            ) : null}
          </div>
          <p className="truncate text-xs text-[#9EC2B0]">
            {slotDef.biologyRole} • {slotDef.statEffectLabel}
          </p>
        </div>

        {matchingOwned && assignedSpeciesId ? (
          <button
            type="button"
            onClick={() =>
              gameStore.equipPartToSlot(potIndex, slotId, assignedSpeciesId)
            }
            className="shrink-0 cursor-pointer rounded-xl border-b-2 border-[#1FA855] bg-[#3CF281] px-3 py-1.5 text-xs font-extrabold text-[#081910] hover:brightness-105"
          >
            Attach {targetSp?.name}
          </button>
        ) : (
          <span className="shrink-0 rounded-lg bg-[#14261F] px-2.5 py-1 text-[11px] font-semibold text-[#648777]">
            Auto-equips on roll
          </span>
        )}
      </div>
    )
  }

  const sp = SPECIES_MAP[validEquipped.speciesId]
  const rarityStyle = RARITY_COLORS[sp.rarity]
  const stars = formatTierStars(validEquipped.tier)

  return (
    <div
      className="rounded-xl border bg-[#13251E] px-3.5 py-2.5 transition"
      style={{ borderColor: rarityStyle.badgeBorder }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-extrabold text-[#9EC2B0]">
              {slotDef.label}
            </span>
            <span
              className="rounded px-1.5 py-0.5 text-[11px] font-extrabold"
              style={{
                backgroundColor: rarityStyle.badgeBg,
                color: rarityStyle.text,
              }}
            >
              {sp.name}
            </span>
            <span
              className="rounded bg-[#C96BFF]/20 px-1.5 py-0.5 text-[11px] font-extrabold tabular-nums text-[#E9D5FF]"
              title="Automatically fuses to higher tiers whenever you roll duplicates"
            >
              {stars} Tier {validEquipped.tier}
            </span>
            <span className="rounded bg-[#1C352B] px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-[#86EFAC]">
              Lv.{validEquipped.gpLevel}
            </span>
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs">
            <span className="font-bold text-[#3CF281]">
              {getSlotStatPreview(validEquipped)}
            </span>
            <span className="text-[#8EB4A2]">{sp.group}</span>
            <span className="hidden text-[#6D9180] sm:inline">
              • {slotDef.biologyRole}
            </span>
          </div>
        </div>

        {/* Direct GP Upgrade Button (Kept Separate from Auto-Fusion) */}
        <div className="flex items-center gap-1.5">
          {validEquipped.gpLevel < MAX_PART_GP_LEVEL ? (
            <button
              type="button"
              disabled={!canAffordGpUpgrade}
              onClick={() =>
                gameStore.upgradePartWithGp(validEquipped.speciesId, slotId)
              }
              className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-extrabold tabular-nums transition ${
                canAffordGpUpgrade
                  ? 'border-b-2 border-[#1B9E4E] bg-[#3CF281] text-[#071910] hover:brightness-105 active:translate-y-0.5'
                  : 'cursor-not-allowed border border-[#274236] bg-[#0D1A15] text-[#678878]'
              }`}
            >
              Upgrade (+Lv • {formatCompactNumber(upgradeCost)} GP)
            </button>
          ) : (
            <span className="rounded-lg bg-[#3CF281]/15 px-2.5 py-1 text-[11px] font-extrabold text-[#86EFAC]">
              Max Lv
            </span>
          )}
        </div>
      </div>
    </div>
  )
})
