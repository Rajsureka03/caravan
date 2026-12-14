# Caravan: product overview

**What it is:** a peer and local-community platform for international students settling into a new city: before they arrive, while they study, and after they graduate.
**Where it runs today:** the live app at caravan.rajsureka03.workers.dev, and the React redesign preview at caravan.rajsureka03.workers.dev/next/ (sample data).
**Updated:** December 13, 2026

---

## 1. Product and visual direction

### The idea
Moving to a new country means answering a hundred small questions at once: where to eat, what's on this weekend, who sells a cheap desk, which jobs sponsor visas, who else is from home. Caravan puts those answers in one place, ranked for the student's stage, city and interests, and lets them act on each one: RSVP, message a seller, apply, save.

### Who it's for
- **Arriving soon:** visas, housing, what to pack, who else is coming.
- **Studying now:** events, people, CPT/OPT, subleases, food near campus.
- **Early career:** OPT, H-1B sponsorship, relocation, staying connected.

### Look and feel
Caravan uses its own **Navy** system: dark navy glass, white text, one blue accent. It borrows restraint from Apple and Ramp (see `DESIGN-apple.md`) without their light canvases.

| Element | Rule |
|---|---|
| Surfaces | Canvas `#080E1E`, cards `#0F1B33`, sections `#132342`, inputs `#0D162B`. No white surfaces. |
| Glass | Cards at 72% navy with blur, a 1px white/10 edge and a 1px inner top highlight. Sticky bars and popovers get one soft shadow. Cards get none. |
| Text | Primary `#F4F4F5`, secondary `#B4BCCB`, tertiary `#8F9AB0`. Every pair passes WCAG AA on every surface. |
| Accent | One blue: `#93C5FD` for links, focus rings and selected states; `#1E3A6E` as the single primary-action fill. |
| Type | Plus Jakarta Sans. Headings weight 600 with tight tracking; page titles 28px, card titles 17px, body 15px; `tabular-nums` for prices, counts, dates and times. No all-caps labels. |
| Spacing | 8px rhythm; 12px between cards; 16–20px card padding. |
| Targets | 44px minimum everywhere, 48px on the Ask composer and live results. |
| Motion | Short and purposeful: 150–250ms state changes, a light spring for floating panels, fast staggered list reveals, a press scale on every action. All of it respects "Reduce motion". |

### Progressive disclosure
Cards stay short: a title, one line of meta, a few pills and at most one row of actions. The full record (hours, price, host, description, every action) opens in a **detail drawer**: a bottom sheet on phones, a side panel on desktop.

---

## 2. Architecture and state

### Two codebases

| | Live app (`prototype-v2`) | React redesign (`caravan-next`) |
|---|---|---|
| Stack | One HTML file (`src.html`), vanilla JS, CSS layers in `redesign/`, built by `build.py` | Next.js 14, React 18, TypeScript, Tailwind, Framer Motion; a Worker API and shared ranking package |
| Data | Real: Supabase accounts, `events.json` plus followed Eventbrite organisers, the jobs/ATS pipeline, an OpenStreetMap restaurant index with Google Places hours and ratings | Labelled sample members and seed data, run in the browser |
| Served at | `/` | `/next/` |
| Deploy | `Deploy Caravan Main Site.command` builds `caravan-site/site/` and uploads it to the Cloudflare Worker `caravan` | Built with `scripts-build-preview.sh` (`NEXT_BASE_PATH=/next`), copied in by `caravan-site/build.sh` |

### Shared state, so screens stay in sync
- **One active entry per view.** Typing ranks categories live (debounced about 180ms; a newer keystroke cancels the older search). Enter commits and replaces the previous answer instead of stacking.
- **Saves, RSVPs and joins** update the card's own state immediately and are sent to the API. The same record shows the same state wherever it appears.
- **Filters live in the URL** (React app), so a filtered view can be shared and the back button works.
- **Messages:** starting a conversation from a listing, event host or profile opens that thread in Messages.
- **Feedback:** short status messages ("Saved", "You're going. It's in your plans.") confirm actions. Errors always say what happened and offer a retry.

### Empty, loading and error states
| State | Pattern |
|---|---|
| Loading | Skeleton rows the same size as the real ones, with `aria-busy`, so nothing jumps when results land |
| Empty | One plain sentence and the action that fixes it ("Nothing here yet. Try fewer filters." with **Clear**) |
| Widened search | When few exact matches exist, Caravan says which filters it relaxed and offers **Clear filters** |
| Error | An alert with the reason and **Try again**; falls back to data already on the device when it can |

---

## 3. The eight screens

Navigation: on desktop a left sidebar with Activity, Browse and Do sections; on phones a compact header, a slide-out drawer and a bottom bar. The Ask composer is pinned to the bottom on every page.

### 1. Onboarding and welcome
**Purpose:** collect the three signals that shape everything else, in under a minute.

- **Step 1, stage:** arriving soon, studying now, or graduated/working.
- **Step 2, place:** search for a school, or pick a city if not tied to a campus. Exact location is never shown to anyone.
- **Step 3, interests:** pick 3 or more. An optional "Add context" section (holiday seasons, housing needs) is private by default.
- A progress bar and a Back button. **Show me my feed** finishes onboarding.

**Status:** built in the React app (`/next/onboarding/`). The live app signs members in with Supabase and has its own setup tour.

### 2. Home and discovery feed
**Purpose:** a ranked stream of questions, guides, posts, listings and check-ins for the student's stage, place and interests.

- A sort menu (For you, Nearby, Newest, Most trusted) and **More filters**, which shows how many filters are on.
- Quick topic chips (Housing, Subleases, OPT, H-1B, Arrival, Food, Jobs) one tap away; all topics, context lenses, life stage and distance sit behind More filters.
- Each card shows its kind, author, age and audience ("Campus only"), the title, a two- to three-line preview, topic tags and **why you're seeing this** pills.
- Actions on each card: **Save** and **Not for me**, which hides the card and tunes the feed. Reply counts appear when there are replies.

**Status:** live (Feed) and in the React app (`/next/feed/`).

### 3. Local places and food explorer
**Purpose:** find somewhere to eat or go that's open, near and affordable.

- Search by cuisine, dish, diet, city or ZIP, with live results as you type.
- Filter chips such as Halal, Vegetarian, Open now and In my city; questions narrow the results ("Any dietary needs?", "Which city?").
- Each card shows the name, cuisine, distance, address, open-now status, price, rating and diet notes.
- Actions: **Google Maps**, **Menu** when one exists, **Details** and **Ask about this**.
- The detail drawer lists kind, area, price and distance, with the same Maps and Menu actions.
- Restaurant data comes from OpenStreetMap contributors (ODbL), credited on the page. Hours and ratings come from Google Places when available.

**Status:** live (Food). A full map view with pins is not built yet; place cards link out to Google Maps.

### 4. Peer marketplace
**Purpose:** buy, sell or swap secondhand items with other students.

- **Sell something** opens the listing form: price or swap, category, condition and area.
- Each listing card shows the price or "Swap"/"Free", category, condition and area. The detail drawer adds the seller and the full description.
- **Message seller** starts or opens a thread in Messages, linked to the listing.

**Status:** live (Market, Sell something).

### 5. Events and hangouts
**Purpose:** campus, neighbourhood and city events, with time, place and cost up front.

- Questions and filters narrow the list: When (today, this weekend, next 7 or 30 days), In person or online, Free only, plus a sort.
- Each card shows how soon ("in 6d"), the date and time, venue, price and why it matched. Actions: **Event page**, **Details** and **Ask about this**.
- On phones, Details opens a bottom sheet with date and time, location with **Open in Maps**, host, spots left and RSVP status, followed by **Join**/**Leave**, **Share** and **Message host**.
- Members can post their own events (**New event**).
- Events come from `events.json` (57 cities) and the Eventbrite organisers Caravan follows.

**Status:** live (Events). The React app has RSVP and Save on event cards (`/next/events/`).

### 6. Ask Caravan AI (guided assistant)
**Purpose:** one box for any question. Caravan works out which part of the app answers it.

- **Live as you type:** a "Best match" category plus two or three others (Events, Jobs, Restaurants, Market, People, Feed), each with a count, and a short preview list for the selected one. Arrow keys move between categories; Esc clears.
- **Enter** gives the full answer in the highlighted category: a short reply, structured follow-up questions as tap-to-answer chips, then results.
- **Sections:** `/events`, `/jobs`, `/food` and others focus the answer on one area. Quick filter chips sit above the box (for example "With H-1B sponsorship", "Internships only").
- **Ask about this** on any card or drawer focuses the next question on that record.
- Each answer shows its sources ("Job postings + H-1B filings") and a "How I found these" panel. Unconfirmed prices are labelled ("Confirm prices marked Not found").
- **Jobs live here too:** roles marked "H-1B likely", OPT/CPT and sponsorship filters, **Apply**, **Details** and **Show more jobs**.

**Status:** live (Ask Caravan AI). The React app has the live-ranking stage (`/next/ask/`).

### 7. Messages and direct connect
**Purpose:** talk to sellers, hosts and people you've matched with.

- A conversation list next to the active thread, with timestamps. Enter sends.
- Threads started from a listing or event keep that context.
- Related: **Notifications** and **Connection requests** sit beside Messages in the sidebar's Activity section.
- **People** suggests students matched on hobbies, habits and languages first. Cultural context only counts when both people choose to share it. Small groups ("Sunday cricket @ Tech") can be joined or started.

**Status:** live (Messages, Notifications, Connection requests, People). The React app has People and small groups (`/next/connect/`).

### 8. Profile, saved items and settings
**Purpose:** control what others see and how Caravan behaves.

- **Profile and appearance**, and the **Passport** page.
- **Privacy:** who can see each profile detail (Everyone, My campus, My connections, Only me), location precision (neighbourhood, campus, city), whether to appear in People suggestions, per-lens switches for "Tune my feed" and "Use for matching", interest visibility, and feed sources. Each change saves on the spot and confirms with "Saved".
- **Security** and **Contacts** settings, plus **Log out**.

**Status:** live (Profile & settings, Passport, Security, Contacts). The React app has the Privacy screen (`/next/settings/privacy/`). A single "Saved" tab that collects every saved item across Feed, Events and Market is not built yet.

---

## 4. Quality bar

- **Contrast:** every text and surface pair passes WCAG AA.
- **Targets:** 44px minimum, 48px on the Ask composer and live results, with no overlaps.
- **Keyboard:** visible focus rings everywhere; arrow, Home and End keys move between category tabs; Esc closes drawers and clears the box.
- **Phones:**
  - 16px input text, so iPhones don't zoom in.
  - Safe-area padding at the top and bottom.
  - The Ask bar stays above the on-screen keyboard.
  - No sideways scrolling from 320px up.
- **Motion:** every animation respects "Reduce motion".
- **Testing:** each pass is checked with Playwright at 320, 375, 393, 412 and 1440px wide, plus a whole-app audit covering contrast, light surfaces, target sizes, overlaps, clipping, sideways scrolling and page errors.

## 5. Not built yet

- A map view with pins and a selected-place panel (today: cards with Google Maps links).
- A single **Saved** tab that collects saves from every section.
- Real accounts and data in the React app: `/next/` runs on sample data until its Worker API is connected.
