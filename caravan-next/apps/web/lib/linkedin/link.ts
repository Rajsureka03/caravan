/**
 * A member's own LinkedIn profile link, as they paste it: "linkedin.com/in/priya-rao", "https://www.linkedin.com/in/priya-rao/?utm=…",
 * "in/priya-rao". Kept only as https://www.linkedin.com/in/<name> (the database checks the same shape). Company pages,
 * posts, search links and other sites are refused. Caravan never fetches the link.
 */
export function normalizeLinkedIn(raw: string): { ok: true; url: string | null } | { ok: false } {
  const t = raw.trim();
  if (!t) return { ok: true, url: null };
  const m = t.match(/^(?:https?:\/\/)?(?:[a-z]{2,3}\.|www\.)?linkedin\.com\/in\/([A-Za-z0-9_%-]{3,100})\/?(?:[?#].*)?$/i) ?? t.match(/^\/?in\/([A-Za-z0-9_%-]{3,100})\/?$/i);
  return m ? { ok: true, url: `https://www.linkedin.com/in/${m[1]}` } : { ok: false };
}
