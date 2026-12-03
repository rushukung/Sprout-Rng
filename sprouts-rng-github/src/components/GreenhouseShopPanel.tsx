import { memo } from 'react'
import { SHOP_ITEMS } from '../data/botanyData'
import { formatCompactNumber, getShopUpgradeCost } from '../engine/photosynthesis'
import { gameStore, useGameSelector } from '../store/gameStore'
import type { ShopItemDefinition } from '../types/game'

const CATEGORY_LABELS: Record<ShopItemDefinition['category'], string> = {
  luck: 'Botanical Luck & Soil Amendments',
  speed: 'Photosynthesis & Roll Automation',
  expansion: 'Conservatory Bench Expansion',
}

export const GreenhouseShopPanel = memo(function GreenhouseShopPanel() {
  const categories: ShopItemDefinition['category'][] = [
    'luck',
    'speed',
    'expansion',
  ]

  return (
    <div className="flex flex-col gap-4">
      {categories.map((cat) => (
        <div key={cat} className="flex flex-col gap-2">
          <h3 className="text-xs font-extrabold tracking-wide text-[#9EC2B0]">
            {CATEGORY_LABELS[cat]}
          </h3>
          <div className="grid grid-cols-1 gap-2">
            {SHOP_ITEMS.filter((i) => i.category === cat).map((item) => (
              <ShopItemCard key={item.id} item={item} />
            ))}
          </div>
        </div>
      ))}
    </div>
  )
})

const ShopItemCard = memo(function ShopItemCard({
  item,
}: {
  item: ShopItemDefinition
}) {
  const level = useGameSelector((s) => s.shopLevels[item.id] || 0)
  const isMaxed = level >= item.maxLevel
  const cost = getShopUpgradeCost(item.id, level)
  const canAfford = useGameSelector((s) => !isMaxed && s.gp >= cost)

  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-[#284539] bg-[#13251E] px-3.5 py-2.5">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-['Young_Serif',serif] text-sm text-[#ECF5EC]">
            {item.name}
          </span>
          <span className="rounded bg-[#1C352B] px-1.5 py-0.5 text-[11px] font-extrabold tabular-nums text-[#86EFAC]">
            Lv.{level}/{item.maxLevel}
          </span>
          <span className="text-xs font-bold text-[#FFC845]">
            {item.subtitle}
          </span>
        </div>
        <p className="mt-0.5 text-xs text-[#9EC2B0]">{item.description}</p>
      </div>

      {isMaxed ? (
        <span className="shrink-0 rounded-xl border border-[#3CF281]/40 bg-[#3CF281]/15 px-3 py-1.5 text-xs font-extrabold text-[#86EFAC]">
          Owned
        </span>
      ) : (
        <button
          type="button"
          disabled={!canAfford}
          onClick={() => gameStore.buyShopUpgrade(item.id)}
          className={`shrink-0 cursor-pointer rounded-xl px-3.5 py-2 text-xs font-extrabold tabular-nums transition ${
            canAfford
              ? 'border-b-2 border-[#B47D09] bg-[#FFC845] text-[#141004] hover:brightness-105 active:translate-y-0.5'
              : 'cursor-not-allowed border border-[#274236] bg-[#0D1A15] text-[#678878]'
          }`}
        >
          Buy ({formatCompactNumber(cost)} GP)
        </button>
      )}
    </div>
  )
})
