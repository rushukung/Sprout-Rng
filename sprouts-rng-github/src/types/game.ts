export type RarityTier =
  | 'Common'
  | 'Uncommon'
  | 'Rare'
  | 'Epic'
  | 'Legendary'
  | 'Mythic'

export type BotanicalGroup =
  | 'Non-Vascular'
  | 'Vascular Monocot'
  | 'Vascular Seedless'
  | 'Vascular Dicot'
  | 'Angiosperm Monocot'
  | 'Angiosperm Dicot'
  | 'Gymnosperm'

export type PartSlotId =
  | 'root'
  | 'stem'
  | 'petiole'
  | 'leaf'
  | 'chloroplast'
  | 'cellWall'
  | 'cuticle'

export type SpeciesId =
  | 'cushion_moss'
  | 'duckweed'
  | 'bamboo'
  | 'boston_fern'
  | 'sunflower'
  | 'sweet_pea'
  | 'moth_orchid'
  | 'venus_flytrap'
  | 'bonsai_pine'
  | 'giant_sequoia'

export type TropismId =
  | 'phototropism'
  | 'hydrotropism'
  | 'thigmotropism'
  | 'gravitropism'
  | 'thermotropism'
  | 'chemotropism'

export type GrowthStageId =
  | 'sprout'
  | 'seedling'
  | 'mature'
  | 'blooming'
  | 'ancient'

export interface SpeciesDefinition {
  id: SpeciesId
  name: string
  scientificName: string
  rarity: RarityTier
  oddsOneIn: number
  group: BotanicalGroup
  isAngiosperm: boolean
  isGymnosperm: boolean
  isClimbing?: boolean
  primaryColor: string
  secondaryColor: string
  auraColor: string
  passiveName: string
  passiveSummary: string
  biologyFact: string
  basePower: number
  partFlavourNames: Record<PartSlotId, string>
}

export interface SlotDefinition {
  id: PartSlotId
  label: string
  shortLabel: string
  biologyRole: string
  statEffectLabel: string
}

export interface GrowthStageDefinition {
  id: GrowthStageId
  index: number
  name: string
  gpMultiplier: number
  visualScale: number
  upgradeCostGp: number
  description: string
}

export interface TropismDefinition {
  id: TropismId
  name: string
  weatherTitle: string
  effectSummary: string
  biologyRule: string
  accentColor: string
  bgTint: string
}

export interface ShopItemDefinition {
  id: ShopItemId
  category: 'luck' | 'speed' | 'expansion'
  name: string
  subtitle: string
  description: string
  baseCost: number
  costScale: number
  maxLevel: number
}

export type ShopItemId =
  | 'golden_fertilizer'
  | 'bee_hive'
  | 'ancient_soil'
  | 'auto_roll'
  | 'fast_roll'
  | 'co2_tank'
  | 'uv_grow_lamp'
  | 'pot_2'
  | 'pot_3'

export interface OwnedPartState {
  speciesId: SpeciesId
  slotId: PartSlotId
  tier: number // Starts at 1, auto-increments on every duplicate roll
  copiesRolled: number
  gpLevel: number // Direct GP upgrade level (1..25)
}

export interface EquippedPart {
  speciesId: SpeciesId
  slotId: PartSlotId
  tier: number
  gpLevel: number
}

export interface PlanterPotState {
  id: number
  unlocked: boolean
  assignedSpeciesId: SpeciesId | null
  growthStageIndex: number // 0..4
  longevitySeconds: number
  slots: Record<PartSlotId, EquippedPart | null>
}

export interface RolledPartResult {
  id: string
  speciesId: SpeciesId
  slotId: PartSlotId
  timestamp: number
  wasNewDiscovery: boolean
  wasBonusPollination?: boolean
  // Auto-Equip metadata
  autoEquipped: boolean
  autoEquippedPotIndex: number | null
  assignedNewPotSpecies: boolean
  completedPlant: boolean
  // Auto-Fuse metadata
  autoFused: boolean
  previousTier: number
  newTier: number
  statBefore: string
  statAfter: string
  equippedPotUpdated: boolean
}

export interface GlossaryEntry {
  id: string
  term: string
  category: 'Anatomy' | 'Classification' | 'Tropism'
  oneSentenceExplanation: string
  unlockHint: string
}

export interface GameState {
  version: number
  gp: number
  totalGpEarned: number
  totalRolls: number
  activePotIndex: number
  pots: PlanterPotState[]
  // Canonical owned parts keyed by `${speciesId}:${slotId}`
  ownedParts: Record<string, OwnedPartState>
  // Discovered keys `${speciesId}:${slotId}`
  discoveredParts: Record<string, boolean>
  // Discovered species
  discoveredSpecies: Record<SpeciesId, boolean>
  // Witnessed tropisms
  discoveredTropisms: Record<TropismId, boolean>
  // Shop levels
  shopLevels: Record<ShopItemId, number>
  // Active tropism biome
  activeTropism: TropismId
  tropismStartedAt: number
  tropismDurationMs: number
  // Chemotropism temporary buff charges (+100% luck for next N rolls)
  nutrientSurgeRollsLeft: number
  // Pollination free roll charges granted by Moth Orchid
  freeRollCharges: number
  // UI preferences persisted
  autoRollEnabled: boolean
  skipAnimationEnabled: boolean
  soundMuted: boolean
  lastRollResult: RolledPartResult | null
}
