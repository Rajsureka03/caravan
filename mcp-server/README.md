# Caravan Agent MCP server

One member's memory and tools for the Caravan agent: outreach drafts, reminders, an inspectable interest profile and
proactive recommendations with reasons. Design doc: "Caravan Agent: MCP server, reminders and recommendations"
(https://claude.ai/artifact/3LzEZsGdASKe2MpPS2451z). Database: `prototype-v2/sql/273_agent_memory.sql`.

- Never sends anything to LinkedIn. `prepare_outreach` drafts and stages; the member opens LinkedIn and presses Send;
  `log_outreach_status` records it and enforces the daily cap.
- Runs with the member's own Supabase session (RLS), never the service key.

```bash
npm install && npm test            # 36 end-to-end checks over the in-memory transport
CARAVAN_MEMORY=1 CARAVAN_DATA_DIR=../prototype-v2 CARAVAN_CITY="Atlanta, GA" node dist/src/index.js
```

Env: `CARAVAN_SUPABASE_URL`, `CARAVAN_SUPABASE_KEY` (publishable key), `CARAVAN_ACCESS_TOKEN` (member session),
`CARAVAN_DATA_DIR`, `CARAVAN_CITY`, `CARAVAN_MEMBER_NAME`, `CARAVAN_NEEDS_SPONSOR=1`, `CARAVAN_MEMORY=1` (demo store).

Tools: prepare_outreach, log_outreach_status, create_reminder, list_due_reminders, snooze_or_complete_reminder,
record_user_signal, get_interest_profile, update_interest_controls, generate_proactive_recommendations.
Resources: caravan://me/interest-profile, caravan://me/reminders/due, caravan://me/recommendations/recent,
caravan://me/outreach/{id}.
