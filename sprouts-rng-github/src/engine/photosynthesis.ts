import {
  GROWTH_STAGES,
  PART_SLOTS_ORDER,
  SHOP_ITEMS,
  SPECIES_MAP,
} from '../data/botanyData'
import type {
  EquippedPart,
  GameState,
  PlanterPotState,
  RarityTier,
  ShopItemId,
  SpeciesId,
  TropismId,
} from '../types/game'
import { getPartPowerScore } from './rng'

export const MAX_PART_GP_LEVEL = 25

export interface PotStatsSummary {
  filledSlots: number
  isComplete: boolean
  gpPerTick: number
  ticksPerSecond: number
  gpPerSecond: number
  frostPenaltyFraction: number
  cuticleShieldPercent: number
  pollinationChancePerTick: number
  clickBurstGp: number
  hasFlytrap: boolean
  longevityMultiplier: number
  dominantSpeciesId: SpeciesId | null
  highestRarity: RarityTier
}

export function computePotStats(
  pot: PlanterPotState,
  activeTropism: TropismId,
  shopLevels: Record<ShopItemId, number>,
): PotStatsSummary {
  const assignedSpecies = pot.assignedSpeciesId
  let filledSlots = 0
  const speciesCounts: Partial<Record<SpeciesId, number>> = {}

  for (const slot of PART_SLOTS_ORDER) {
    const part = pot.slots[slot]
    // Enforce strict single-species check on equipped slots
    if (part && (!assignedSpecies || part.speciesId === assignedSpecies)) {
      filledSlots += 1
      speciesCounts[part.speciesId] = (speciesCounts[part.speciesId] || 0) + 1
    }
  }

  const activeSpeciesDef = assignedSpecies ? SPECIES_MAP[assignedSpecies] : null
  const highestRarity: RarityTier = activeSpeciesDef
    ? activeSpeciesDef.rarity
    : 'Common'

  const isComplete =
    pot.unlocked && assignedSpecies !== null && filledSlots === 7
  const mossCount = speciesCounts.cushion_moss || 0
  const bambooCount = speciesCounts.bamboo || 0
  const fernCount = speciesCounts.boston_fern || 0
  const sunflowerCount = speciesCounts.sunflower || 0
  const sweetPeaCount = speciesCounts.sweet_pea || 0
  const orchidCount = speciesCounts.moth_orchid || 0
  const flytrapCount = speciesCounts.venus_flytrap || 0
  const bonsaiCount = speciesCounts.bonsai_pine || 0
  const sequoiaCount = speciesCounts.giant_sequoia || 0

  const cuticle =
    pot.slots.cuticle && pot.slots.cuticle.speciesId === assignedSpecies
      ? pot.slots.cuticle
      : null
  let insulationScore =
    fernCount * 0.15 + mossCount * 0.04 + pot.growthStageIndex * 0.06
  if (cuticle) {
    const cuticleSp = SPECIES_MAP[cuticle.speciesId]
    insulationScore +=
      (cuticle.tier - 1) * 0.14 +
      (cuticle.gpLevel - 1) * 0.14 +
      (cuticleSp.oddsOneIn >= 12 ? 0.1 : 0) +
      (cuticleSp.isGymnosperm ? 0.18 : 0)
  }
  const frostPenaltyFraction =
    activeTropism === 'thermotropism'
      ? Math.max(0, Math.min(0.4, 0.4 - insulationScore))
      : 0
  const cuticleShieldPercent = Math.min(
    100,
    Math.round((insulationScore / 0.4) * 100),
  )

  const longevityRatePer10s = bonsaiCount * 0.01 + sequoiaCount * 0.02
  const longevityMultiplier =
    longevityRatePer10s > 0
      ? 1 +
        Math.min(
          3.5,
          Math.floor(pot.longevitySeconds / 10) * longevityRatePer10s,
        )
      : 1

  if (!isComplete) {
    return {
      filledSlots,
      isComplete: false,
      gpPerTick: 0,
      ticksPerSecond: 1,
      gpPerSecond: 0,
      frostPenaltyFraction,
      cuticleShieldPercent,
      pollinationChancePerTick: 0,
      clickBurstGp: 0,
      hasFlytrap: flytrapCount > 0,
      longevityMultiplier,
      dominantSpeciesId: assignedSpecies,
      highestRarity,
    }
  }

  const rootPart = pot.slots.root!
  const stemPart = pot.slots.stem!
  const petiolePart = pot.slots.petiole!
  const leafPart = pot.slots.leaf!
  const chloroplastPart = pot.slots.chloroplast!
  const cellWallPart = pot.slots.cellWall!

  const rootP = getPartPowerScore(
    rootPart.speciesId,
    rootPart.tier,
    rootPart.gpLevel,
  )
  const stemP = getPartPowerScore(
    stemPart.speciesId,
    stemPart.tier,
    stemPart.gpLevel,
  )
  const petioleP = getPartPowerScore(
    petiolePart.speciesId,
    petiolePart.tier,
    petiolePart.gpLevel,
  )
  const leafP = getPartPowerScore(
    leafPart.speciesId,
    leafPart.tier,
    leafPart.gpLevel,
  )
  const chloroP = getPartPowerScore(
    chloroplastPart.speciesId,
    chloroplastPart.tier,
    chloroplastPart.gpLevel,
  )
  const cellWallP = getPartPowerScore(
    cellWallPart.speciesId,
    cellWallPart.tier,
    cellWallPart.gpLevel,
  )

  const hydroBonus = activeTropism === 'hydrotropism' ? 1.15 : 1.0
  const rootBaseGp = 1.6 * rootP * hydroBonus
  const leafSurfaceMultiplier = 1 + 0.36 * Math.pow(leafP, 0.7)
  const chloroplastGp = 2.4 * chloroP * leafSurfaceMultiplier

  const bambooStemBonus =
    stemPart.speciesId === 'bamboo' ? 1.25 : 1 + bambooCount * 0.05
  const stemMultiplier = (1 + 0.22 * Math.pow(stemP, 0.66)) * bambooStemBonus
  const cellWallMultiplier = 1 + 0.18 * Math.pow(cellWallP, 0.64)
  const mossMultiplier = 1 + mossCount * 0.04

  const stage = GROWTH_STAGES[pot.growthStageIndex] ?? GROWTH_STAGES[0]
  const growthMultiplier = stage.gpMultiplier

  const co2Lv = shopLevels.co2_tank || 0
  const co2Multiplier = Math.pow(2, co2Lv)

  let tropismMultiplier = 1.0
  if (activeTropism === 'phototropism') {
    tropismMultiplier *= 2.0
    if (sunflowerCount > 0) {
      tropismMultiplier *= 1.5 + (sunflowerCount - 1) * 0.08
    }
  } else if (activeTropism === 'thigmotropism') {
    if (sweetPeaCount > 0) {
      tropismMultiplier *= 1.5 + (sweetPeaCount - 1) * 0.08
    }
  } else if (activeTropism === 'gravitropism') {
    tropismMultiplier *= 1.5
  } else if (activeTropism === 'thermotropism') {
    tropismMultiplier *= 1 - frostPenaltyFraction
  }

  const gpPerTick =
    (rootBaseGp + chloroplastGp) *
    stemMultiplier *
    cellWallMultiplier *
    mossMultiplier *
    growthMultiplier *
    co2Multiplier *
    longevityMultiplier *
    tropismMultiplier

  const uvLv = shopLevels.uv_grow_lamp || 0
  const ticksPerSecond =
    (1 + 0.12 * Math.pow(petioleP, 0.56)) * (1 + uvLv * 0.28)

  const gpPerSecond = gpPerTick * ticksPerSecond

  const pollinationChancePerTick =
    orchidCount > 0 ? Math.min(0.28, 0.06 + (orchidCount - 1) * 0.025) : 0

  const hasFlytrap = flytrapCount > 0
  const clickBurstGp = hasFlytrap
    ? Math.max(5, gpPerSecond * (1.45 + flytrapCount * 0.25))
    : Math.max(1, gpPerSecond * 0.22)

  return {
    filledSlots,
    isComplete: true,
    gpPerTick,
    ticksPerSecond,
    gpPerSecond,
    frostPenaltyFraction,
    cuticleShieldPercent,
    pollinationChancePerTick,
    clickBurstGp,
    hasFlytrap,
    longevityMultiplier,
    dominantSpeciesId: assignedSpecies,
    highestRarity,
  }
}

export function computeConservatoryStats(state: GameState): {
  totalGpPerSecond: number
  potSummaries: PotStatsSummary[]
  duckweedSpeedBonus: number
} {
  let totalGpPerSecond = 0
  let totalDuckweedParts = 0
  const potSummaries = state.pots.map((pot) => {
    if (pot.unlocked && pot.assignedSpeciesId === 'duckweed') {
      for (const slot of PART_SLOTS_ORDER) {
        if (pot.slots[slot]?.speciesId === 'duckweed') {
          totalDuckweedParts += 1
        }
      }
    }
    const summary = computePotStats(pot, state.activeTropism, state.shopLevels)
    if (summary.isComplete) {
      totalGpPerSecond += summary.gpPerSecond
    }
    return summary
  })

  return {
    totalGpPerSecond,
    potSummaries,
    duckweedSpeedBonus: totalDuckweedParts * 0.07,
  }
}

export function getPartGpUpgradeCost(part: {
  speciesId: SpeciesId
  gpLevel: number
}): number {
  if (part.gpLevel >= MAX_PART_GP_LEVEL) return Infinity
  const sp = SPECIES_MAP[part.speciesId]
  const rarityFactor = 1 + Math.log10(Math.max(2, sp.oddsOneIn)) * 0.4
  return Math.max(
    14,
    Math.round(14 * Math.pow(1.62, part.gpLevel - 1) * rarityFactor),
  )
}

export function getPlantStageUpgradeCost(
  potIndex: number,
  nextStageIndex: number,
): number {
  const stage = GROWTH_STAGES[nextStageIndex]
  if (!stage) return Infinity
  const potScale = potIndex === 0 ? 1 : potIndex === 1 ? 1.5 : 2.1
  return Math.round(stage.upgradeCostGp * potScale)
}

export function getShopUpgradeCost(
  itemId: ShopItemId,
  currentLevel: number,
): number {
  const def = SHOP_ITEMS.find((i) => i.id === itemId)
  if (!def || currentLevel >= def.maxLevel) return Infinity
  return Math.round(def.baseCost * Math.pow(def.costScale, currentLevel))
}

export function getSlotStatPreview(part: EquippedPart): string {
  const power = getPartPowerScore(part.speciesId, part.tier, part.gpLevel)
  switch (part.slotId) {
    case 'root':
      return `+${(1.6 * power).toFixed(1)} base GP`
    case 'stem': {
      const mult =
        (1 + 0.22 * Math.pow(power, 0.66)) *
        (part.speciesId === 'bamboo' ? 1.25 : 1)
      return `${mult.toFixed(2)}x stability`
    }
    case 'petiole': {
      const speed = 1 + 0.12 * Math.pow(power, 0.56)
      return `${speed.toFixed(2)}x tick speed`
    }
    case 'leaf': {
      const boost = Math.round(36 * Math.pow(power, 0.7))
      return `+${boost}% chloroplast`
    }
    case 'chloroplast':
      return `+${(2.4 * power).toFixed(1)} engine GP`
    case 'cellWall': {
      const crisp = Math.round(18 * Math.pow(power, 0.64))
      return `+${crisp}% crisp turgor`
    }
    case 'cuticle': {
      const sp = SPECIES_MAP[part.speciesId]
      const shield = Math.min(
        100,
        Math.round(
          (((part.tier - 1) * 0.14 +
            (part.gpLevel - 1) * 0.14 +
            (sp.oddsOneIn >= 12 ? 0.1 : 0) +
            (sp.isGymnosperm ? 0.18 : 0) +
            0.08) /
            0.4) *
            100,
        ),
      )
      return `${shield}% frost wax`
    }
  }
}

export function formatTierStars(tier: number): string {
  if (tier <= 5) return '★'.repeat(Math.max(1, tier))
  return `★★★★★`
}

export function formatCompactNumber(value: number): string {
  if (!Number.isFinite(value)) return 'MAX'
  if (value < 10) return value.toFixed(1).replace(/\.0$/, '')
  if (value < 1000) return Math.floor(value).toLocaleString()
  if (value < 1_000_000)
    return `${(value / 1000).toFixed(1).replace(/\.0$/, '')}K`
  if (value < 1_000_000_000)
    return `${(value / 1_000_000).toFixed(2).replace(/\.00$/, '')}M`
  return `${(value / 1_000_000_000).toFixed(2)}B`
}
