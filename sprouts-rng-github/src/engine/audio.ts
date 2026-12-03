import type { RarityTier } from '../types/game'

class BotanicalAudioEngine {
  private ctx: AudioContext | null = null
  private muted = false

  setMuted(muted: boolean) {
    this.muted = muted
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext
      if (AudioCtx) {
        this.ctx = new AudioCtx()
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {})
    }
    return this.ctx
  }

  playSpinTick(progress01: number) {
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(260 + progress01 * 280, now)
    gain.gain.setValueAtTime(0.035, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.05)
  }

  playReveal(rarity: RarityTier) {
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime

    const notesByRarity: Record<RarityTier, number[]> = {
      Common: [392, 493.88],
      Uncommon: [440, 554.37, 659.25],
      Rare: [523.25, 659.25, 783.99, 1046.5],
      Epic: [440, 554.37, 659.25, 880, 1108.73],
      Legendary: [523.25, 659.25, 783.99, 987.77, 1318.51],
      Mythic: [261.63, 392, 523.25, 659.25, 783.99, 1046.5, 1567.98],
    }

    const notes = notesByRarity[rarity]
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = rarity === 'Mythic' || rarity === 'Legendary' ? 'sine' : 'triangle'
      const start = now + idx * 0.055
      osc.frequency.setValueAtTime(freq, start)
      gain.gain.setValueAtTime(0.055, start)
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.32)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(start)
      osc.stop(start + 0.34)
    })
  }

  playUpgradeOrFuse() {
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime
    ;[587.33, 880, 1174.66].forEach((freq, i) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      const start = now + i * 0.045
      osc.frequency.setValueAtTime(freq, start)
      gain.gain.setValueAtTime(0.045, start)
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.18)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(start)
      osc.stop(start + 0.2)
    })
  }

  playPlantTap(isFlytrap: boolean) {
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = isFlytrap ? 'sawtooth' : 'sine'
    osc.frequency.setValueAtTime(isFlytrap ? 320 : 640, now)
    osc.frequency.exponentialRampToValueAtTime(isFlytrap ? 110 : 880, now + 0.09)
    gain.gain.setValueAtTime(0.04, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.11)
  }
}

export const botanicalAudio = new BotanicalAudioEngine()
