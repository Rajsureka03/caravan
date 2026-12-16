Caravan v3: Breaking Out of the "AI Wrapper" Box

Transitioning from a Chat-First Utility to a Gen-Z International Student Social & Career Hub

Part 1: Comprehensive Claude Architecture & Execution Plan

1.1 Executive Vision & Core Diagnosis

Currently, https://caravan.rajsureka03.workers.dev/next/chat/ possesses a crisp, modern aesthetic foundation, but its layout architecture—centered around a solitary chat prompt ("Ask Caravan")—communicates an AI wrapper identity. While the typography, spacing, and surface treatments are strong, Gen-Z international students do not want another sterile chatbot; they want a living, high-energy social ecosystem where community proof, peer momentum, and visa-verified career opportunities take center stage.

Our mission is to preserve 100% of the existing visual language (color tokens, typography, border radii, button states, and the core chat view at /next/chat/) while expanding the application shell to house the four core pillars from Prototype v2 (/#ask) reimagined with the tactile, social-proof-driven energy of Latent (trylatent.co) and Optml:

Events & Social Pulse Feed (/next/events) — Curated campus/city events with native 1-click RSVP, live check-ins, and a Latent-inspired social activity stream.

Visa-Verified Jobs Board (/next/jobs) — Hyper-specific roles filtered by F-1 OPT/CPT, STEM OPT, H-1B sponsorship history, and O-1 talent pathways.

Student Directory & Peer Graph (/next/people) — Optml-style social discovery for current, incoming, and prospective international students (matching by home country, university, intake term, and visa stage).

Immigration & Admissions Q&A Hub (/next/ask) — A dedicated structured Q&A and AI-assisted guidance space for F-1/H-1B/O-1 immigration and US university admissions, cleanly separated from the social/discovery feeds—plus preserving /next/chat/ untouched.

1.2 Architectural Guardrails & Locked Decisions (Non-Negotiables)

Zero Regression on /next/chat/: Do not modify, delete, or restyle any existing components, routes, or layouts inside /next/chat/. Extract existing design tokens (CSS variables, Tailwind theme extensions, font imports, surface cards, and pill badges) so all new routes inherit the exact same DNA.

Default Landing Route (/next/events): Redirect root /next traffic directly to /next/events so users immediately land on active community events and peer momentum, while keeping /next/chat/ one click away in the persistent navigation rail.

Client-Side Store + localStorage Persistence: Power all interactive states (event RSVPs, saved jobs, peer connections/waves, reactions, and Q&A posts) with a cleanly abstracted client-side store backed by localStorage so user actions survive page reloads and can seamlessly swap to Cloudflare Workers / D1 endpoints in the next milestone.

Out-of-the-Box Signed-In Preview Persona: Default the new social/career views (/next/events, /next/jobs, /next/people, /next/ask) to an authenticated international student preview persona (e.g., @rohan_m · F-1 · NYU '26) so every interactive flow works immediately without a login wall, while preserving the existing Sign in button behavior on /next/chat/.

Additive Navigation Shell: Introduce a sleek, non-intrusive persistent navigation rail (left sidebar on desktop, floating bottom dock on mobile) that wraps the app seamlessly, allowing instant switching between Events, Jobs, People, Ask Q&A, and Chat (/next/chat/).

1.3 Phased Implementation Roadmap

Phase 1: Design Token Audit, Routing & Persistent Navigation Shell

Step 1.1: Inspect caravan.rajsureka03.workers.dev/next/chat/ source styles to lock down exact hex codes, border styles (1px solid), backdrop blurs, font families, and shadow depths.

Step 1.2: Configure /next root redirect to /next/events while ensuring /next/chat/ renders its exact untouched UI inside the shared shell.

Step 1.3: Build a unified <AppShell /> layout wrapper featuring:

Desktop Left Rail (240px or collapsible 72px): Caravan brand mark, 5 primary tabs (Events, Jobs, People, Ask Hub, Caravan Chat), signed-in preview persona pill with current visa/student status badge (e.g., F-1 · Fall '26 · NYU), and an "Invite Friends" quick-trigger.

Mobile Floating Bottom Bar: Glassmorphic pill dock matching the new UI surface tokens.

Top Context Header: Dynamic route title, quick search (⌘K), and notification/activity drawer trigger.

Phase 2: Events & Social Pulse Feed (/next/events)

Latent & Optml Inspiration: Blend curated event discovery with a real-time Social Pulse Feed showing what peers are attending, studying for, or prepping for right now.

Features:

Live Pulse Strip (Top Bar): Horizontal ticker showing active student momentum (e.g., "34 students locked in for Fall '26 Visa Prep", "12 peers going to NYC Desi & Global Tech Mixer tonight").

Tailored Event Cards: Filterable by This Week, Visa Workshops, Campus Mixers, Career & Hackathons, and City Meetups.

In-Platform Registration: 1-click RSVP / Claim Spot modal/drawer with instant calendar export (.ics), ticket QR pass generation, and opt-in visibility ("Show my profile on the guest list"), persisted in localStorage.

Social Feed Stream (Latent-style cards): Compact, high-contrast activity cards displaying @handle, university tag, activity/event tag, timestamp, peer avatar stack, and lightweight Gen-Z reactions (🔥, 🫡, 🙌, Nudge).

Phase 3: Visa-Verified Jobs Board (/next/jobs)

Hyper-Specific International Filtering: Every listing is enriched with immigration intelligence rather than generic job board metadata.

Features:

Sponsorship Filter Bar: Toggle pills for H-1B Sponsor Verified, O-1 Friendly / Extraordinary Ability, F-1 OPT / STEM OPT Eligible, CPT Internships, and E-Verify Enrolled.

Company Visa Scorecard: Inline badge showing historical H-1B approval rate / LCA filings count (e.g., 98% H-1B Approval · 142 Filings) and cap-exempt status (Cap-Exempt).

Split-Pane Job Reader: Left scrollable card list + right sticky detail drawer with role breakdown, visa sponsorship specifics, alumni/peers at that company, and direct apply / referral request CTA.

Phase 4: People & Peer Discovery (/next/people)

Optml-Inspired Social Graph: Designed to solve international student isolation before and after landing in the US.

Features:

Cohort Segmentation Tabs: All Peers, Incoming (Fall '26 / Spring '27), Current Students, Alumni & Mentors, and Prospective Applicants.

Smart Icebreaker Cards: Each student card highlights:

Avatar, Name, @handle, University & Major

Origin Country Flag + Current City (e.g., 🇮🇳 Mumbai → 🇺🇸 Boston)

Status Pill (Incoming Grad, OPT Year 1, Applying Fall '27)

Shared Tags (CS, F-1 Visa, Looking for Roommates, Hackathons)

Social Actions: Connect, Wave 👋, and Invite Friend modal with personalized referral link + cohort invite cards (Optml-style invite share sheet).

Phase 5: Dedicated Immigration & Admissions Q&A (/next/ask)

Structured Knowledge + AI Synthesis: Separates structured immigration/admissions questions from casual chat so /next/chat/ stays pure while /next/ask acts as a high-trust community + AI knowledge base.

Features:

Topic Pillars: F-1 Visa & I-20, OPT / STEM OPT, H-1B Lottery & Cap-Exempt, O-1A/B Pathways, and US University Applications (SOP, LOR, GRE/TOEFL).

Ask & Browse Experience: Prominent structured question composer (allowing users to attach their visa status/degree level for accurate context), trending peer questions, verified DSO/alumni answers, and Caravan AI synthesis cards with citation pills.

Part 2: Complete Technical & Product Specification (CARAVAN_V3_SPEC.md)

# CARAVAN v3 — Product & Engineering Specification
**Version:** 3.0.0  
**Target Surface:** `https://caravan.rajsureka03.workers.dev/next/*`  
**Design Constraint:** Strict visual inheritance from `/next/chat/` without altering `/next/chat/` itself.

---

## 1. Visual & Design System Inheritance
All new views MUST reuse the exact CSS custom properties, Tailwind utility classes, typography scale, and component primitives currently deployed on `/next/chat/`:
- **Surfaces & Elevation:** Match the exact background canvas, elevated card containers, hairline borders, and glassmorphic overlays from `/next/chat/`.
- **Typography:** Maintain existing sans-serif display/body font pairings, tight tracking on headings, and tabular numerals (`tabular-nums`) for timestamps, visa stats, and RSVP counts.
- **Interactive States:** Reuse existing hover transitions, active pill states, focus rings, and primary/secondary button variants.

---

## 2. Information Architecture, Routing & Auth State

| Route | Tab Label | Icon | Core Purpose | Reference Inspiration |
| :--- | :--- | :--- | :--- | :--- |
| `/next` | *(Redirect)* | — | Immediately redirects to `/next/events` | Community-first entry |
| `/next/events` | **Events** | `CalendarSparkles` | Default landing route: tailored events, 1-click RSVP, & live social feed | `trylatent.co` + `Optml` |
| `/next/jobs` | **Jobs** | `BriefcaseCheck` | F-1, OPT, H-1B, & O-1 verified job board | Levels.fyi + MyVisaJobs |
| `/next/people` | **People** | `UsersRound` | Discover & connect with current, incoming, & prospective students | `Optml` Friend Discovery |
| `/next/ask` | **Ask Hub** | `MessageSquareQuestion` | Structured Q&A for US admissions, F-1, H-1B, & O-1 | Perplexity + Reddit Threads |
| `/next/chat/` | **Chat** | `Sparkles` | **EXISTING ROUTE — DO NOT MODIFY** | Current `/next/chat/` |

### Authentication & Preview Persona Strategy
- **New Social/Career Views (`/next/events`, `/next/jobs`, `/next/people`, `/next/ask`):** Default to a signed-in international student preview persona (`Rohan Mehta`, `@rohan_m`, `MS CS · NYU Tandon`, `F-1 · Fall '26`, `🇮🇳 Mumbai → 🇺🇸 New York`) so RSVPs, waves, connections, and Q&A posting work out of the box without login friction.
- **Existing Chat Route (`/next/chat/`):** Keep the existing `Sign in` button and header state completely untouched.

---

## 3. Detailed Feature Specifications

### 3.1 Events & Social Pulse Feed (`/next/events`)
1. **Live Momentum Banner ("Locked In / Happening Now"):**
   - Displays live counts of active international students in the user's city/university cohort.
   - Quick-join toggle: *"Check in to an event or study sprint"*.
2. **Events Discovery Grid / Stream:**
   - **Filter Chips:** `For You`, `This Weekend`, `Visa & Legal Clinics`, `Tech & Career`, `Cultural & Social`, `Virtual`.
   - **Event Card Anatomy:**
     - Cover visual / gradient badge + Date/Time pill (`FRI, SEP 26 · 7:00 PM EDT`).
     - Event Title, Host Organization (e.g., *Caravan NYC x Columbia ISSO*), Location/Virtual badge.
     - **Social Proof Stack:** Overlapping circular avatars of friends/peers attending + `"@arjun, @mei + 42 going"`.
     - **Primary CTA:** `Register (1-Click)` → transitions immediately to `Going ✓` (persisted to `localStorage`) with an expandable **Event Pass Drawer** (QR code, `.ics` download, group chat link).
3. **Latent-Inspired Social Activity Feed:**
   - Interleaved or toggleable (`All Feed` / `Events Only` / `Peer Activity`) stream.
   - Cards showcase peer milestones & check-ins:
     - *Example 1:* `@priya_s` · *NYU Tandon* — **Registered for** `Fall '26 OPT & H-1B Founder Mixer` · `12m ago`
     - *Example 2:* `@kenji_t` · *Georgia Tech* — **Locked in (2h 40m)** · `F-1 Visa Mock Interview Prep` · `34m ago`
   - Micro-interactions: One-tap emoji kudos (`🔥`, `👏`, `🗽`) and `Wave` button.

### 3.2 Visa-Verified Jobs Board (`/next/jobs`)
1. **Visa & Work Authorization Filter Bar:**
   - Multi-select filter pills:
     - `H-1B Sponsor` (Verified historical filers)
     - `O-1 Visa Friendly` (Startups/labs open to O-1A/O-1B)
     - `F-1 OPT / STEM OPT` (E-Verify employers)
     - `CPT Eligible` (Semester/Summer internships)
     - `Cap-Exempt H-1B` (Universities, non-profits, research orgs)
2. **Job Card Data Schema:**
   ```ts
   interface VisaJob {
     id: string;
     title: string;
     company: string;
     companyLogo: string;
     location: string;
     workMode: 'On-site' | 'Hybrid' | 'Remote';
     salaryRange: string;
     visaTags: Array<'H-1B' | 'O-1' | 'STEM OPT' | 'CPT' | 'Cap-Exempt'>;
     h1bApprovalRate?: number; // e.g., 97
     pastFilingsCount?: number; // e.g., 215
     peersAtCompany: Array<{ handle: string; avatar: string; school: string }>;
     postedAt: string;
   }
   ```
3. **Detail Drawer & Peer Warm Intro:**
   - Clicking a job opens a right-hand detail view displaying sponsorship track record, role requirements, saved/applied state, and a **"Peers in Network"** module showing Caravan students/alumni at that company with a `Request Intro` button.

### 3.3 People & Peer Discovery (`/next/people`)
1. **Student Persona Filters:**
   - Segment tabs: `Recommended`, `Incoming Students`, `Current Students`, `Prospective Applicants`, `Same Home Country`.
   - Faceted dropdowns: `University`, `Home Country`, `Intake Term (Fall '26, Spring '27, etc.)`, `Visa Stage`.
2. **Optml-Style Student Card:**
   - High-clarity profile card with:
     - Avatar + Online/Active status dot
     - Name, `@handle`, University & Program (`MS CS @ UT Austin`)
     - Origin → Destination badge (`🇧🇷 São Paulo → 🇺🇸 Austin`)
     - Cohort Badge (`Incoming Fall '26` / `Current F-1` / `Prospective`)
     - 2–3 Interest/Goal tags (`Housing`, `AI Research`, `Cricket`, `Startup`)
   - **Action Buttons:** `Connect` (toggles to `Requested` / `Connected`) and `Say Hi 👋` (pre-fills an icebreaker message).
3. **Invite Friends Module (Optml-Style):**
   - Prominent, sleek banner/modal allowing users to copy their personal invite link, share directly to WhatsApp/Instagram/iMessage, and track how many peers from their cohort have joined via their invite.

### 3.4 Immigration & Admissions Q&A Hub (`/next/ask`)
1. **Purpose & Separation:**
   - Dedicated structured forum + AI answer engine for high-stakes international student questions (US university applications, F-1 visa interviews, SEVIS transfers, OPT timelines, H-1B lottery, O-1 criteria).
   - Keeps `/next/chat/` completely untouched while giving users a structured, searchable Q&A experience.
2. **Core Components:**
   - **Structured Question Input:** Category selector (`US Admissions`, `F-1 & SEVIS`, `OPT / STEM OPT`, `H-1B & O-1`), user context tag (`e.g., Applying for Fall '27 MS`), and question prompt.
   - **Hybrid Answer Cards:** Combines an instant, structured **Caravan AI Breakdown** (with clear disclaimer & official USCIS/State Dept source tags) alongside **Community Peer Answers** upvoted by verified students.
   - **Trending Topic Pills:** `#F1InterviewPrep`, `#STEMOPTExtension`, `#CapExemptJobs`, `#Fall2027Admissions`, `#O1Criteria`.

---

## 4. State Management & Data Architecture (Cloudflare Workers / D1 Ready)
- **Clean Store Abstraction (`src/store/caravanStore.ts`):**
  - Encapsulate all read/write mutations (`toggleEventRsvp`, `toggleSaveJob`, `requestPeerIntro`, `togglePeerConnect`, `waveAtPeer`, `addSocialReaction`, `submitAskQuestion`, `upvoteAnswer`) behind clean async-ready repository methods.
  - Back the store with `localStorage` (`caravan_v3_state`) and rich initial seed data so all user actions persist across browser refreshes while allowing drop-in replacement with Cloudflare Workers / D1 API calls in the next phase.
- **Seed Dataset Diversity:** Include culturally diverse international student profiles (India, China, South Korea, Nigeria, Brazil, Vietnam, Canada, UK, Germany, etc.), top US universities (NYU, Columbia, Georgia Tech, UT Austin, UC Berkeley, Northeastern, Purdue, UIUC), verified H-1B/O-1 sponsors, and realistic campus/city events.
