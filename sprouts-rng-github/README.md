# Sprout's RNG

A 2D botanical gacha & auto-photosynthesis idle web game inspired by *Sol's RNG*, teaching real plant biology, taxonomy, and tropisms through spin-to-collect assembly, automatic duplicate fusion, growth-stage evolution, and greenhouse weather events.

## Features

- **10 Real Botanical Species** across 6 rarity tiers (*Cushion Moss* `1 in 2` up to *Giant Sequoia* `1 in 2,500`), each with authentic vascular/seed classifications and passive abilities.
- **Species-Locked 7-Slot Plant Blueprint** (*Cuticle*, *Leaf*, *Chloroplast*, *Petiole*, *Cell Wall*, *Stem*, *Root System*) with **Auto-Equip** on matching rolls and **Auto-Fuse** (`Tier 1 → Tier 2...`) on duplicate pulls.
- **Auto-Photosynthesis & Growth Stages**: Assemble all 7 parts of a species to run `Light + H₂O + CO₂ → Glucose` and evolve specimens from *Sprout → Seedling → Mature → Blooming → Ancient*.
- **6 Rotating Tropism Weather Biomes**: *Phototropism*, *Hydrotropism*, *Thigmotropism*, *Gravitropism*, *Thermotropism*, and *Chemotropism* rendered live on an HTML5 Canvas terrarium.
- **Greenhouse Shop, Botany Field Guide & Auto-Save**: Unlock up to 3 simultaneous Planter Pots, upgrade luck & tick speed, browse unlocked biology notes, and persist progress automatically to `localStorage`.

## Tech Stack

- React 19 + TypeScript
- Vite 8
- Tailwind CSS v4
- Procedural HTML5 Canvas & Web Audio API (zero external image/audio assets required)

## Getting Started

```bash
npm install
npm run dev
```

## Production Build

```bash
npm run build
npm run preview
```
