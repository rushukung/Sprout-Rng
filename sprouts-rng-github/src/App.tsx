import { useEffect, useMemo, useState } from 'react'
import { BlueprintPanel } from './components/BlueprintPanel'
import { BotanyIndexModal } from './components/BotanyIndexModal'
import { GreenhouseShopPanel } from './components/GreenhouseShopPanel'
import { MythicCutsceneOverlay } from './components/MythicCutsceneOverlay'
import { PlantTerrariumCanvas } from './components/PlantTerrariumCanvas'
import { RollAltar } from './components/RollAltar'
import { SeedBagPanel } from './components/SeedBagPanel'
import { TopConservatoryBar } from './components/TopConservatoryBar'
import { TropismBanner } from './components/TropismBanner'
import { GROWTH_STAGES, SPECIES_MAP } from './data/botanyData'
import {
  computePotStats,
  formatCompactNumber,
} from './engine/photosynthesis'
import { gameStore, useGameSelector } from './store/gameStore'

type WorkbenchTab = 'blueprint' | 'bag' | 'shop'

export function App() {
  const [workbenchTab, setWorkbenchTab] = useState<WorkbenchTab>('blueprint')
  const [guideOpen, setGuideOpen] = useState(false)

  const activePotIndex = useGameSelector((s) => s.activePotIndex)
  const pots = useGameSelector((s) => s.pots)
  const activeTropism = useGameSelector((s) => s.activeTropism)
  const shopLevels = useGameSelector((s) => s.shopLevels)
  const ownedParts = useGameSelector((s) => s.ownedParts)

  const activePot = pots[activePotIndex] ?? pots[0]

  const activeSummary = useMemo(
    () => computePotStats(activePot, activeTropism, shopLevels),
    [activePot, activeTropism, shopLevels],
  )

  const totalOwnedCount = useMemo(
    () => Object.keys(ownedParts).length,
    [ownedParts],
  )

  useEffect(() => {
    let lastTick = performance.now()
    const timer = window.setInterval(() => {
      const now = performance.now()
      const dt = Math.min(2.0, (now - lastTick) / 1000)
      lastTick = now
      gameStore.processPhotosynthesisTick(dt)
    }, 650)

    return () => window.clearInterval(timer)
  }, [])

  const activeSpeciesName = activePot.assignedSpeciesId
    ? SPECIES_MAP[activePot.assignedSpeciesId].name
    : 'Unassigned'

  return (
    <div className="min-h-screen bg-[#0F1D18] text-[#ECF5EC]">
      <div className="mx-auto flex max-w-[1380px] flex-col gap-2.5 px-3.5 py-2.5 sm:px-5">
        <TopConservatoryBar onOpenGuide={() => setGuideOpen(true)} />

        <TropismBanner />

        {/* Main Two-Zone Conservatory Workbench */}
        <main className="grid grid-cols-1 gap-3.5 lg:grid-cols-12">
          {/* LEFT ZONE: Live Bioluminescent Plant Stage + Roll Altar */}
          <section className="flex flex-col gap-2.5 lg:col-span-6 xl:col-span-6">
            {/* Planter Pot Bench Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {pots.map((pot, idx) => {
                  const summary = computePotStats(
                    pot,
                    activeTropism,
                    shopLevels,
                  )
                  const isSelected = idx === activePotIndex
                  const potSpeciesLabel = pot.assignedSpeciesId
                    ? SPECIES_MAP[pot.assignedSpeciesId].name
                    : 'Empty'

                  if (!pot.unlocked) {
                    return (
                      <button
                        key={pot.id}
                        type="button"
                        onClick={() => setWorkbenchTab('shop')}
                        className="cursor-pointer rounded-xl border border-dashed border-[#2C4A3D] bg-[#102019] px-3 py-1.5 text-xs font-bold text-[#6F9382] hover:border-[#FFC845]/60 hover:text-[#FFC845]"
                      >
                        Pot {idx + 1} (Unlock in Shop)
                      </button>
                    )
                  }
                  return (
                    <button
                      key={pot.id}
                      type="button"
                      onClick={() => gameStore.setActivePot(idx)}
                      className={`cursor-pointer rounded-xl border px-3.5 py-1.5 text-xs font-extrabold transition ${
                        isSelected
                          ? 'border-[#3CF281] bg-[#1A352A] text-[#ECF5EC] shadow-[0_0_14px_rgba(60,242,129,0.2)]'
                          : 'border-[#284539] bg-[#12231C] text-[#9EC2B0] hover:text-[#ECF5EC]'
                      }`}
                    >
                      Pot {idx + 1}: {potSpeciesLabel}{' '}
                      <span className="ml-1 tabular-nums text-[#3CF281]">
                        {summary.isComplete
                          ? `+${formatCompactNumber(summary.gpPerSecond)}/s`
                          : `${summary.filledSlots}/7`}
                      </span>
                    </button>
                  )
                })}
              </div>

              <span className="text-xs font-semibold text-[#9EC2B0]">
                {activeSpeciesName} • {GROWTH_STAGES[activePot.growthStageIndex]?.name}
              </span>
            </div>

            {/* Procedural HTML5 Canvas Terrarium */}
            <div className="h-[296px] w-full sm:h-[328px]">
              <PlantTerrariumCanvas
                pot={activePot}
                potIndex={activePotIndex}
                activeTropism={activeTropism}
                shopLevels={shopLevels}
              />
            </div>

            {/* Live Photosynthesis Chemistry & Protection Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#284539] bg-[#13251E] px-4 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-[#9EC2B0]">Reaction:</span>
                <span className="rounded-md bg-[#0D1A15] px-2 py-0.5 font-bold text-[#FDE047]">
                  Light
                </span>
                <span>+</span>
                <span className="rounded-md bg-[#0D1A15] px-2 py-0.5 font-bold text-[#38BDF8]">
                  H₂O
                </span>
                <span>+</span>
                <span className="rounded-md bg-[#0D1A15] px-2 py-0.5 font-bold text-[#D8B4FE]">
                  CO₂
                </span>
                <span>=</span>
                <span className="rounded-md bg-[#3CF281]/20 px-2 py-0.5 font-extrabold tabular-nums text-[#3CF281]">
                  {activeSummary.isComplete
                    ? `+${formatCompactNumber(activeSummary.gpPerSecond)} Glucose/s`
                    : `Assemble ${7 - activeSummary.filledSlots} more ${activePot.assignedSpeciesId ? activeSpeciesName + ' ' : ''}part${7 - activeSummary.filledSlots === 1 ? '' : 's'}`}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 tabular-nums">
                <span
                  className="rounded-md bg-[#0D1A15] px-2 py-0.5 font-semibold text-[#67E8F9]"
                  title="Cuticle wax insulation against Frost Snap (Thermotropism)"
                >
                  Cuticle wax: {activeSummary.cuticleShieldPercent}%
                </span>
                {activeSummary.longevityMultiplier > 1 ? (
                  <span className="rounded-md bg-[#0D1A15] px-2 py-0.5 font-bold text-[#FDE047]">
                    Lifespan: {activeSummary.longevityMultiplier.toFixed(2)}x
                  </span>
                ) : null}
              </div>
            </div>

            {/* Sol's RNG Roll Altar */}
            <RollAltar />
          </section>

          {/* RIGHT ZONE: Botanist's Workbench */}
          <section className="flex flex-col rounded-2xl border border-[#29473A] bg-[#11211B] p-4 shadow-lg lg:col-span-6 xl:col-span-6">
            <div className="mb-3.5 grid grid-cols-3 gap-2 rounded-xl bg-[#0B1713] p-1.5">
              <button
                type="button"
                onClick={() => setWorkbenchTab('blueprint')}
                className={`cursor-pointer rounded-lg px-3 py-2 text-xs font-extrabold transition sm:text-sm ${
                  workbenchTab === 'blueprint'
                    ? 'bg-[#3CF281] text-[#071810] shadow'
                    : 'text-[#9EC2B0] hover:text-[#ECF5EC]'
                }`}
              >
                Blueprint ({activeSummary.filledSlots}/7)
              </button>
              <button
                type="button"
                onClick={() => setWorkbenchTab('bag')}
                className={`cursor-pointer rounded-lg px-3 py-2 text-xs font-extrabold transition sm:text-sm ${
                  workbenchTab === 'bag'
                    ? 'bg-[#3CF281] text-[#071810] shadow'
                    : 'text-[#9EC2B0] hover:text-[#ECF5EC]'
                }`}
              >
                Parts Vault ({totalOwnedCount})
              </button>
              <button
                type="button"
                onClick={() => setWorkbenchTab('shop')}
                className={`cursor-pointer rounded-lg px-3 py-2 text-xs font-extrabold transition sm:text-sm ${
                  workbenchTab === 'shop'
                    ? 'bg-[#FFC845] text-[#171103] shadow'
                    : 'text-[#9EC2B0] hover:text-[#ECF5EC]'
                }`}
              >
                Greenhouse Shop
              </button>
            </div>

            <div className="max-h-[700px] overflow-y-auto pr-1">
              {workbenchTab === 'blueprint' ? (
                <BlueprintPanel />
              ) : workbenchTab === 'bag' ? (
                <SeedBagPanel />
              ) : (
                <GreenhouseShopPanel />
              )}
            </div>
          </section>
        </main>
      </div>

      <BotanyIndexModal open={guideOpen} onClose={() => setGuideOpen(false)} />
      <MythicCutsceneOverlay />
    </div>
  )
}
export default App
