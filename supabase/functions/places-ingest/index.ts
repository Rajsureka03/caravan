// places-ingest (Dec 16, 2026): collects Google place IDs for one area. DEPLOYED Dec 16, 2026 (gate 2, verify_jwt off: own token check).
//
// POST { key, action, area, kind? , ... }   (key = public.places_config.token, read in SQL by cron / the operator)
//   plan     dry run: the grid only, no Google calls.
//   test     ONE Google request (first page of the cell nearest the anchor); stores what it returns.
//   run      the full collection; continues an unfinished run; stops at max_requests (default 300) or ~100 s per call.
//   refresh  re-reads coordinates older than 25 days (Place Details, location only); drops places Google no longer has.
//   status   latest runs for the area.
// Option B: only place IDs (kept) and coordinates (30 days) are stored. Names etc. are fetched live by the page.
// Secrets: GOOGLE_PLACES_KEY (server key, Places API (New) only, daily quota cap). SUPABASE_* are provided by Supabase.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { KIND_TYPE, MAX_PAGES, PAGE, type Cell, type Kind, meters, planCells, rectangle, shouldSplit, split } from "./grid.ts";

// deno-lint-ignore no-explicit-any
type Any = any;
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const KEY = () => Deno.env.get("GOOGLE_PLACES_KEY") || "";
const SEARCH_MASK = "places.id,places.location,places.businessStatus,nextPageToken";   // Text Search Pro fields only
const DETAIL_MASK = "id,location";                                                     // Place Details Essentials
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });

interface Hit { id: string; lat: number; lng: number }

/** One page of Text Search inside a cell. Counts as one Google request. */
async function searchPage(cell: Cell, kind: Kind, pageToken?: string): Promise<{ hits: Hit[]; next?: string }> {
  const r = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST", signal: AbortSignal.timeout(15000),
    headers: { "content-type": "application/json", "X-Goog-Api-Key": KEY(), "X-Goog-FieldMask": SEARCH_MASK },
    body: JSON.stringify({ textQuery: kind, includedType: KIND_TYPE[kind], strictTypeFiltering: true,
      locationRestriction: rectangle(cell), pageSize: PAGE, ...(pageToken ? { pageToken } : {}) }),
  });
  if (!r.ok) {
    // Keep Google's own reason (e.g. API_KEY_SERVICE_BLOCKED, SERVICE_DISABLED, API_KEY_HTTP_REFERRER_BLOCKED).
    const t = await r.text(); let why = t.slice(0, 600);
    try { const e = JSON.parse(t).error; why = [e.status, e.message, ...(e.details ?? []).map((d: Any) => [d.reason, d.metadata && JSON.stringify(d.metadata)].filter(Boolean).join(' '))].filter(Boolean).join(' | '); } catch { /* raw text */ }
    throw new Error(`google ${r.status}: ${why}`);
  }
  const j: Any = await r.json();
  const hits = (j.places ?? []).filter((p: Any) => p.id && p.location && p.businessStatus !== "CLOSED_PERMANENTLY")
    .map((p: Any) => ({ id: p.id, lat: p.location.latitude, lng: p.location.longitude }));
  return { hits, next: j.nextPageToken };
}

/** Saves places (merging kinds) and links the ones inside the circle to the area. Returns how many were inside. */
async function save(area: Any, kind: Kind, hits: Hit[]): Promise<number> {
  if (!hits.length) return 0;
  const now = new Date().toISOString(), uniq = [...new Map(hits.map(h => [h.id, h])).values()];
  const { data: old } = await admin.from("google_places").select("place_id,kinds").in("place_id", uniq.map(h => h.id));
  const had = new Map((old ?? []).map((o: Any) => [o.place_id, o.kinds as string[]]));
  const { error: e1 } = await admin.from("google_places").upsert(uniq.map(h => ({
    place_id: h.id, kinds: [...new Set([...(had.get(h.id) ?? []), kind])], lat: h.lat, lng: h.lng, coords_fetched_at: now, updated_at: now,
  })), { onConflict: "place_id" });
  if (e1) throw new Error(`save places: ${e1.message}`);
  const anchor = { lat: area.anchor_lat, lng: area.anchor_lng };
  const inside = uniq.map(h => ({ h, d: meters(anchor, h) })).filter(x => x.d <= area.radius_m);
  if (inside.length) {
    const { error: e2 } = await admin.from("area_places").upsert(inside.map(x => ({
      area_id: area.id, place_id: x.h.id, distance_m: Math.round(x.d * 10) / 10, last_seen: now,
    })), { onConflict: "area_id,place_id" });
    if (e2) throw new Error(`save area links: ${e2.message}`);
  }
  return inside.length;
}

async function newRun(area: Any, kind: Kind, mode: "test" | "run", max: number, queue: Cell[]) {
  const { data, error } = await admin.from("place_ingest_runs").insert({ area_id: area.id, kind, mode, max_requests: max,
    anchor_lat: area.anchor_lat, anchor_lng: area.anchor_lng, radius_m: area.radius_m, queue }).select().single();
  if (error) throw new Error(error.message);
  return data;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const body: Any = await req.json().catch(() => ({}));
  const { data: cfg } = await admin.from("places_config").select("token").eq("id", 1).single();
  if (!cfg?.token || body.key !== cfg.token) return json({ error: "unauthorized" }, 401);

  const action = String(body.action || "");
  const kind = (body.kind || "restaurant") as Kind;
  if (!(kind in KIND_TYPE)) return json({ error: "bad_kind" }, 400);
  const { data: area } = await admin.from("search_areas").select("*").eq("id", String(body.area || "")).maybeSingle();
  if (!area && action !== "refresh") return json({ error: "unknown_area" }, 404);

  try {
    if (action === "plan") {
      const cells = planCells({ lat: area.anchor_lat, lng: area.anchor_lng }, area.radius_m);
      return json({ area: area.id, anchor: [area.anchor_lat, area.anchor_lng], radius_m: area.radius_m, cells: cells.length,
        first_pass_requests: { least: cells.length, most: cells.length * MAX_PAGES }, google_calls: 0 });
    }
    if (action === "status") {
      const { data } = await admin.from("place_ingest_runs").select("id,kind,mode,status,requests,cells_done,cells_split,found,kept,error,started_at,finished_at")
        .eq("area_id", area.id).order("id", { ascending: false }).limit(5);
      const { count } = await admin.from("area_places").select("*", { count: "exact", head: true }).eq("area_id", area.id);
      return json({ area: area.id, places_linked: count, runs: data });
    }
    if (!KEY()) return json({ error: "not_configured", detail: "GOOGLE_PLACES_KEY is not set on this function" }, 503);

    if (action === "test") {
      const cell = planCells({ lat: area.anchor_lat, lng: area.anchor_lng }, area.radius_m)[0]!;
      const run = await newRun(area, kind, "test", 1, []);
      let page;
      try { page = await searchPage(cell, kind); }
      catch (e) { await admin.from("place_ingest_runs").update({ status: "failed", requests: 1, error: String((e as Error).message).slice(0, 900), finished_at: new Date().toISOString() }).eq("id", run.id); throw e; }
      const { hits, next } = page;
      const kept = await save(area, kind, hits);
      await admin.from("place_ingest_runs").update({ status: "done", requests: 1, cells_done: 1, found: hits.length, kept, finished_at: new Date().toISOString() }).eq("id", run.id);
      return json({ run: run.id, google_calls: 1, returned: hits.length, inside_circle: kept, more_pages: !!next,
        nearest_m: hits.length ? Math.round(Math.min(...hits.map(h => meters({ lat: area.anchor_lat, lng: area.anchor_lng }, h)))) : null });
    }

    if (action === "run") {
      const max = Math.min(Math.max(Number(body.max_requests) || 300, 1), 1000), until = Date.now() + Math.min(Number(body.seconds) || 100, 130) * 1000;
      let { data: run } = await admin.from("place_ingest_runs").select("*").eq("area_id", area.id).eq("kind", kind).eq("mode", "run").eq("status", "running")
        .order("id", { ascending: false }).limit(1).maybeSingle();
      if (!run) run = await newRun(area, kind, "run", max, planCells({ lat: area.anchor_lat, lng: area.anchor_lng }, area.radius_m));
      const queue: Cell[] = run.queue;
      let { requests, cells_done, cells_split, found, kept } = run;
      let status = "running", error: string | null = null;
      while (queue.length) {
        // A cell starts only if all its pages fit under the cap, so no cell is left half-read.
        if (requests + MAX_PAGES > run.max_requests) { status = "stopped"; error = `stopped at the request cap (${run.max_requests})`; break; }
        if (Date.now() > until) break;                               // call again to continue
        const cell = queue.shift()!;
        let got: Hit[] = [], token: string | undefined, pages = 0;
        do {
          const page = await searchPage(cell, kind, token);
          requests++; pages++; got = got.concat(page.hits); token = page.next;
        } while (token && pages < MAX_PAGES);
        found += got.length; kept += await save(area, kind, got); cells_done++;
        if (shouldSplit(cell, got.length)) { queue.push(...split(cell)); cells_split++; }
        await admin.from("place_ingest_runs").update({ requests, cells_done, cells_split, found, kept, queue }).eq("id", run.id);
      }
      if (!queue.length) status = "done";
      const { count } = await admin.from("area_places").select("*", { count: "exact", head: true }).eq("area_id", area.id);
      await admin.from("place_ingest_runs").update({ status, error, requests, cells_done, cells_split, found, kept, queue,
        finished_at: status === "running" ? null : new Date().toISOString() }).eq("id", run.id);
      return json({ run: run.id, status, google_calls_so_far: requests, cells_done, cells_left: queue.length, cells_split, places_linked: count, error });
    }

    if (action === "refresh") {
      const limit = Math.min(Number(body.limit) || 100, 300);
      const { data: old } = await admin.from("google_places").select("place_id").lt("coords_fetched_at", new Date(Date.now() - 25 * 864e5).toISOString()).limit(limit);
      const { data: areas } = await admin.from("search_areas").select("id,anchor_lat,anchor_lng,radius_m");
      let updated = 0, gone = 0;
      for (const { place_id } of old ?? []) {
        const r = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(place_id)}`, { signal: AbortSignal.timeout(10000),
          headers: { "X-Goog-Api-Key": KEY(), "X-Goog-FieldMask": DETAIL_MASK } });
        if (r.status === 404) { await admin.from("google_places").delete().eq("place_id", place_id); gone++; continue; }
        if (!r.ok) continue;
        const p: Any = await r.json(), at = { lat: p.location?.latitude, lng: p.location?.longitude };
        if (typeof at.lat !== "number") continue;
        await admin.from("google_places").update({ lat: at.lat, lng: at.lng, coords_fetched_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("place_id", place_id);
        for (const a of areas ?? []) {
          const d = meters({ lat: a.anchor_lat, lng: a.anchor_lng }, at);
          if (d <= a.radius_m) await admin.from("area_places").update({ distance_m: Math.round(d * 10) / 10 }).eq("area_id", a.id).eq("place_id", place_id);
          else await admin.from("area_places").delete().eq("area_id", a.id).eq("place_id", place_id);
        }
        updated++;
      }
      return json({ checked: (old ?? []).length, updated, gone, google_calls: (old ?? []).length });
    }
    return json({ error: "bad_action" }, 400);
  } catch (e) {
    return json({ error: "failed", detail: String((e as Error).message).slice(0, 900) }, 502);
  }
});
