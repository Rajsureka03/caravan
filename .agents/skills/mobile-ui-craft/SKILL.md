---
name: mobile-ui-craft
description: Enforces clean, native-feeling, condensed mobile UI design and eliminates generic AI aesthetics. Trigger whenever creating, refactoring, or auditing frontend components, layouts, or mobile views.
---

# Mobile UI & Anti-Slop Standards

## 1. Visual Restraint & Official Polish
- **Ban AI Tropes:** Never use purple/pink SaaS gradients, glowing drop shadows, emojis as icons, 3-column feature grids, or generic placeholder illustrations.
- **Color Discipline:** Use a strict 90/9/1 ratio (90% neutral surface/background, 9% subtle borders/secondary surfaces, 1% single primary brand accent). Use hair-thin `1px` borders (`border-white/10` or `border-black/10`) instead of heavy shadows to separate cards.
- **Typography:** Enforce `tracking-tight` on headings, `tabular-nums` on all numbers/dates/metrics, and a strict maximum of 2 font weights (`font-medium` and `font-semibold`). Avoid generic `Inter` if a brand font is available.

## 2. Mobile-First Density & Condensing
- **Above-the-Fold Rule:** On a `390x844` mobile viewport, the primary action and core content must be visible without scrolling.
- **Ruthless Copy Condensing:** Cut marketing fluff and explanatory subtitles by 60%. Labels must be 1–2 words; card descriptions max 1 line (`line-clamp-1` or `line-clamp-2`). Never repeat headers inside cards.
- **Progressive Disclosure:** Hide secondary metadata, filters, and complex actions behind bottom sheets, drawers, or clean accordions rather than stacking them vertically.

## 3. Native Mobile Ergonomics & Micro-Interactions
- **Thumb-Zone Architecture:** Anchor primary navigation and primary CTAs to the bottom `80px` of the screen (`pb-safe`), never in top-right hamburgers.
- **Touch Targets:** Every interactive element must be at least `44x44px` with `8px` minimum spacing between tap targets.
- **Tactile Feedback:** Every button, tab, and list row must include crisp active press states (`active:scale-[0.98] transition-transform duration-150 ease-out`) and subtle background state shifts. No sluggish bounce animations.
