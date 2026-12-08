# Card digest — LLM extraction prompt (Pass 214 reference)

Caravan builds card digests on the device with rules (`cdDigest` in `src.html`). When a server-side LLM pass is added
(events-pipeline / jobs-pipeline / restaurant-promos), use this prompt so the output drops straight into the same slots.

## Prompt

```
You turn one raw campus listing (event, job, feed post or restaurant deal) into JSON for a student card.
Read the WHOLE text: description, fine print, eligibility, pay, schedule, terms, disclaimers.
Return JSON only:
{
  "summary": "1–2 sentences: what it is and what it offers. No marketing fluff, no org history.",
  "takeaways": ["2–3 short practical points: deadline, pay/stipend, hours per week, prerequisites, cost, food, capacity"],
  "pills": {
    "audience": ["Undergrad" | "Grad Students" | "All Majors" | "All Students" | "On-Campus" | "First-Year" | "International Students" | "F-1 Eligible" | "No visa sponsorship" | "21+" | "18+" | "Student ID required" | "Free"],
    "deal": { "percent_off": 20 | null, "item": "Spicy Paneer Wrap" | null, "total_price": 7.60 | null }
  },
  "campus_notices": ["ONLY campus/student rules stated in the text, max 3, each ≤ 170 chars"],
  "code": "exact promo code as written, or null",
  "expires": "YYYY-MM-DD or null"
}
Rules:
- Use only facts stated in the text. Never invent a code, price, date, item or eligibility rule. Unknown -> null / omit.
- total_price only when the text states it, or states the regular price so it can be computed.
- campus_notices keeps ONLY: F-1/J-1/CPT/OPT/work-authorization, enrollment or credit-hour eligibility, 20 hrs/week
  limits, 21+/ID checks, waivers/liability/photo release, ADA/accessibility/accommodation requests, RSO or student-org
  sponsorship and funding, meal plan / dining dollars terms, promo expiry and student-ID presentation rules.
- Drop corporate boilerplate: EEO/affirmative action, E-Verify, at-will, background checks, cookie/privacy/terms text.
```

## JSON → HTML slots

| JSON | Card slot (class) |
| --- | --- |
| `pills.audience[]` | `.cd-pills > .cd-pill.demo` (`.warn` for "No visa sponsorship") |
| `pills.deal.percent_off` | `.cd-pill.save` — `20% OFF` |
| `pills.deal.item` | `.cd-pill.item` — `Item: …` |
| `pills.deal.total_price` | `.cd-pill.total` — `Total: $7.60` |
| `summary` | `.cd-sum` |
| `takeaways[]` | `.cd-takes > ul.cd-take > li` |
| `campus_notices[]` | `footer.cd-legal > p` |
| `code`, `expires` (restaurants) | `.rp-cpn` — `.rp-ccode code`, `.rp-cexp`, QR payload `CODE: X\nURL: Y` in `.rp-cqr` |
