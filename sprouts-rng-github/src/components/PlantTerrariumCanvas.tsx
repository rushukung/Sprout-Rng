import { memo, useEffect, useRef } from 'react'
import {
  GROWTH_STAGES,
  PART_SLOTS_ORDER,
  RARITY_COLORS,
  SPECIES_MAP,
  TROPISM_DEFINITIONS,
} from '../data/botanyData'
import { computePotStats } from '../engine/photosynthesis'
import {
  gameStore,
  subscribeCanvasPopups,
  type CanvasFloatingPopup,
} from '../store/gameStore'
import type {
  PlanterPotState,
  RarityTier,
  ShopItemId,
  SpeciesId,
  TropismId,
} from '../types/game'

interface PlantTerrariumCanvasProps {
  pot: PlanterPotState
  potIndex: number
  activeTropism: TropismId
  shopLevels: Record<ShopItemId, number>
}

interface WeatherParticle {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  alpha: number
  phase: number
}

interface ActivePopup extends CanvasFloatingPopup {
  x: number
  y: number
  vy: number
  age: number
  maxAge: number
}

const RARITY_AURA_INTENSITY: Record<RarityTier, number> = {
  Common: 0.28,
  Uncommon: 0.42,
  Rare: 0.62,
  Epic: 0.82,
  Legendary: 1.05,
  Mythic: 1.35,
}

export const PlantTerrariumCanvas = memo(function PlantTerrariumCanvas({
  pot,
  potIndex,
  activeTropism,
  shopLevels,
}: PlantTerrariumCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  // Store latest props in a ref so the 60fps RAF loop never restarts or re-renders React
  const latestRef = useRef({
    pot,
    potIndex,
    activeTropism,
    shopLevels,
    summary: computePotStats(pot, activeTropism, shopLevels),
  })

  useEffect(() => {
    latestRef.current = {
      pot,
      potIndex,
      activeTropism,
      shopLevels,
      summary: computePotStats(pot, activeTropism, shopLevels),
    }
  }, [pot, potIndex, activeTropism, shopLevels])

  const popupsRef = useRef<ActivePopup[]>([])
  const clickSnapTimerRef = useRef<number>(0)
  const clickRippleRef = useRef<{ x: number; y: number; age: number } | null>(
    null,
  )

  useEffect(() => {
    return subscribeCanvasPopups((popup) => {
      if (popup.potIndex !== latestRef.current.potIndex) return
      const jitterX = (Math.random() - 0.5) * 0.18
      popupsRef.current.push({
        ...popup,
        x: popup.normX ?? 0.5 + jitterX,
        y: popup.normY ?? 0.36 + (Math.random() - 0.5) * 0.08,
        vy: popup.kind === 'burst' ? 0.14 : 0.09,
        age: 0,
        maxAge: popup.kind === 'upgrade' ? 1.75 : 1.35,
      })
      if (popupsRef.current.length > 26) {
        popupsRef.current.shift()
      }
    })
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let rafId = 0
    let lastTime = performance.now()
    let currentLean = 0
    let currentPotTilt = 0

    const particles: WeatherParticle[] = Array.from({ length: 42 }, () => ({
      x: Math.random(),
      y: Math.random(),
      vx: (Math.random() - 0.5) * 0.06,
      vy: 0.05 + Math.random() * 0.15,
      size: 1.5 + Math.random() * 3,
      alpha: 0.25 + Math.random() * 0.65,
      phase: Math.random() * Math.PI * 2,
    }))

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const w = Math.max(280, Math.floor(rect.width * dpr))
      const h = Math.max(260, Math.floor(rect.height * dpr))
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
      }
    }

    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)

    const renderFrame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000)
      lastTime = now
      const t = now / 1000

      const {
        pot: curPot,
        activeTropism: tropism,
        shopLevels: shop,
        summary,
      } = latestRef.current

      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const W = canvas.width
      const H = canvas.height
      ctx.save()
      ctx.scale(dpr, dpr)
      const w = W / dpr
      const h = H / dpr

      // 1. Conservatory Night-Glasshouse Sky Gradient
      const bgGrad = ctx.createLinearGradient(0, 0, 0, h)
      bgGrad.addColorStop(0, '#0B1713')
      bgGrad.addColorStop(0.62, '#13261F')
      bgGrad.addColorStop(1, '#1B2D24')
      ctx.fillStyle = bgGrad
      ctx.fillRect(0, 0, w, h)

      // Arched conservatory glass ribs
      ctx.strokeStyle = 'rgba(158, 194, 176, 0.08)'
      ctx.lineWidth = 1.2
      for (let i = 1; i <= 4; i++) {
        const gx = (w / 5) * i
        ctx.beginPath()
        ctx.moveTo(gx, 0)
        ctx.lineTo(gx, h * 0.8)
        ctx.stroke()
      }
      ctx.beginPath()
      ctx.arc(w * 0.5, h * 0.42, w * 0.44, Math.PI, Math.PI * 2)
      ctx.stroke()

      // UV Grow Lamp beam if purchased in shop
      const uvLv = shop.uv_grow_lamp || 0
      if (uvLv > 0) {
        const uvGrad = ctx.createRadialGradient(
          w * 0.5,
          12,
          6,
          w * 0.5,
          h * 0.45,
          w * 0.45,
        )
        const alpha = Math.min(0.24, 0.07 + uvLv * 0.035)
        uvGrad.addColorStop(0, `rgba(201, 107, 255, ${alpha * 1.4})`)
        uvGrad.addColorStop(0.55, `rgba(192, 132, 252, ${alpha * 0.5})`)
        uvGrad.addColorStop(1, 'rgba(192, 132, 252, 0)')
        ctx.fillStyle = uvGrad
        ctx.fillRect(0, 0, w, h * 0.85)

        // Lamp hood bar
        ctx.fillStyle = '#2B223C'
        ctx.strokeStyle = '#C96BFF'
        ctx.lineWidth = 1.5
        ctx.beginPath()
        ctx.roundRect(w * 0.36, 6, w * 0.28, 8, 4)
        ctx.fill()
        ctx.stroke()
      }

      // 2. Tropism Backdrop Effects (Sunbeam / Trellis / Frost / Monsoon)
      if (tropism === 'phototropism') {
        const beamGrad = ctx.createLinearGradient(w * 0.92, 0, w * 0.28, h * 0.88)
        beamGrad.addColorStop(0, 'rgba(250, 204, 21, 0.28)')
        beamGrad.addColorStop(0.55, 'rgba(250, 204, 21, 0.11)')
        beamGrad.addColorStop(1, 'rgba(250, 204, 21, 0)')
        ctx.fillStyle = beamGrad
        ctx.beginPath()
        ctx.moveTo(w * 0.72, 0)
        ctx.lineTo(w, 0)
        ctx.lineTo(w * 0.74, h * 0.86)
        ctx.lineTo(w * 0.24, h * 0.86)
        ctx.closePath()
        ctx.fill()

        // Glowing sun orb corner
        const sunOrb = ctx.createRadialGradient(w * 0.88, 28, 4, w * 0.88, 28, 48)
        sunOrb.addColorStop(0, 'rgba(254, 240, 138, 0.9)')
        sunOrb.addColorStop(1, 'rgba(250, 204, 21, 0)')
        ctx.fillStyle = sunOrb
        ctx.beginPath()
        ctx.arc(w * 0.88, 28, 48, 0, Math.PI * 2)
        ctx.fill()
      } else if (tropism === 'thigmotropism') {
        // Wooden conservatory trellis behind plant
        ctx.save()
        ctx.strokeStyle = 'rgba(214, 169, 114, 0.22)'
        ctx.lineWidth = 2
        const tx0 = w * 0.31
        const tx1 = w * 0.69
        const ty0 = h * 0.17
        const ty1 = h * 0.74
        for (let i = 0; i <= 4; i++) {
          const x = tx0 + ((tx1 - tx0) * i) / 4
          ctx.beginPath()
          ctx.moveTo(x, ty0)
          ctx.lineTo(x, ty1)
          ctx.stroke()
        }
        for (let j = 0; j <= 4; j++) {
          const y = ty0 + ((ty1 - ty0) * j) / 4
          ctx.beginPath()
          ctx.moveTo(tx0, y)
          ctx.lineTo(tx1, y)
          ctx.stroke()
        }
        ctx.restore()
      } else if (tropism === 'thermotropism') {
        // Frost rime vignette on glass corners
        const frostGrad = ctx.createRadialGradient(
          w * 0.5,
          h * 0.5,
          w * 0.22,
          w * 0.5,
          h * 0.5,
          w * 0.68,
        )
        frostGrad.addColorStop(0, 'rgba(103, 232, 249, 0)')
        frostGrad.addColorStop(1, 'rgba(103, 232, 249, 0.16)')
        ctx.fillStyle = frostGrad
        ctx.fillRect(0, 0, w, h)
      }

      // Potting Bench Wooden Ledge
      const benchY = h * 0.82
      const benchGrad = ctx.createLinearGradient(0, benchY, 0, h)
      benchGrad.addColorStop(0, '#2A211B')
      benchGrad.addColorStop(0.18, '#1E1713')
      benchGrad.addColorStop(1, '#14100D')
      ctx.fillStyle = benchGrad
      ctx.fillRect(0, benchY, w, h - benchY)
      ctx.strokeStyle = 'rgba(236, 245, 236, 0.12)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(0, benchY)
      ctx.lineTo(w, benchY)
      ctx.stroke()

      // Smooth physics interpolation for Tropism lean & Earthquake pot tilt
      const targetLean =
        tropism === 'phototropism'
          ? 0.25
          : tropism === 'thigmotropism'
            ? 0.11 + Math.sin(t * 3.1) * 0.08
            : Math.sin(t * 1.4) * 0.025
      currentLean += (targetLean - currentLean) * Math.min(1, dt * 4.5)

      const targetPotTilt =
        tropism === 'gravitropism'
          ? -0.38 + Math.sin(t * 9.5) * 0.014
          : 0
      currentPotTilt += (targetPotTilt - currentPotTilt) * Math.min(1, dt * 5)

      if (clickSnapTimerRef.current > 0) {
        clickSnapTimerRef.current = Math.max(0, clickSnapTimerRef.current - dt)
      }

      // 3. Sol's RNG Rarity Aura Beneath & Around Plant
      const auraCfg = RARITY_COLORS[summary.highestRarity]
      const auraStrength =
        summary.filledSlots > 0
          ? RARITY_AURA_INTENSITY[summary.highestRarity]
          : 0.12
      const totalStarTiers = PART_SLOTS_ORDER.reduce(
        (acc, s) => acc + Math.max(0, (curPot.slots[s]?.tier || 1) - 1),
        0,
      )

      const potCenterX = w * 0.5
      const potRimY = benchY - 62

      if (summary.filledSlots > 0) {
        // Soft radial aura behind canopy
        const auraR = Math.min(w, h) * (0.26 + auraStrength * 0.12)
        const auraGrad = ctx.createRadialGradient(
          potCenterX,
          potRimY - 64,
          8,
          potCenterX,
          potRimY - 64,
          auraR,
        )
        auraGrad.addColorStop(0, `${auraCfg.glow}44`)
        auraGrad.addColorStop(0.55, `${auraCfg.glow}18`)
        auraGrad.addColorStop(1, `${auraCfg.glow}00`)
        ctx.fillStyle = auraGrad
        ctx.beginPath()
        ctx.arc(potCenterX, potRimY - 64, auraR, 0, Math.PI * 2)
        ctx.fill()

        // Rotating floor glyph ring on potting bench
        ctx.save()
        ctx.translate(potCenterX, benchY + 6)
        ctx.scale(1, 0.28)
        ctx.rotate(t * 0.65)
        ctx.strokeStyle = `${auraCfg.glow}88`
        ctx.lineWidth = 2
        ctx.setLineDash([10, 8])
        ctx.beginPath()
        ctx.arc(0, 0, 74 + auraStrength * 18, 0, Math.PI * 2)
        ctx.stroke()

        if (auraStrength >= 0.6 || totalStarTiers >= 2) {
          ctx.rotate(-t * 1.3)
          ctx.setLineDash([4, 10])
          ctx.strokeStyle = auraCfg.text
          ctx.beginPath()
          ctx.arc(0, 0, 94 + auraStrength * 22, 0, Math.PI * 2)
          ctx.stroke()
        }
        ctx.restore()
      }

      // 4. Planter Pot + Soil Cutaway + Root System + Assembled Plant
      ctx.save()
      ctx.translate(potCenterX, benchY)
      ctx.rotate(currentPotTilt)

      // Terracotta Pot Body
      const potTopW = 112
      const potBotW = 78
      const potH = 66

      const potGrad = ctx.createLinearGradient(-potTopW / 2, 0, potTopW / 2, 0)
      potGrad.addColorStop(0, '#8C432B')
      potGrad.addColorStop(0.45, '#BA5E3E')
      potGrad.addColorStop(1, '#6E321F')
      ctx.fillStyle = potGrad
      ctx.beginPath()
      ctx.moveTo(-potTopW / 2, -potH)
      ctx.lineTo(potTopW / 2, -potH)
      ctx.lineTo(potBotW / 2, 0)
      ctx.lineTo(-potBotW / 2, 0)
      ctx.closePath()
      ctx.fill()

      // Pot Rim Collar
      ctx.fillStyle = '#C86B49'
      ctx.beginPath()
      ctx.roundRect(-potTopW / 2 - 7, -potH - 11, potTopW + 14, 13, 5)
      ctx.fill()

      // Cutaway Botanical Glass Window on Front of Pot (shows Soil & Roots!)
      ctx.fillStyle = '#1C1410'
      ctx.strokeStyle = 'rgba(236, 245, 236, 0.25)'
      ctx.lineWidth = 1.4
      ctx.beginPath()
      ctx.roundRect(-36, -potH + 7, 72, potH - 15, 10)
      ctx.fill()
      ctx.stroke()

      // Hydrotropism or Chemotropism soil glow inside cutaway
      if (tropism === 'hydrotropism' || tropism === 'chemotropism') {
        const soilGlow = ctx.createRadialGradient(14, -22, 2, 14, -22, 32)
        soilGlow.addColorStop(
          0,
          tropism === 'hydrotropism'
            ? 'rgba(56, 189, 248, 0.45)'
            : 'rgba(192, 132, 252, 0.45)',
        )
        soilGlow.addColorStop(1, 'rgba(0,0,0,0)')
        ctx.fillStyle = soilGlow
        ctx.beginPath()
        ctx.roundRect(-35, -potH + 8, 70, potH - 17, 9)
        ctx.fill()
      }

      // Draw Equipped ROOT SYSTEM inside Cutaway Window
      const rootPart = curPot.slots.root
      if (rootPart) {
        drawRootSystem(ctx, rootPart.speciesId, rootPart.tier, potH, tropism, currentPotTilt)
      } else {
        // Dotted root placeholder hint
        ctx.strokeStyle = 'rgba(158, 194, 176, 0.2)'
        ctx.setLineDash([3, 3])
        ctx.beginPath()
        ctx.moveTo(0, -potH + 10)
        ctx.lineTo(0, -18)
        ctx.stroke()
        ctx.setLineDash([])
      }

      // CO2 Enrichment Micro-bubbles if CO2 Tank purchased
      if ((shop.co2_tank || 0) > 0) {
        ctx.fillStyle = 'rgba(226, 252, 239, 0.5)'
        for (let b = 0; b < 5; b++) {
          const bx = -38 + b * 19 + Math.sin(t * 2 + b) * 4
          const by = -potH - 14 - ((t * 22 + b * 13) % 34)
          ctx.beginPath()
          ctx.arc(bx, by, 2.2, 0, Math.PI * 2)
          ctx.fill()
        }
      }

      // 5. Draw Above-Soil Plant Parts from Soil Surface (0, -potH - 8)
      ctx.translate(0, -potH - 8)
      // Negative gravitropism: when pot tilts sideways, shoots curve back upright!
      const antiGravityCorrection = -currentPotTilt * 0.82
      const stageDef = GROWTH_STAGES[curPot.growthStageIndex] ?? GROWTH_STAGES[0]
      const scale = stageDef.visualScale

      ctx.scale(scale, scale)

      if (summary.filledSlots === 0) {
        // Waiting glowing seed blueprint silhouette
        const pulse = 0.55 + Math.sin(t * 3) * 0.25
        ctx.fillStyle = `rgba(60, 242, 129, ${pulse * 0.35})`
        ctx.beginPath()
        ctx.arc(0, -12, 14, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = '#86EFAC'
        ctx.beginPath()
        ctx.ellipse(0, -10, 7, 10, -0.2, 0, Math.PI * 2)
        ctx.fill()
      } else {
        drawAboveGroundPlant(
          ctx,
          curPot,
          t,
          currentLean + antiGravityCorrection,
          tropism,
          clickSnapTimerRef.current,
          summary.cuticleShieldPercent,
        )
      }

      ctx.restore() // end pot transform

      // 6. Foreground Weather Particles
      updateAndDrawWeatherParticles(ctx, particles, w, h, dt, t, tropism)

      // Orbiting Fusion Star Motes around Canopy
      if (totalStarTiers > 0) {
        const starCount = Math.min(10, totalStarTiers)
        for (let s = 0; s < starCount; s++) {
          const angle = t * 1.15 + (s * Math.PI * 2) / starCount
          const sx = potCenterX + Math.cos(angle) * 76
          const sy = potRimY - 72 + Math.sin(angle * 1.5) * 26
          ctx.fillStyle = '#FFC845'
          drawFourPointStar(ctx, sx, sy, 4.8)
        }
      }

      // Click Ripple Ring
      if (clickRippleRef.current) {
        clickRippleRef.current.age += dt
        const rAge = clickRippleRef.current.age
        if (rAge > 0.55) {
          clickRippleRef.current = null
        } else {
          ctx.strokeStyle = summary.hasFlytrap
            ? `rgba(251, 113, 133, ${1 - rAge / 0.55})`
            : `rgba(60, 242, 129, ${1 - rAge / 0.55})`
          ctx.lineWidth = 2.2
          ctx.beginPath()
          ctx.arc(
            clickRippleRef.current.x * w,
            clickRippleRef.current.y * h,
            10 + rAge * 72,
            0,
            Math.PI * 2,
          )
          ctx.stroke()
        }
      }

      // 7. Floating Glucose (+GP) & Upgrade Popups
      ctx.textAlign = 'center'
      const activePopups = popupsRef.current
      for (let i = activePopups.length - 1; i >= 0; i--) {
        const p = activePopups[i]
        p.age += dt
        p.y -= p.vy * dt
        if (p.age >= p.maxAge) {
          activePopups.splice(i, 1)
          continue
        }
        const progress = p.age / p.maxAge
        const alpha = progress < 0.2 ? progress / 0.2 : 1 - (progress - 0.2) / 0.8
        const px = p.x * w
        const py = p.y * h

        ctx.save()
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha))
        ctx.font =
          p.kind === 'burst' || p.kind === 'upgrade'
            ? '800 14px "Nunito Variable", sans-serif'
            : '700 12.5px "Nunito Variable", sans-serif'
        ctx.fillStyle = 'rgba(9, 20, 16, 0.78)'
        const metrics = ctx.measureText(p.text)
        const pillW = metrics.width + 16
        ctx.beginPath()
        ctx.roundRect(px - pillW / 2, py - 12, pillW, 21, 999)
        ctx.fill()

        ctx.strokeStyle = p.color
        ctx.lineWidth = 1.1
        ctx.stroke()

        ctx.fillStyle = p.color
        ctx.fillText(p.text, px, py + 3)
        ctx.restore()
      }

      // Subtle bottom-left status caption inside terrarium
      ctx.textAlign = 'left'
      ctx.font = '600 11.5px "Nunito Variable", sans-serif'
      if (!summary.isComplete) {
        ctx.fillStyle = 'rgba(236, 245, 236, 0.72)'
        ctx.fillText(
          `Blueprint: ${summary.filledSlots}/7 parts equipped — fill all 7 to start Photosynthesis`,
          14,
          h - 11,
        )
      } else {
        const tropDef = TROPISM_DEFINITIONS[tropism]
        ctx.fillStyle = '#3CF281'
        ctx.fillText(
          summary.hasFlytrap
            ? `Live Photosynthesis • Click plant to trigger Venus Flytrap Snap Burst! (${tropDef.name})`
            : `Live Photosynthesis: Light + H₂O + CO₂ → Glucose (Tap plant for dew bonus)`,
          14,
          h - 11,
        )
      }

      ctx.restore()
      rafId = window.requestAnimationFrame(renderFrame)
    }

    rafId = window.requestAnimationFrame(renderFrame)
    return () => {
      window.cancelAnimationFrame(rafId)
      observer.disconnect()
    }
  }, [])

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const normX = (e.clientX - rect.left) / rect.width
    const normY = (e.clientY - rect.top) / rect.height
    clickSnapTimerRef.current = 0.35
    clickRippleRef.current = { x: normX, y: normY, age: 0 }
    gameStore.handlePlantCanvasClick(normX, normY)
  }

  return (
    <canvas
      ref={canvasRef}
      onClick={handleClick}
      aria-label="Interactive conservatory plant terrarium"
      className="h-full w-full cursor-pointer select-none rounded-2xl border border-[#2D4B3E] bg-[#0F1D18] shadow-inner"
    />
  )
})

function drawRootSystem(
  ctx: CanvasRenderingContext2D,
  speciesId: SpeciesId,
  tier: number,
  potH: number,
  tropism: TropismId,
  potTilt: number,
) {
  const sp = SPECIES_MAP[speciesId]
  ctx.save()
  ctx.translate(0, -potH + 9)
  // Positive gravitropism: roots bend downward toward gravity when pot tilts; hydrotropism bends right toward water
  const rootSteer =
    tropism === 'hydrotropism' ? 10 : tropism === 'gravitropism' ? -potTilt * 28 : 0

  ctx.strokeStyle = sp.primaryColor
  ctx.shadowColor = sp.auraColor
  ctx.shadowBlur = tier > 1 ? 4 + tier * 2 : 0
  ctx.lineCap = 'round'

  if (speciesId === 'cushion_moss') {
    // Velvet shallow rhizoid mat (no deep vascular taproot)
    ctx.lineWidth = 1.4
    for (let i = -4; i <= 4; i++) {
      ctx.beginPath()
      ctx.moveTo(i * 5, 0)
      ctx.quadraticCurveTo(i * 6 + rootSteer * 0.3, 10, i * 5.5, 16)
      ctx.stroke()
    }
  } else if (
    speciesId === 'sunflower' ||
    speciesId === 'sweet_pea' ||
    speciesId === 'giant_sequoia' ||
    speciesId === 'bonsai_pine'
  ) {
    // Deep taproot / woody buttress + lateral roots
    ctx.lineWidth = speciesId === 'giant_sequoia' ? 4.2 : 2.8
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.quadraticCurveTo(rootSteer * 0.5, 20, rootSteer, 40)
    ctx.stroke()

    ctx.lineWidth = 1.5
    for (let j = 1; j <= 4; j++) {
      const y = j * 8
      const dir = j % 2 === 0 ? 1 : -1
      ctx.beginPath()
      ctx.moveTo(rootSteer * (j / 5), y)
      ctx.quadraticCurveTo(dir * 16 + rootSteer * 0.5, y + 5, dir * 24, y + 11)
      ctx.stroke()
    }
  } else {
    // Fibrous monocot / stolon / aerial root web
    ctx.lineWidth = 1.8
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.bezierCurveTo(
        i * 7,
        12,
        i * 9 + rootSteer * 0.6,
        26,
        i * 8 + rootSteer,
        38,
      )
      ctx.stroke()
    }
  }
  ctx.restore()
}

function drawAboveGroundPlant(
  ctx: CanvasRenderingContext2D,
  pot: PlanterPotState,
  t: number,
  leanRad: number,
  tropism: TropismId,
  snapTimer: number,
  cuticleShieldPercent: number,
) {
  const stemPart = pot.slots.stem
  const cellWallPart = pot.slots.cellWall
  const petiolePart = pot.slots.petiole
  const leafPart = pot.slots.leaf
  const chloroplastPart = pot.slots.chloroplast
  const cuticlePart = pot.slots.cuticle

  const stemSp = stemPart ? SPECIES_MAP[stemPart.speciesId] : null
  const leafSp = leafPart ? SPECIES_MAP[leafPart.speciesId] : null

  const stemHeight = 118 + pot.growthStageIndex * 11
  const tipX = Math.sin(leanRad) * stemHeight
  const tipY = -Math.cos(leanRad) * stemHeight
  const ctrlX = tipX * 0.42
  const ctrlY = tipY * 0.55

  // Cuticle Protective Shimmer Halo if equipped
  if (cuticlePart) {
    const cutSp = SPECIES_MAP[cuticlePart.speciesId]
    ctx.save()
    ctx.strokeStyle =
      tropism === 'thermotropism'
        ? cuticleShieldPercent >= 80
          ? 'rgba(103, 232, 249, 0.78)'
          : 'rgba(251, 191, 36, 0.65)'
        : `${cutSp.auraColor}55`
    ctx.lineWidth = 2 + (cuticlePart.tier - 1) * 0.9
    ctx.setLineDash([6, 4])
    ctx.beginPath()
    ctx.ellipse(tipX * 0.55, tipY * 0.62, 64, stemHeight * 0.62, leanRad * 0.4, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
  }

  // STEM (or ghost blueprint axis if unequipped)
  ctx.save()
  ctx.lineCap = 'round'
  if (stemPart && stemSp) {
    const isWoody =
      stemPart.speciesId === 'bonsai_pine' ||
      stemPart.speciesId === 'giant_sequoia'
    const baseWidth =
      stemPart.speciesId === 'giant_sequoia'
        ? 14
        : isWoody
          ? 10
          : stemPart.speciesId === 'bamboo'
            ? 8.5
            : 6.5

    ctx.strokeStyle = isWoody ? '#8B4A2B' : stemSp.primaryColor
    ctx.lineWidth = baseWidth
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY)
    ctx.stroke()

    // Bamboo ringed culm nodes
    if (stemPart.speciesId === 'bamboo') {
      ctx.strokeStyle = '#ECFCCB'
      ctx.lineWidth = 2.2
      for (const u of [0.28, 0.56, 0.82]) {
        const nx = sampleQuad(0, ctrlX, tipX, u)
        const ny = sampleQuad(0, ctrlY, tipY, u)
        ctx.beginPath()
        ctx.moveTo(nx - 6, ny)
        ctx.lineTo(nx + 6, ny)
        ctx.stroke()
      }
    }
  } else {
    ctx.strokeStyle = 'rgba(158, 194, 176, 0.25)'
    ctx.lineWidth = 3
    ctx.setLineDash([4, 4])
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY)
    ctx.stroke()
    ctx.setLineDash([])
  }

  // CELL WALL crisp turgor highlight spine along stem
  if (cellWallPart) {
    const cwSp = SPECIES_MAP[cellWallPart.speciesId]
    ctx.strokeStyle = cwSp.auraColor
    ctx.lineWidth = 1.6
    ctx.beginPath()
    ctx.moveTo(0, -2)
    ctx.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY)
    ctx.stroke()
  }
  ctx.restore()

  // Lush soil surface moss/humus cushion at base of stem
  ctx.fillStyle = '#2B5B3F'
  ctx.beginPath()
  ctx.ellipse(0, 1, 32, 6, 0, Math.PI, Math.PI * 2)
  ctx.fill()

  // Nodes along stem for Petioles & Leaves (paired opposite or rich alternate canopy)
  const nodeFractions =
    pot.growthStageIndex >= 2
      ? [0.28, 0.48, 0.68, 0.86, 1.0]
      : [0.34, 0.62, 0.86, 1.0]

  nodeFractions.forEach((u, idx) => {
    const nx = sampleQuad(0, ctrlX, tipX, u)
    const ny = sampleQuad(0, ctrlY, tipY, u)
    const isApex = u === 1.0
    const sides = isApex ? [1] : idx % 2 === 0 ? [-1, 1] : [idx % 4 === 1 ? 1 : -1]

    for (const side of sides) {
      const sway = Math.sin(t * 2.4 + idx + side) * 2.6
      const branchLen = isApex ? 14 : 24 - idx * 1.5
      const bx = nx + (isApex ? leanRad * 10 : side * branchLen)
      const by = ny - (isApex ? 16 : 8) + sway

      // PETIOLE stalk / coiling tendril
      if (petiolePart) {
        const petSp = SPECIES_MAP[petiolePart.speciesId]
        ctx.strokeStyle = petSp.secondaryColor
        ctx.lineWidth = 2.5
        ctx.beginPath()
        ctx.moveTo(nx, ny)
        ctx.quadraticCurveTo((nx + bx) / 2, ny - 6, bx, by)
        ctx.stroke()

        // Sweet Pea coiling tendril curl!
        if (petiolePart.speciesId === 'sweet_pea' && !isApex) {
          ctx.strokeStyle = '#FDA4AF'
          ctx.lineWidth = 1.4
          ctx.beginPath()
          ctx.arc(bx + side * 7, by - 5, 5, 0, Math.PI * 2.6)
          ctx.stroke()
        }
      }

      // LEAF blade morphology per species
      if (leafPart && leafSp) {
        drawSpeciesLeafAtNode(
          ctx,
          leafPart.speciesId,
          bx,
          by,
          side,
          isApex,
          snapTimer,
          chloroplastPart !== null,
          t,
        )
      }

      // CHLOROPLAST glowing photosynthetic plastids inside leaves
      if (chloroplastPart) {
        const chSp = SPECIES_MAP[chloroplastPart.speciesId]
        const glowPulse = 0.68 + Math.sin(t * 4.5 + idx + side) * 0.32
        ctx.save()
        ctx.fillStyle = chSp.auraColor
        ctx.shadowColor = chSp.auraColor
        ctx.shadowBlur = 6
        ctx.globalAlpha = glowPulse
        ctx.beginPath()
        ctx.arc(bx + (isApex ? 0 : side * 10), by - 2, 3.6, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      }
    }
  })

  // BLOOMING / ANCIENT Crown Feature (Flowers, Cones, or Sporangia!)
  const dominantSpecies =
    leafPart?.speciesId || stemPart?.speciesId || chloroplastPart?.speciesId
  if (
    dominantSpecies &&
    (pot.growthStageIndex >= 3 ||
      dominantSpecies === 'sunflower' ||
      dominantSpecies === 'moth_orchid')
  ) {
    drawApexBloomOrCone(ctx, dominantSpecies, tipX, tipY - 16, t, pot.growthStageIndex)
  }
}

function drawSpeciesLeafAtNode(
  ctx: CanvasRenderingContext2D,
  speciesId: SpeciesId,
  x: number,
  y: number,
  side: number,
  isApex: boolean,
  snapTimer: number,
  hasChloroplast: boolean,
  t: number,
) {
  const sp = SPECIES_MAP[speciesId]
  ctx.save()
  ctx.translate(x, y)
  const baseAngle = isApex ? -Math.PI / 2 : side > 0 ? -0.35 : Math.PI + 0.35
  ctx.rotate(baseAngle)

  if (speciesId === 'venus_flytrap') {
    // Hinged Dionaea jaw trap that snaps shut on click!
    const jawOpen = snapTimer > 0 ? 0.08 : 0.55 + Math.sin(t * 2) * 0.06
    ctx.fillStyle = '#84CC16'
    ctx.strokeStyle = '#F43F5E'
    ctx.lineWidth = 1.6
    // Upper & lower lobe
    for (const dir of [-1, 1]) {
      ctx.save()
      ctx.rotate(dir * jawOpen * 0.5)
      ctx.beginPath()
      ctx.ellipse(12, 0, 13, 7, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      // Cilia teeth
      for (let tooth = 4; tooth <= 20; tooth += 4) {
        ctx.beginPath()
        ctx.moveTo(tooth, dir * 6)
        ctx.lineTo(tooth + 1.5, dir * 10)
        ctx.stroke()
      }
      ctx.restore()
    }
  } else if (speciesId === 'bamboo') {
    // Slender lance leaf with parallel veins
    ctx.fillStyle = sp.primaryColor
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.quadraticCurveTo(16, -6, 32, 0)
    ctx.quadraticCurveTo(16, 6, 0, 0)
    ctx.fill()
  } else if (speciesId === 'boston_fern') {
    // Feathered pinnate frond
    ctx.strokeStyle = sp.primaryColor
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(28, 0)
    ctx.stroke()
    ctx.fillStyle = sp.primaryColor
    for (let p = 4; p <= 24; p += 5) {
      ctx.beginPath()
      ctx.ellipse(p, -4.5, 4, 2.2, -0.3, 0, Math.PI * 2)
      ctx.ellipse(p, 4.5, 4, 2.2, 0.3, 0, Math.PI * 2)
      ctx.fill()
    }
  } else if (speciesId === 'bonsai_pine' || speciesId === 'giant_sequoia') {
    // Cloud pad / awl canopy cluster
    ctx.fillStyle = speciesId === 'giant_sequoia' ? '#22C55E' : '#14B8A6'
    ctx.beginPath()
    ctx.arc(12, 0, 11, Math.PI, 0)
    ctx.arc(20, 2, 8, Math.PI, 0)
    ctx.arc(5, 2, 8, Math.PI, 0)
    ctx.closePath()
    ctx.fill()
  } else {
    // Lush botanical teardrop / heart pad
    ctx.fillStyle = hasChloroplast ? sp.primaryColor : `${sp.primaryColor}CC`
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.bezierCurveTo(9, -11, 22, -9, 26, 0)
    ctx.bezierCurveTo(22, 9, 9, 11, 0, 0)
    ctx.fill()
    // Midrib vein
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(2, 0)
    ctx.lineTo(21, 0)
    ctx.stroke()
  }
  ctx.restore()
}

function drawApexBloomOrCone(
  ctx: CanvasRenderingContext2D,
  speciesId: SpeciesId,
  x: number,
  y: number,
  t: number,
  stageIndex: number,
) {
  ctx.save()
  ctx.translate(x, y)

  if (speciesId === 'sunflower') {
    // Golden heliotrope ray petals + dark seed disc
    const petals = 12
    ctx.fillStyle = '#FACC15'
    for (let i = 0; i < petals; i++) {
      ctx.save()
      ctx.rotate((i * Math.PI * 2) / petals + Math.sin(t) * 0.05)
      ctx.beginPath()
      ctx.ellipse(13, 0, 7, 3.2, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
    ctx.fillStyle = '#451A03'
    ctx.beginPath()
    ctx.arc(0, 0, 7.5, 0, Math.PI * 2)
    ctx.fill()
  } else if (speciesId === 'moth_orchid' || speciesId === 'sweet_pea') {
    // Luminous orchid / sweet pea petals
    ctx.fillStyle = speciesId === 'moth_orchid' ? '#E879F9' : '#FB7185'
    for (let i = 0; i < 5; i++) {
      ctx.save()
      ctx.rotate((i * Math.PI * 2) / 5 - Math.PI / 2)
      ctx.beginPath()
      ctx.ellipse(9, 0, 7, 4.5, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
    ctx.fillStyle = '#FEF08A'
    ctx.beginPath()
    ctx.arc(0, 0, 3.5, 0, Math.PI * 2)
    ctx.fill()
  } else if (speciesId === 'bonsai_pine' || speciesId === 'giant_sequoia') {
    // Gymnosperm woody seed cone!
    ctx.fillStyle = '#B45309'
    ctx.strokeStyle = '#FDE68A'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.ellipse(0, 2, 6, 9, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  } else if (stageIndex >= 3) {
    // Spore capsule / glowing crown blossom
    const sp = SPECIES_MAP[speciesId]
    ctx.fillStyle = sp.auraColor
    drawFourPointStar(ctx, 0, 0, 8)
  }

  ctx.restore()
}

function updateAndDrawWeatherParticles(
  ctx: CanvasRenderingContext2D,
  particles: WeatherParticle[],
  w: number,
  h: number,
  dt: number,
  t: number,
  tropism: TropismId,
) {
  for (const p of particles) {
    if (tropism === 'hydrotropism') {
      // Slanted monsoon raindrops
      p.x -= 0.14 * dt
      p.y += (0.68 + p.vy) * dt
      if (p.y > 0.84) {
        p.y = -0.05
        p.x = Math.random() * 1.15
      }
      ctx.strokeStyle = `rgba(56, 189, 248, ${p.alpha * 0.7})`
      ctx.lineWidth = 1.3
      ctx.beginPath()
      ctx.moveTo(p.x * w, p.y * h)
      ctx.lineTo(p.x * w - 4, p.y * h + 11)
      ctx.stroke()
    } else if (tropism === 'thigmotropism') {
      // Horizontal wind gusts & drifting leaves
      p.x += (0.45 + p.vy) * dt
      p.y += Math.sin(t * 3 + p.phase) * 0.04 * dt
      if (p.x > 1.05) {
        p.x = -0.05
        p.y = 0.1 + Math.random() * 0.68
      }
      ctx.strokeStyle = `rgba(251, 113, 133, ${p.alpha * 0.48})`
      ctx.lineWidth = 1.4
      ctx.beginPath()
      ctx.moveTo(p.x * w, p.y * h)
      ctx.quadraticCurveTo(p.x * w + 12, p.y * h - 3, p.x * w + 24, p.y * h)
      ctx.stroke()
    } else if (tropism === 'thermotropism') {
      // Drifting frost crystals
      p.y += 0.14 * dt
      p.x += Math.sin(t * 1.6 + p.phase) * 0.03 * dt
      if (p.y > 0.85) {
        p.y = -0.04
        p.x = Math.random()
      }
      ctx.fillStyle = `rgba(165, 243, 252, ${p.alpha * 0.85})`
      ctx.beginPath()
      ctx.arc(p.x * w, p.y * h, p.size * 0.75, 0, Math.PI * 2)
      ctx.fill()
    } else if (tropism === 'chemotropism') {
      // Rising mineral surge motes from soil
      p.y -= 0.16 * dt
      p.x += Math.sin(t * 2.2 + p.phase) * 0.03 * dt
      if (p.y < 0.08) {
        p.y = 0.82
        p.x = 0.25 + Math.random() * 0.5
      }
      ctx.fillStyle = `rgba(216, 180, 254, ${p.alpha * 0.8})`
      ctx.beginPath()
      ctx.arc(p.x * w, p.y * h, p.size * 0.8, 0, Math.PI * 2)
      ctx.fill()
    } else {
      // Phototropism sun-motes / Gravitropism dust motes
      p.y -= 0.04 * dt
      p.x += Math.sin(t + p.phase) * 0.02 * dt
      if (p.y < 0.05) {
        p.y = 0.82
        p.x = Math.random()
      }
      ctx.fillStyle =
        tropism === 'phototropism'
          ? `rgba(253, 224, 71, ${p.alpha * 0.6})`
          : `rgba(251, 146, 60, ${p.alpha * 0.5})`
      ctx.beginPath()
      ctx.arc(p.x * w, p.y * h, p.size * 0.65, 0, Math.PI * 2)
      ctx.fill()
    }
  }
}

function sampleQuad(p0: number, p1: number, p2: number, t: number): number {
  const mt = 1 - t
  return mt * mt * p0 + 2 * mt * t * p1 + t * t * p2
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
) {
  ctx.beginPath()
  ctx.moveTo(x, y - r)
  ctx.quadraticCurveTo(x, y, x + r, y)
  ctx.quadraticCurveTo(x, y, x, y + r)
  ctx.quadraticCurveTo(x, y, x - r, y)
  ctx.quadraticCurveTo(x, y, x, y - r)
  ctx.closePath()
  ctx.fill()
}
