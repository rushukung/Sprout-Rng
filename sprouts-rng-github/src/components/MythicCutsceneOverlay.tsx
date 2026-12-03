import { memo, useEffect, useState } from 'react'
import { RARITY_COLORS, SLOT_DEFINITIONS, SPECIES_MAP } from '../data/botanyData'
import { subscribeMythicFlash } from '../store/gameStore'
import type { PartSlotId, SpeciesId } from '../types/game'

export const MythicCutsceneOverlay = memo(function MythicCutsceneOverlay() {
  const [reveal, setReveal] = useState<{
    speciesId: SpeciesId
    slotId: PartSlotId
  } | null>(null)

  useEffect(() => {
    return subscribeMythicFlash((speciesId, slotId) => {
      setReveal({ speciesId, slotId })
      window.setTimeout(() => {
        setReveal(null)
      }, 3200)
    })
  }, [])

  if (!reveal) return null
  const sp = SPECIES_MAP[reveal.speciesId]
  const slot = SLOT_DEFINITIONS[reveal.slotId]
  const colors = RARITY_COLORS[sp.rarity]

  return (
    <div
      onClick={() => setReveal(null)}
      className="fixed inset-0 z-50 flex cursor-pointer items-center justify-center bg-[#06100C]/80 backdrop-blur-sm animate-fadeIn"
    >
      <div
        className="mx-4 max-w-md rounded-3xl border-2 bg-[#10211B] p-7 text-center shadow-2xl"
        style={{
          borderColor: colors.glow,
          boxShadow: `0 0 80px ${colors.glow}66`,
        }}
      >
        <div
          className="mx-auto mb-2 inline-block rounded-full px-3.5 py-1 text-xs font-black tracking-wide text-[#08130E]"
          style={{ backgroundColor: colors.glow }}
        >
          {sp.rarity} Pull • 1 in {sp.oddsOneIn.toLocaleString()}
        </div>
        <h2
          className="font-['Young_Serif',serif] text-3xl"
          style={{ color: sp.primaryColor }}
        >
          {sp.name}
        </h2>
        <p className="mt-1 text-base font-bold text-[#ECF5EC]">
          {slot.label} — {sp.partFlavourNames[reveal.slotId]}
        </p>
        <p className="mt-3 text-xs leading-relaxed text-[#9EC2B0]">
          {sp.biologyFact}
        </p>
        <p className="mt-4 text-xs font-semibold text-[#6EE7B7]">
          Click anywhere to continue
        </p>
      </div>
    </div>
  )
})
