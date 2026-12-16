# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
- **Primary today (confirmed Dec 14, 2026): international students on F-1/J-1** in the US, starting with the Atlanta school areas: arriving, settling in, and handling OPT/CPT, housing, events and people. Ask Caravan (caravan-next) is built for them first.
- **Goal:** widen to all immigrants, as below. The pivot is the direction, not today's content.
- **Immigrants across the US (Nov 13, 2026 pivot):** people of every culture who moved to the US — e.g. from India, Mexico and other Hispanic countries, Lebanon, Pakistan, Bangladesh — living anywhere in the country. Students on F-1/J-1 are one group among many.
- **Supporters:** people evaluating whether to back the startup (investors, partners, early members).

## Product Purpose
Caravan connects immigrants across the US: meet people from your own culture and from other cultures, find cultural events near the city you choose (organized by culture), find jobs that sponsor visas, buy and sell with neighbours, and find food and nightlife that tastes like home. Success: a newcomer feels at home faster and crosses into other cultures, not just their own.

## Positioning
Built around where you're from and where you live now. Events are organized by culture, jobs only list visa-sponsoring employers (posting language or H-1B filing records), and community features are limited to verified members.

## Capabilities and Constraints
- **Where the product is heading (confirmed Dec 14, 2026):** the Ask Caravan app (`caravan-next`, live at `/next/chat` on caravan.rajsureka03.workers.dev). The user asks the AI, and places, events, feed, marketplace, people, the arrival checklist, live hubs and circles open as answers inside the chat. Since Dec 16, 2026 the chat also has a small tab bar: Feed, Discover, Options, Yours. People, listings, places and hubs there are labelled samples. prototype-v2 is the current pitch and demo and is expected to be replaced.
In the live app today (being re-scoped for the pivot):
- **People / connections:** member cards with match reasons, connect requests, messages, 1:1 calls between connected members, meetup planning (currently hidden; returning for the pivot).
- **Events:** listings from university calendars, student orgs, Eventbrite and Meetup in ~50 US school areas, with culture/community matching, RSVP with "going" counts and calendar add, and member-posted events that only appear after Caravan team approval.
- **Sponsored jobs:** visa-sponsoring postings (H-1B filing evidence), simple list, application tracker with reminders.
- **Marketplace:** buy & sell with move-in/move-out bundles, price-drop alerts, in-app buyer–seller messaging with safety notices. Caravan never collects payment details.
- **Food & nightlife:** member reviews of restaurants, cafés, bars, clubs, dessert spots and international groceries, plus deals (student-ID discounts, Caravan codes, bar and club deals, 21+).
- Live now (Dec 2026, prototype-v2 on caravan.rajsureka03.workers.dev): Ask Caravan AI with / sections (Feed, Events, Jobs, Market, Food, People, Connection), Messages, Passport, notifications and connection requests, Post and Sell.
- **Options (Dec 16, 2026, both apps):** a side-by-side comparison of essentials for newcomers: Housing, Banking, Phone Plans, Insurance (more categories only when they have listings). Every listing shows the same four sections in the same order: Cost & fees, Eligibility (SSN / ITIN, credit history, guarantor, visa notes), Documents, Student reviews; missing values read "Not listed". Filters: budget, No SSN, ITIN OK, No guarantor, search; compare up to 3. Providers today are fictional and labelled Sample.
- **Discover (Dec 16, 2026, both apps):** personalised from the member's profile (arrival stage, home country, city, interests, budget, move-in month): For your stage, Events for you, Groups for you, Walked a similar path (current students and alumni). Each pick states one reason; missing profile details give one nudge, never a block.
- **Phone tab bar (prototype-v2):** Home · Discover · Chat · Options · Yours (Yours = profile). Feed and Ask are unchanged.
- **Data:** Options and Discover read Supabase `options_catalog()` / `discover_catalog()` (applied Dec 16, 2026); member reviews go to team review first.
- Removed for now: Subleases, Academics, Threads, Map.
- Event coverage today is school-area based; nationwide city coverage is a goal, not a current claim.

## Brand Commitments
- Name: Caravan. Visual system **for prototype-v2 only**: `prototype-v2/DESIGN.md` ("Navy", locked Dec 13, 2026), enforced in `prototype-v2/redesign/~system.css`; no gradients, glows, bounce easing or emoji decoration. caravan-next is not bound by it and follows its own design record (confirmed Dec 14, 2026). The root `design.md` (Forest) describes only the old live site.
- Mascots are original drawings, not official school marks; do not imply school endorsement.
- Approved claims: events around about 50 US school areas today; community features limited to verified members; Caravan is an independent project, not endorsed by the universities or organizations it lists.
- Not approved: "free for students" or any pricing, user counts, partnerships, testimonials.

## Evidence on Hand
- Working app: https://caravan.rajsureka03.workers.dev (main site; /next/chat = the Ask Caravan app). The older https://caravan-preview.rajsureka03.workers.dev remains the showcase log-in target.
- Real school data in `kb/` and `caravan-school.js`; product UI to depict in demos.
- No testimonials, press, metrics or partner logos exist. Do not fabricate them.
- Contact email for "Get involved": not decided; use a clearly marked placeholder.

## Product Principles
1. Every answer traces to a source the member can check.
2. Safety before reach: verified students, consent before calls and meetups.
3. Show what exists; never claim what doesn't.
4. Help members decide; never decide for them. Comparisons are ordered by cost to the member, a commercial relationship never raises a listing, and every listing says plainly whether Caravan is paid by the provider.
