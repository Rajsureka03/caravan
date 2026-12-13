# caravan-next: Navy glass, adapted from DESIGN-apple.md (Dec 13, 2026)

Reference: `../DESIGN-apple.md` (VoltAgent awesome-design-md, Apple analysis; third-party, not affiliated with Apple) and the
Ramp analysis in the same repo (`design-md/ramp/DESIGN.md`). Caravan keeps its own Navy system (`prototype-v2/DESIGN.md`):
dark only, no white surfaces. What we took from the references, and what we didn't:

Taken
- One accent. `brand` (#93C5FD on navy) marks links, focus and the selected state; `brand-fill` (#1E3A6E) is the single primary-action fill.
- Type restraint: headings weight 600 with tight tracking (`tracking-display`, -0.022em); page titles 28px; card titles 17px; body 15px with relaxed leading; no all-caps labels.
- 8px rhythm; cards 16/20px padding; 12px gaps between cards; sections 24–32px apart.
- No decorative gradients. No shadows on cards. Floating layers (tab bar, filter bar, popovers) get one soft diffused shadow.
- Press state on every action (`whileTap` scale .98). Ramp-speed state switches (150–250ms).

Not taken
- Apple's light canvas and photography tiles (Caravan is dark navy, content-first).
- Ramp's no-pill buttons: Caravan keeps pill actions for thumb targets (44–48px).

Glass primitives (app/globals.css, @layer components)
- `.glass` cards: navy at 72%, blur-xl, 1px white/10 edge, 1px inner top highlight. `.glass-hover` brightens edge and surface on hover.
- `.glass-bar` sticky/fixed bars, `.glass-float` popovers and expanding panels.
- `.btn-primary`, `.btn-secondary`, `.field` for actions and inputs, with focus-visible rings and clear disabled states.

Motion (framer-motion, components/motion)
- `MotionProvider` wraps the app in `<MotionConfig reducedMotion="user">`.
- `hud` spring (380/30) for floating glass (More filters panel, notices, errors).
- `Stagger`/`StaggerItem` for list reveals (staggerChildren .04).
- Shared `layoutId` glides: bottom tab pill (`nav-pill`) and Ask category pills.
- Micro-reactions: chip checkmark pop, filter-count roll, RSVP label swap, onboarding step slide and progress spring.
