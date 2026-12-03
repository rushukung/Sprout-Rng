import { useSyncExternalStore } from 'react'
import {
  GROWTH_STAGES,
  makePartKey,
  PART_SLOTS_ORDER,
  SHOP_ITEMS,
  SLOT_DEFINITIONS,
  SPECIES_MAP,
  TROPISM_LIST,
} from '../data/botanyData'
import { botanicalAudio } from '../engine/audio'
import {
  computePotStats,
  formatCompactNumber,
  getPartGpUpgradeCost,
  getPlantStageUpgradeCost,
  getShopUpgradeCost,
  getSlotStatPreview,
  MAX_PART_GP_LEVEL,
} from '../engine/photosynthesis'
import { rollRandomSlot, rollRandomSpecies } from '../engine/rng'
import type {
  EquippedPart,
  GameState,
  OwnedPartState,
  PartSlotId,
  PlanterPotState,
  RolledPartResult,
  ShopItemId,
  SpeciesId,
  TropismId,
} from '../types/game'

const STORAGE_KEY = 'sproutsRng:v2'
const LEGACY_V1_KEY = 'sproutsRng:v1'

export interface CanvasFloatingPopup {
  id: number
  text: string
  subtext?: string
  color: string
  kind: 'gp' | 'burst' | 'upgrade' | 'pollination'
  potIndex: number
  normX?: number
  normY?: number
}

type PopupListener = (popup: CanvasFloatingPopup) => void
type MythicFlashListener = (speciesId: SpeciesId, slotId: PartSlotId) => void

const popupListeners = new Set<PopupListener>()
const mythicFlashListeners = new Set<MythicFlashListener>()
let nextPopupId = 1

export function subscribeCanvasPopups(fn: PopupListener): () => void {
  popupListeners.add(fn)
  return () => popupListeners.delete(fn)
}

export function subscribeMythicFlash(fn: MythicFlashListener): () => void {
  mythicFlashListeners.add(fn)
  return () => mythicFlashListeners.delete(fn)
}

export function emitCanvasPopup(
  popup: Omit<CanvasFloatingPopup, 'id'>,
): void {
  const full: CanvasFloatingPopup = { ...popup, id: nextPopupId++ }
  for (const fn of popupListeners) {
    fn(full)
  }
}

function emptySlotRecord(): Record<PartSlotId, EquippedPart | null> {
  return {
    root: null,
    stem: null,
    petiole: null,
    leaf: null,
    chloroplast: null,
    cellWall: null,
    cuticle: null,
  }
}

function createEmptyPot(id: number, unlocked: boolean): PlanterPotState {
  return {
    id,
    unlocked,
    assignedSpeciesId: null,
    growthStageIndex: 0,
    longevitySeconds: 0,
    slots: emptySlotRecord(),
  }
}

function randomTropismDurationMs(): number {
  return (62 + Math.floor(Math.random() * 26)) * 1000
}

export function createInitialGameState(): GameState {
  return {
    version: 2,
    gp: 0,
    totalGpEarned: 0,
    totalRolls: 0,
    activePotIndex: 0,
    pots: [
      createEmptyPot(0, true),
      createEmptyPot(1, false),
      createEmptyPot(2, false),
    ],
    ownedParts: {},
    discoveredParts: {},
    discoveredSpecies: {} as Record<SpeciesId, boolean>,
    discoveredTropisms: {
      phototropism: true,
    } as Record<TropismId, boolean>,
    shopLevels: {
      golden_fertilizer: 0,
      bee_hive: 0,
      ancient_soil: 0,
      auto_roll: 0,
      fast_roll: 0,
      co2_tank: 0,
      uv_grow_lamp: 0,
      pot_2: 0,
      pot_3: 0,
    },
    activeTropism: 'phototropism',
    tropismStartedAt: Date.now(),
    tropismDurationMs: 72_000,
    nutrientSurgeRollsLeft: 0,
    freeRollCharges: 0,
    autoRollEnabled: false,
    skipAnimationEnabled: false,
    soundMuted: false,
    lastRollResult: null,
  }
}

function buildPotSlotsForSpecies(
  speciesId: SpeciesId | null,
  ownedParts: Record<string, OwnedPartState>,
): Record<PartSlotId, EquippedPart | null> {
  const slots = emptySlotRecord()
  if (!speciesId) return slots
  for (const slotId of PART_SLOTS_ORDER) {
    const owned: OwnedPartState | undefined =
      ownedParts[makePartKey(speciesId, slotId)]
    if (owned && owned.speciesId === speciesId) {
      slots[slotId] = {
        speciesId,
        slotId,
        tier: owned.tier,
        gpLevel: owned.gpLevel,
      }
    }
  }
  return slots
}

function sanitizeAndSyncPots(
  rawPots: Partial<PlanterPotState>[] | undefined,
  ownedParts: Record<string, OwnedPartState>,
  shopLevels: Record<ShopItemId, number>,
): PlanterPotState[] {
  const usedSpecies = new Set<SpeciesId>()
  return [0, 1, 2].map((idx) => {
    const saved = rawPots?.[idx]
    const unlocked =
      idx === 0 ||
      (idx === 1 && (shopLevels.pot_2 > 0 || Boolean(saved?.unlocked))) ||
      (idx === 2 && (shopLevels.pot_3 > 0 || Boolean(saved?.unlocked)))

    if (!saved || !unlocked) {
      return createEmptyPot(idx, unlocked)
    }

    let speciesId: SpeciesId | null =
      saved.assignedSpeciesId && SPECIES_MAP[saved.assignedSpeciesId]
        ? saved.assignedSpeciesId
        : null

    // If migrating from a mixed-species save without assignedSpeciesId, pick dominant species in this pot
    if (!speciesId && saved.slots) {
      const counts: Partial<Record<SpeciesId, number>> = {}
      for (const s of PART_SLOTS_ORDER) {
        const eq = saved.slots[s]
        if (eq && SPECIES_MAP[eq.speciesId] && !usedSpecies.has(eq.speciesId)) {
          counts[eq.speciesId] = (counts[eq.speciesId] || 0) + 1
        }
      }
      let bestCount = 0
      for (const [spId, c] of Object.entries(counts) as [SpeciesId, number][]) {
        if (c > bestCount) {
          bestCount = c
          speciesId = spId
        }
      }
    }

    if (speciesId && usedSpecies.has(speciesId)) {
      speciesId = null
    }
    if (speciesId) {
      usedSpecies.add(speciesId)
    }

    return {
      id: idx,
      unlocked,
      assignedSpeciesId: speciesId,
      growthStageIndex: Math.min(
        GROWTH_STAGES.length - 1,
        Math.max(0, saved.growthStageIndex || 0),
      ),
      longevitySeconds: Math.max(0, saved.longevitySeconds || 0),
      slots: buildPotSlotsForSpecies(speciesId, ownedParts),
    }
  })
}

interface LegacyV1State {
  gp?: number
  totalGpEarned?: number
  totalRolls?: number
  activePotIndex?: number
  pots?: Array<{
    unlocked?: boolean
    growthStageIndex?: number
    longevitySeconds?: number
    slots?: Partial<Record<PartSlotId, EquippedPart | null>>
  }>
  spareParts?: Record<string, number>
  discoveredParts?: Record<string, boolean>
  discoveredSpecies?: Record<SpeciesId, boolean>
  discoveredTropisms?: Record<TropismId, boolean>
  shopLevels?: Partial<Record<ShopItemId, number>>
  autoRollEnabled?: boolean
  skipAnimationEnabled?: boolean
  soundMuted?: boolean
}

function migrateLegacyV1Save(v1: LegacyV1State): GameState {
  const base = createInitialGameState()
  const ownedParts: Record<string, OwnedPartState> = {}
  const discoveredParts: Record<string, boolean> = {
    ...(v1.discoveredParts || {}),
  }
  const discoveredSpecies: Record<SpeciesId, boolean> = {
    ...base.discoveredSpecies,
    ...(v1.discoveredSpecies || {}),
  }

  // 1. Collect equipped parts from v1 pots
  for (const pot of v1.pots || []) {
    if (!pot?.slots) continue
    for (const slotId of PART_SLOTS_ORDER) {
      const eq = pot.slots[slotId]
      if (!eq || !SPECIES_MAP[eq.speciesId]) continue
      const key = makePartKey(eq.speciesId, slotId)
      const prev = ownedParts[key]
      ownedParts[key] = {
        speciesId: eq.speciesId,
        slotId,
        tier: (prev ? prev.tier : 0) + Math.max(1, eq.tier || 1),
        copiesRolled:
          (prev ? prev.copiesRolled : 0) + Math.max(1, eq.tier || 1),
        gpLevel: Math.max(prev?.gpLevel || 1, eq.gpLevel || 1),
      }
      discoveredParts[key] = true
      discoveredSpecies[eq.speciesId] = true
    }
  }

  // 2. Fold spareParts duplicates directly into ownedParts tiers (Auto-Fuse migration)
  for (const [key, count] of Object.entries(v1.spareParts || {})) {
    if (!count || count <= 0) continue
    const [speciesId, slotId] = key.split(':') as [SpeciesId, PartSlotId]
    if (!SPECIES_MAP[speciesId] || !SLOT_DEFINITIONS[slotId]) continue
    const prev = ownedParts[key]
    if (prev) {
      ownedParts[key] = {
        ...prev,
        tier: prev.tier + count,
        copiesRolled: prev.copiesRolled + count,
      }
    } else {
      ownedParts[key] = {
        speciesId,
        slotId,
        tier: count,
        copiesRolled: count,
        gpLevel: 1,
      }
    }
    discoveredParts[key] = true
    discoveredSpecies[speciesId] = true
  }

  const shopLevels: Record<ShopItemId, number> = {
    ...base.shopLevels,
    ...(v1.shopLevels || {}),
  }

  const sanitizedPots = sanitizeAndSyncPots(
    v1.pots as Partial<PlanterPotState>[] | undefined,
    ownedParts,
    shopLevels,
  )

  return {
    ...base,
    gp: Math.max(0, v1.gp || 0),
    totalGpEarned: Math.max(0, v1.totalGpEarned || 0),
    totalRolls: Math.max(0, v1.totalRolls || 0),
    activePotIndex: sanitizedPots[v1.activePotIndex || 0]?.unlocked
      ? v1.activePotIndex || 0
      : 0,
    pots: sanitizedPots,
    ownedParts,
    discoveredParts,
    discoveredSpecies,
    discoveredTropisms: {
      ...base.discoveredTropisms,
      ...(v1.discoveredTropisms || {}),
    },
    shopLevels,
    autoRollEnabled: Boolean(v1.autoRollEnabled),
    skipAnimationEnabled: Boolean(v1.skipAnimationEnabled),
    soundMuted: Boolean(v1.soundMuted),
  }
}

function loadSavedGameState(): GameState {
  if (typeof window === 'undefined') return createInitialGameState()
  try {
    const rawV2 = window.localStorage.getItem(STORAGE_KEY)
    if (rawV2) {
      const parsed = JSON.parse(rawV2) as Partial<GameState>
      if (parsed && parsed.version === 2 && parsed.ownedParts) {
        const base = createInitialGameState()
        const shopLevels: Record<ShopItemId, number> = {
          ...base.shopLevels,
          ...(parsed.shopLevels || {}),
        }
        const ownedParts: Record<string, OwnedPartState> = {}
        for (const [k, val] of Object.entries(parsed.ownedParts)) {
          if (
            val &&
            SPECIES_MAP[val.speciesId] &&
            SLOT_DEFINITIONS[val.slotId]
          ) {
            ownedParts[k] = {
              speciesId: val.speciesId,
              slotId: val.slotId,
              tier: Math.max(1, val.tier || 1),
              copiesRolled: Math.max(1, val.copiesRolled || 1),
              gpLevel: Math.min(
                MAX_PART_GP_LEVEL,
                Math.max(1, val.gpLevel || 1),
              ),
            }
          }
        }
        const pots = sanitizeAndSyncPots(parsed.pots, ownedParts, shopLevels)
        const merged: GameState = {
          ...base,
          ...parsed,
          ownedParts,
          shopLevels,
          pots,
          tropismStartedAt: Date.now(),
          tropismDurationMs: randomTropismDurationMs(),
          lastRollResult: null,
        }
        botanicalAudio.setMuted(Boolean(merged.soundMuted))
        return merged
      }
    }

    // Check and migrate legacy v1 save cleanly
    const rawV1 = window.localStorage.getItem(LEGACY_V1_KEY)
    if (rawV1) {
      const parsedV1 = JSON.parse(rawV1) as LegacyV1State
      const migrated = migrateLegacyV1Save(parsedV1)
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated))
      window.localStorage.removeItem(LEGACY_V1_KEY)
      botanicalAudio.setMuted(Boolean(migrated.soundMuted))
      return migrated
    }

    return createInitialGameState()
  } catch {
    return createInitialGameState()
  }
}

class GameStore {
  private state: GameState = loadSavedGameState()
  private listeners = new Set<() => void>()
  private saveTimer: number | null = null

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('beforeunload', () => this.flushSave())
    }
  }

  getState = (): GameState => this.state

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private setState(
    updater: (prev: GameState) => GameState,
    immediateSave = false,
  ) {
    const next = updater(this.state)
    if (next === this.state) return
    this.state = next
    for (const listener of this.listeners) {
      listener()
    }
    this.scheduleSave(immediateSave)
  }

  private scheduleSave(immediate = false) {
    if (typeof window === 'undefined') return
    if (immediate) {
      this.flushSave()
      return
    }
    if (this.saveTimer !== null) return
    this.saveTimer = window.setTimeout(() => {
      this.saveTimer = null
      this.flushSave()
    }, 650)
  }

  flushSave() {
    if (typeof window === 'undefined') return
    try {
      const { lastRollResult: _omitRoll, ...persisted } = this.state
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(persisted))
    } catch {
      // Ignore storage quota / private mode errors safely
    }
  }

  // --- GAMEPLAY ACTIONS ---

  performRoll(useFreePollinationCharge = false): RolledPartResult {
    let result!: RolledPartResult

    this.setState((prev) => {
      const consumingFree =
        useFreePollinationCharge && prev.freeRollCharges > 0
      const speciesId = rollRandomSpecies(prev)
      const slotId = rollRandomSlot(prev, speciesId)
      const key = makePartKey(speciesId, slotId)
      const existingOwned = prev.ownedParts[key]
      const wasNewDiscovery = !existingOwned

      let autoEquipped = false
      let autoEquippedPotIndex: number | null = null
      let assignedNewPotSpecies = false
      let completedPlant = false

      let autoFused = false
      let previousTier = 1
      let newTier = 1
      let statBefore = ''
      let statAfter = ''
      let equippedPotUpdated = false

      let updatedOwnedPart: OwnedPartState

      if (!existingOwned) {
        // Brand-new (species, slot) part!
        updatedOwnedPart = {
          speciesId,
          slotId,
          tier: 1,
          copiesRolled: 1,
          gpLevel: 1,
        }
        statBefore = getSlotStatPreview({
          speciesId,
          slotId,
          tier: 1,
          gpLevel: 1,
        })
        statAfter = statBefore
      } else {
        // Duplicate part rolled -> AUTO-FUSE immediately!
        autoFused = true
        previousTier = existingOwned.tier
        newTier = previousTier + 1
        statBefore = getSlotStatPreview({
          speciesId,
          slotId,
          tier: previousTier,
          gpLevel: existingOwned.gpLevel,
        })
        statAfter = getSlotStatPreview({
          speciesId,
          slotId,
          tier: newTier,
          gpLevel: existingOwned.gpLevel,
        })
        updatedOwnedPart = {
          ...existingOwned,
          tier: newTier,
          copiesRolled: existingOwned.copiesRolled + 1,
        }
      }

      const nextOwnedParts = {
        ...prev.ownedParts,
        [key]: updatedOwnedPart,
      }

      // Check pots for Auto-Attach or Equipped Tier Refresh
      let nextPots = [...prev.pots]

      // 1. Is there already an unlocked pot assigned to this exact species?
      const matchingPotIdx = nextPots.findIndex(
        (p) => p.unlocked && p.assignedSpeciesId === speciesId,
      )

      if (matchingPotIdx !== -1) {
        const pot = nextPots[matchingPotIdx]
        const filledBefore = PART_SLOTS_ORDER.filter(
          (s) => pot.slots[s] !== null,
        ).length
        const wasSlotEmpty = pot.slots[slotId] === null

        const nextSlots = {
          ...pot.slots,
          [slotId]: {
            speciesId,
            slotId,
            tier: updatedOwnedPart.tier,
            gpLevel: updatedOwnedPart.gpLevel,
          },
        }
        const filledAfter = PART_SLOTS_ORDER.filter(
          (s) => nextSlots[s] !== null,
        ).length

        if (wasSlotEmpty) {
          autoEquipped = true
          autoEquippedPotIndex = matchingPotIdx
        } else if (autoFused) {
          equippedPotUpdated = true
          autoEquippedPotIndex = matchingPotIdx
        }

        if (filledBefore < 7 && filledAfter === 7) {
          completedPlant = true
        }

        nextPots[matchingPotIdx] = {
          ...pot,
          slots: nextSlots,
        }
      } else if (!existingOwned) {
        // 2. Brand-new species not yet in any pot: check for an unlocked, unassigned empty pot!
        // Prefer activePotIndex if it's unlocked & unassigned, otherwise first unlocked unassigned pot
        let emptyPotIdx = -1
        if (
          nextPots[prev.activePotIndex]?.unlocked &&
          nextPots[prev.activePotIndex].assignedSpeciesId === null
        ) {
          emptyPotIdx = prev.activePotIndex
        } else {
          emptyPotIdx = nextPots.findIndex(
            (p) => p.unlocked && p.assignedSpeciesId === null,
          )
        }

        if (emptyPotIdx !== -1) {
          const pot = nextPots[emptyPotIdx]
          const nextSlots = buildPotSlotsForSpecies(speciesId, nextOwnedParts)
          const filledAfter = PART_SLOTS_ORDER.filter(
            (s) => nextSlots[s] !== null,
          ).length

          autoEquipped = true
          autoEquippedPotIndex = emptyPotIdx
          assignedNewPotSpecies = true
          if (filledAfter === 7) {
            completedPlant = true
          }

          nextPots[emptyPotIdx] = {
            ...pot,
            assignedSpeciesId: speciesId,
            slots: nextSlots,
          }
        }
      }

      result = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        speciesId,
        slotId,
        timestamp: Date.now(),
        wasNewDiscovery,
        wasBonusPollination: consumingFree,
        autoEquipped,
        autoEquippedPotIndex,
        assignedNewPotSpecies,
        completedPlant,
        autoFused,
        previousTier,
        newTier,
        statBefore,
        statAfter,
        equippedPotUpdated,
      }

      return {
        ...prev,
        totalRolls: prev.totalRolls + 1,
        pots: nextPots,
        ownedParts: nextOwnedParts,
        discoveredParts: {
          ...prev.discoveredParts,
          [key]: true,
        },
        discoveredSpecies: {
          ...prev.discoveredSpecies,
          [speciesId]: true,
        },
        nutrientSurgeRollsLeft: consumingFree
          ? prev.nutrientSurgeRollsLeft
          : Math.max(0, prev.nutrientSurgeRollsLeft - 1),
        freeRollCharges: consumingFree
          ? Math.max(0, prev.freeRollCharges - 1)
          : prev.freeRollCharges,
        lastRollResult: result,
      }
    })

    const sp = SPECIES_MAP[result.speciesId]
    botanicalAudio.playReveal(sp.rarity)

    // Trigger canvas celebrations & feedback popups
    if (result.completedPlant && result.autoEquippedPotIndex !== null) {
      botanicalAudio.playUpgradeOrFuse()
      emitCanvasPopup({
        text: `PLANT COMPLETE! (${sp.name})`,
        color: '#FFC845',
        kind: 'upgrade',
        potIndex: result.autoEquippedPotIndex,
      })
    } else if (result.autoEquipped && result.autoEquippedPotIndex !== null) {
      emitCanvasPopup({
        text: `AUTO-EQUIPPED! ${SLOT_DEFINITIONS[result.slotId].shortLabel}`,
        color: '#3CF281',
        kind: 'upgrade',
        potIndex: result.autoEquippedPotIndex,
      })
    } else if (
      result.autoFused &&
      result.equippedPotUpdated &&
      result.autoEquippedPotIndex !== null
    ) {
      botanicalAudio.playUpgradeOrFuse()
      emitCanvasPopup({
        text: `AUTO-FUSED! Tier ${result.previousTier} → ${result.newTier}`,
        color: '#C96BFF',
        kind: 'upgrade',
        potIndex: result.autoEquippedPotIndex,
      })
    }

    if (sp.rarity === 'Mythic' || sp.rarity === 'Legendary') {
      for (const fn of mythicFlashListeners) {
        fn(result.speciesId, result.slotId)
      }
    }

    return result
  }

  // Assign (or unassign with null) which plant species grows in a specific Planter Pot
  assignSpeciesToPot(potIndex: number, speciesId: SpeciesId | null) {
    let completed = false
    this.setState((prev) => {
      const pot = prev.pots[potIndex]
      if (!pot || !pot.unlocked) return prev
      if (pot.assignedSpeciesId === speciesId) return prev

      // Prevent assigning the exact same species to two pots simultaneously
      if (
        speciesId !== null &&
        prev.pots.some(
          (p, idx) =>
            idx !== potIndex && p.unlocked && p.assignedSpeciesId === speciesId,
        )
      ) {
        return prev
      }

      const nextSlots = buildPotSlotsForSpecies(speciesId, prev.ownedParts)
      const filledCount = PART_SLOTS_ORDER.filter(
        (s) => nextSlots[s] !== null,
      ).length
      if (speciesId && filledCount === 7) {
        completed = true
      }

      return {
        ...prev,
        pots: prev.pots.map((p, idx) =>
          idx === potIndex
            ? {
                ...p,
                assignedSpeciesId: speciesId,
                slots: nextSlots,
              }
            : p,
        ),
      }
    }, true)

    botanicalAudio.playUpgradeOrFuse()
    if (speciesId) {
      emitCanvasPopup({
        text: completed
          ? `${SPECIES_MAP[speciesId].name} Complete!`
          : `Planted ${SPECIES_MAP[speciesId].name}`,
        color: completed ? '#FFC845' : '#3CF281',
        kind: 'upgrade',
        potIndex,
      })
    }
  }

  // Strict species-locked manual equip guard (only attaches if species matches pot!)
  equipPartToSlot(
    potIndex: number,
    slotId: PartSlotId,
    speciesId: SpeciesId,
  ): boolean {
    let didEquip = false
    let completed = false

    this.setState((prev) => {
      const pot = prev.pots[potIndex]
      if (!pot || !pot.unlocked) return prev

      // STRICT SPECIES LOCK: reject any mismatched species!
      if (pot.assignedSpeciesId !== null && pot.assignedSpeciesId !== speciesId) {
        return prev
      }

      // Prevent duplicate species across multiple pots
      if (
        pot.assignedSpeciesId === null &&
        prev.pots.some(
          (p, idx) =>
            idx !== potIndex && p.unlocked && p.assignedSpeciesId === speciesId,
        )
      ) {
        return prev
      }

      const owned = prev.ownedParts[makePartKey(speciesId, slotId)]
      if (!owned) return prev

      const nextAssignedSpecies = pot.assignedSpeciesId ?? speciesId
      const filledBefore = PART_SLOTS_ORDER.filter(
        (s) => pot.slots[s] !== null,
      ).length
      const nextSlots = {
        ...pot.slots,
        [slotId]: {
          speciesId,
          slotId,
          tier: owned.tier,
          gpLevel: owned.gpLevel,
        },
      }
      const filledAfter = PART_SLOTS_ORDER.filter(
        (s) => nextSlots[s] !== null,
      ).length

      didEquip = true
      if (filledBefore < 7 && filledAfter === 7) {
        completed = true
      }

      return {
        ...prev,
        pots: prev.pots.map((p, idx) =>
          idx === potIndex
            ? {
                ...p,
                assignedSpeciesId: nextAssignedSpecies,
                slots: nextSlots,
              }
            : p,
        ),
      }
    }, true)

    if (didEquip) {
      botanicalAudio.playUpgradeOrFuse()
      emitCanvasPopup({
        text: completed
          ? 'PLANT COMPLETE!'
          : `Attached ${SLOT_DEFINITIONS[slotId].shortLabel}`,
        color: completed ? '#FFC845' : '#3CF281',
        kind: 'upgrade',
        potIndex,
      })
    }
    return didEquip
  }

  upgradePartWithGp(speciesId: SpeciesId, slotId: PartSlotId) {
    let newLevel = 0
    let targetPotIdx = this.state.activePotIndex

    this.setState((prev) => {
      const key = makePartKey(speciesId, slotId)
      const owned = prev.ownedParts[key]
      if (!owned || owned.gpLevel >= MAX_PART_GP_LEVEL) return prev

      const cost = getPartGpUpgradeCost(owned)
      if (prev.gp < cost) return prev

      newLevel = owned.gpLevel + 1
      const updatedOwned: OwnedPartState = {
        ...owned,
        gpLevel: newLevel,
      }

      const nextPots = prev.pots.map((p, idx) => {
        if (p.unlocked && p.assignedSpeciesId === speciesId && p.slots[slotId]) {
          targetPotIdx = idx
          return {
            ...p,
            slots: {
              ...p.slots,
              [slotId]: {
                speciesId,
                slotId,
                tier: updatedOwned.tier,
                gpLevel: newLevel,
              },
            },
          }
        }
        return p
      })

      return {
        ...prev,
        gp: prev.gp - cost,
        ownedParts: {
          ...prev.ownedParts,
          [key]: updatedOwned,
        },
        pots: nextPots,
      }
    }, true)

    if (newLevel > 0) {
      botanicalAudio.playUpgradeOrFuse()
      emitCanvasPopup({
        text: `${SLOT_DEFINITIONS[slotId].shortLabel} Lv.${newLevel}`,
        color: '#3CF281',
        kind: 'upgrade',
        potIndex: targetPotIdx,
      })
    }
  }

  evolvePlantGrowthStage(potIndex: number) {
    let evolvedStageName = ''
    this.setState((prev) => {
      const pot = prev.pots[potIndex]
      if (!pot || !pot.unlocked) return prev
      const nextIdx = pot.growthStageIndex + 1
      if (nextIdx >= GROWTH_STAGES.length) return prev

      const cost = getPlantStageUpgradeCost(potIndex, nextIdx)
      if (prev.gp < cost) return prev

      evolvedStageName = GROWTH_STAGES[nextIdx].name
      return {
        ...prev,
        gp: prev.gp - cost,
        pots: prev.pots.map((p, idx) =>
          idx === potIndex ? { ...p, growthStageIndex: nextIdx } : p,
        ),
      }
    }, true)

    if (evolvedStageName) {
      botanicalAudio.playUpgradeOrFuse()
      emitCanvasPopup({
        text: `Grew to ${evolvedStageName}!`,
        color: '#FFC845',
        kind: 'upgrade',
        potIndex,
      })
    }
  }

  buyShopUpgrade(itemId: ShopItemId) {
    let boughtName = ''
    this.setState((prev) => {
      const def = SHOP_ITEMS.find((i) => i.id === itemId)
      if (!def) return prev
      const currentLv = prev.shopLevels[itemId] || 0
      if (currentLv >= def.maxLevel) return prev
      const cost = getShopUpgradeCost(itemId, currentLv)
      if (prev.gp < cost) return prev

      boughtName = def.name
      const nextLv = currentLv + 1
      const nextPots = prev.pots.map((p, idx) => {
        if (itemId === 'pot_2' && idx === 1) return { ...p, unlocked: true }
        if (itemId === 'pot_3' && idx === 2) return { ...p, unlocked: true }
        return p
      })

      return {
        ...prev,
        gp: prev.gp - cost,
        shopLevels: {
          ...prev.shopLevels,
          [itemId]: nextLv,
        },
        pots: nextPots,
      }
    }, true)

    if (boughtName) {
      botanicalAudio.playUpgradeOrFuse()
      emitCanvasPopup({
        text: `${boughtName}!`,
        color: '#FFC845',
        kind: 'upgrade',
        potIndex: this.state.activePotIndex,
      })
    }
  }

  processPhotosynthesisTick(deltaSeconds: number) {
    let activePotEarned = 0
    let grantedFreeSpin = false
    const activeIdx = this.state.activePotIndex

    this.setState((prev) => {
      let totalAddedGp = 0
      let nextPotsChanged = false
      let bonusFreeSpins = 0

      const nextPots = prev.pots.map((pot, idx) => {
        if (!pot.unlocked) return pot
        const summary = computePotStats(
          pot,
          prev.activeTropism,
          prev.shopLevels,
        )
        if (!summary.isComplete) return pot

        const earned = summary.gpPerSecond * deltaSeconds
        totalAddedGp += earned
        if (idx === activeIdx) {
          activePotEarned = earned
        }

        if (
          summary.pollinationChancePerTick > 0 &&
          Math.random() < summary.pollinationChancePerTick * deltaSeconds
        ) {
          bonusFreeSpins += 1
        }

        if (
          pot.assignedSpeciesId === 'bonsai_pine' ||
          pot.assignedSpeciesId === 'giant_sequoia'
        ) {
          nextPotsChanged = true
          return {
            ...pot,
            longevitySeconds: pot.longevitySeconds + deltaSeconds,
          }
        }
        return pot
      })

      if (totalAddedGp <= 0 && !nextPotsChanged && bonusFreeSpins === 0) {
        return prev
      }

      if (bonusFreeSpins > 0) {
        grantedFreeSpin = true
      }

      return {
        ...prev,
        gp: prev.gp + totalAddedGp,
        totalGpEarned: prev.totalGpEarned + totalAddedGp,
        freeRollCharges: prev.freeRollCharges + bonusFreeSpins,
        pots: nextPotsChanged ? nextPots : prev.pots,
      }
    })

    if (activePotEarned > 0.01) {
      emitCanvasPopup({
        text: `+${formatCompactNumber(activePotEarned)} GP`,
        color: '#3CF281',
        kind: 'gp',
        potIndex: activeIdx,
      })
    }
    if (grantedFreeSpin) {
      emitCanvasPopup({
        text: '+1 Pollination Spin!',
        color: '#D8B4FE',
        kind: 'pollination',
        potIndex: activeIdx,
      })
    }
  }

  handlePlantCanvasClick(normX: number, normY: number) {
    let earned = 0
    let isFlytrap = false
    const activeIdx = this.state.activePotIndex

    this.setState((prev) => {
      const pot = prev.pots[prev.activePotIndex]
      if (!pot || !pot.unlocked) return prev
      const summary = computePotStats(pot, prev.activeTropism, prev.shopLevels)
      if (!summary.isComplete) return prev

      earned = summary.clickBurstGp
      isFlytrap = summary.hasFlytrap
      return {
        ...prev,
        gp: prev.gp + earned,
        totalGpEarned: prev.totalGpEarned + earned,
      }
    })

    if (earned > 0) {
      botanicalAudio.playPlantTap(isFlytrap)
      emitCanvasPopup({
        text: isFlytrap
          ? `SNAP! +${formatCompactNumber(earned)} GP`
          : `+${formatCompactNumber(earned)} GP`,
        color: isFlytrap ? '#FB7185' : '#FFC845',
        kind: 'burst',
        potIndex: activeIdx,
        normX,
        normY,
      })
    }
  }

  rotateTropismIfDue(forceNext = false) {
    const now = Date.now()
    const elapsed = now - this.state.tropismStartedAt
    if (!forceNext && elapsed < this.state.tropismDurationMs) return

    this.setState((prev) => {
      const candidates = TROPISM_LIST.filter(
        (t) => t.id !== prev.activeTropism,
      )
      const picked =
        candidates[Math.floor(Math.random() * candidates.length)] ??
        TROPISM_LIST[0]

      return {
        ...prev,
        activeTropism: picked.id,
        tropismStartedAt: now,
        tropismDurationMs: randomTropismDurationMs(),
        discoveredTropisms: {
          ...prev.discoveredTropisms,
          [picked.id]: true,
        },
        nutrientSurgeRollsLeft:
          picked.id === 'chemotropism'
            ? Math.max(prev.nutrientSurgeRollsLeft, 5)
            : prev.nutrientSurgeRollsLeft,
      }
    }, true)
  }

  setActivePot(potIndex: number) {
    this.setState((prev) => {
      if (!prev.pots[potIndex]?.unlocked) return prev
      return { ...prev, activePotIndex: potIndex }
    })
  }

  setAutoRoll(enabled: boolean) {
    this.setState((prev) => ({ ...prev, autoRollEnabled: enabled }), true)
  }

  setSkipAnimation(enabled: boolean) {
    this.setState((prev) => ({ ...prev, skipAnimationEnabled: enabled }), true)
  }

  setSoundMuted(muted: boolean) {
    botanicalAudio.setMuted(muted)
    this.setState((prev) => ({ ...prev, soundMuted: muted }), true)
  }

  resetProgress() {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(STORAGE_KEY)
        window.localStorage.removeItem(LEGACY_V1_KEY)
      } catch {
        // Ignore
      }
    }
    const fresh = createInitialGameState()
    botanicalAudio.setMuted(false)
    this.state = fresh
    for (const listener of this.listeners) {
      listener()
    }
  }
}

export const gameStore = new GameStore()

export function useGameSelector<T>(selector: (state: GameState) => T): T {
  return useSyncExternalStore(
    gameStore.subscribe,
    () => selector(gameStore.getState()),
    () => selector(gameStore.getState()),
  )
}
