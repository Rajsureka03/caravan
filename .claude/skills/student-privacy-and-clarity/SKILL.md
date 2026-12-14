---
name: student-privacy-and-clarity
description: Privacy, trust and plain-language rules for international students in caravan-next. Use when writing or changing any form, note field, AI prompt or answer, listing, profile field, onboarding step or user-facing copy in caravan-next/apps/web, so nothing asks for or echoes sensitive data and every word is clear to someone new to the US.
---

# Student privacy and clarity (caravan-next)

Caravan's members are often new to the country, writing in a second language and unsure who to trust. Every screen should be safe by default and easy to read.

## Never ask for or show sensitive data
- No field, prompt or AI answer asks for: Social Security numbers, passport, visa, I-20, I-94, SEVIS or A-numbers, bank account or routing numbers, card numbers, PINs or passwords, or exact home addresses.
- Every free-text box a member can send (Ask drawer, listing notes, meetup notes, future posts) runs `findSensitive()` from `lib/sensitive.ts` before sending. If it matches, block the send, say what it looks like ("That looks like a card number") and ask them to remove it. Never echo the matched text back in an answer, toast or log. Use `maskDigits()` if user text must be shown again.
- Put a one-line hint under each such box: "Don’t include ID, visa, bank or card numbers."
- Meetups and Market default to public places and in-person handovers. Contact details are shared only after people meet.
- Location: show areas and distance buckets, never exact points. The Worker already snaps non-exact events to about 1 km. Keep it that way.

## Guidance, not advice
- Ask answers come from `lib/samples/guides.ts` (or, later, a model restricted to the same rules). Every answer surface shows `GUIDE_DISCLAIMER`: peer guidance, not legal, immigration or financial advice.
- Visa, status, work authorisation (OPT, CPT, H-1B) and tax questions always point to the school's international student office (DSO) with `DSO_NOTE`. Don't guess rules, dates or eligibility.
- Money copy describes options ("a secured card is a common start"). It never recommends a specific bank, card or product.

## Trust cues are honest
- "Verified student" appears only for a verified campus email. Unverified sellers say "Not verified yet", not nothing.
- Sample or example data says "Sample" on the item itself, not only in a page note.
- Status pills say what's true: Available, On hold, Sold. Sold items stay visible only behind "Show sold".
- Actions in the preview that don't really send anything say so in their confirmation ("This is a sample listing, so nothing is sent").
- Privacy controls stay one tap from every page (header shield icon to `/settings/privacy`). Bookmarks and checklist ticks say they're saved on this device.

## Plain language for students arriving from abroad
- Short sentences, everyday words, one idea per sentence. Explain US terms the first time ("MARTA, Atlanta's trains and buses"; "a Breeze card, the transit card").
- Avoid idioms, slang and acronyms without expansion. Write dates with the month name ("Thu, Jan 8"), not 1/8.
- Buttons say what happens: "Ask if it’s available", "Plan a 1:1 meetup", "Clear filters". Not "Submit" or "OK".
- Error and empty states say what happened and what to do next, in one or two sentences, with a button that does it.
- Don't assume a car, a US credit history, a US phone number or US documents.

## Review checklist
- [ ] No field or prompt asks for anything on the "never" list
- [ ] Every send path calls `findSensitive()` and shows the hint
- [ ] Ask answers carry the disclaimer; status questions point to the DSO
- [ ] Sample data and verification are labelled truthfully
- [ ] Copy reads clearly to someone who learned English as a second language
