import {
  makePartKey,
  PART_SLOTS_ORDER,
  SPECIES_LIST,
  SPECIES_MAP,
} from '../data/botanyData'
import type {
  GameState,
  PartSlotId,
  SpeciesDefinition,
  SpeciesId,
} from '../types/game'

export interface LuckSummary {
  baseLuckMultiplier: number
  angiospermBonus: number
  gymnospermBonus: number
  hasNutrientSurge: boolean
  effectiveOddsBySpecies: Record<SpeciesId, number>
}

export function computeLuckSummary(state: GameState): LuckSummary {
  const fertLv = state.shopLevels.golden_fertilizer || 0
  const beeLv = state.shopLevels.bee_hive || 0
  const soilLv = state.shopLevels.ancient_soil || 0
  const hasNutrientSurge = state.nutrientSurgeRollsLeft > 0

  const baseLuckMultiplier =
    1 + fertLv * 0.25 + (hasNutrientSurge ? 1.0 : 0)
  const angiospermBonus = beeLv * 0.5
  const gymnospermBonus = soilLv * 0.6

  const effectiveOddsBySpecies = {} as Record<SpeciesId, number>

  for (const species of SPECIES_LIST) {
    const speciesLuck = getEffectiveSpeciesLuck(
      species,
      baseLuckMultiplier,
      angiospermBonus,
      gymnospermBonus,
      state.activeTropism === 'thigmotropism',
    )
    const rawProb = Math.min(0.75, speciesLuck / species.oddsOneIn)
    effectiveOddsBySpecies[species.id] = Math.max(1, Math.round(1 / rawProb))
  }

  return {
    baseLuckMultiplier,
    angiospermBonus,
    gymnospermBonus,
    hasNutrientSurge,
    effectiveOddsBySpecies,
  }
}

function getEffectiveSpeciesLuck(
  species: SpeciesDefinition,
  baseLuck: number,
  angiospermBonus: number,
  gymnospermBonus: number,
  isThigmotropism: boolean,
): number {
  let luck = baseLuck
  if (species.isAngiosperm) luck += angiospermBonus
  if (species.isGymnosperm) luck += gymnospermBonus
  if (isThigmotropism && species.isClimbing) luck *= 2.0
  return luck
}

const SPECIES_RAREST_FIRST = [...SPECIES_LIST].sort(
  (a, b) => b.oddsOneIn - a.oddsOneIn,
)

export function rollRandomSpecies(state: GameState): SpeciesId {
  const fertLv = state.shopLevels.golden_fertilizer || 0
  const beeLv = state.shopLevels.bee_hive || 0
  const soilLv = state.shopLevels.ancient_soil || 0
  const hasNutrientSurge = state.nutrientSurgeRollsLeft > 0

  const baseLuck = 1 + fertLv * 0.25 + (hasNutrientSurge ? 1.0 : 0)
  const angioBonus = beeLv * 0.5
  const gymnoBonus = soilLv * 0.6
  const isThigmo = state.activeTropism === 'thigmotropism'

  for (const species of SPECIES_RAREST_FIRST) {
    if (species.id === 'cushion_moss') {
      return 'cushion_moss'
    }
    const luck = getEffectiveSpeciesLuck(
      species,
      baseLuck,
      angioBonus,
      gymnoBonus,
      isThigmo,
    )
    const chance = Math.min(0.68, luck / species.oddsOneIn)
    if (Math.random() < chance) {
      return species.id
    }
  }

  return 'cushion_moss'
}

export function rollRandomSlot(
  state: GameState,
  rolledSpeciesId: SpeciesId,
): PartSlotId {
  const weights: Record<PartSlotId, number> = {
    root: 1,
    stem: 1,
    petiole: 1,
    leaf: 1,
    chloroplast: 1,
    cellWall: 1,
    cuticle: 1,
  }

  if (state.activeTropism === 'hydrotropism') {
    weights.root *= 2.0
  }
  if (state.activeTropism === 'thigmotropism') {
    weights.stem *= 2.0
    weights.petiole *= 2.0
  }

  // Gentle blueprint completion nudge for species currently growing in an active pot
  const matchingPot = state.pots.find(
    (p) => p.unlocked && p.assignedSpeciesId === rolledSpeciesId,
  )
  if (state.totalRolls >= 5 && matchingPot) {
    for (const slot of PART_SLOTS_ORDER) {
      if (!state.ownedParts[makePartKey(rolledSpeciesId, slot)]) {
        weights[slot] *= 1.75
      }
    }
  }

  let totalWeight = 0
  for (const slot of PART_SLOTS_ORDER) {
    totalWeight += weights[slot]
  }

  let cursor = Math.random() * totalWeight
  for (const slot of PART_SLOTS_ORDER) {
    cursor -= weights[slot]
    if (cursor <= 0) {
      return slot
    }
  }
  return 'leaf'
}

export function pickVisualDecoyPart(): {
  speciesId: SpeciesId
  slotId: PartSlotId
} {
  const r = Math.random()
  let speciesId: SpeciesId = 'cushion_moss'
  if (r < 0.008) speciesId = 'giant_sequoia'
  else if (r < 0.025) speciesId = 'bonsai_pine'
  else if (r < 0.06) speciesId = 'venus_flytrap'
  else if (r < 0.11) speciesId = 'moth_orchid'
  else if (r < 0.19) speciesId = 'sweet_pea'
  else if (r < 0.29) speciesId = 'sunflower'
  else if (r < 0.43) speciesId = 'boston_fern'
  else if (r < 0.6) speciesId = 'bamboo'
  else if (r < 0.8) speciesId = 'duckweed'

  const slotId =
    PART_SLOTS_ORDER[Math.floor(Math.random() * PART_SLOTS_ORDER.length)]
  return { speciesId, slotId }
}

export function getTierMultiplier(tier: number): number {
  if (tier <= 1) return 1.0
  if (tier <= 5) return 1 + (tier - 1) * 0.35 // 1.00 -> 1.35 -> 1.70 -> 2.05 -> 2.40
  return 2.4 + Math.pow(tier - 5, 0.75) * 0.25
}

export function getPartPowerScore(
  speciesId: SpeciesId,
  tier = 1,
  gpLevel = 1,
): number {
  const sp = SPECIES_MAP[speciesId]
  const tierMult = getTierMultiplier(tier)
  const lvMult = 1 + (gpLevel - 1) * 0.24
  return sp.basePower * tierMult * lvMult
}
