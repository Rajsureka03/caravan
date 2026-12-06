// Caravan · Jobs & Messaging (redesign prototype)
// Peerlist-style proof-of-work cards + Lattice-style levels, competencies and OKRs: a card-first grid with a slide-over
// drawer for the role's chat and dossier (no permanent sidebar).
// Single file: React (hooks) + Tailwind CSS + lucide-react. All data is sample data held in state.
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Search, Briefcase, Building2, Sparkles, MessageSquare, Bookmark, BookmarkCheck, FolderGit2 as Github, PenTool as Figma, Users,   // lucide dropped brand logos: repo and pen icons stand in
  BadgeCheck, TrendingUp, Target, ThumbsUp, Layers, Send, Calendar, GitPullRequest, GitMerge, CheckCircle2,
  Circle, ChevronRight, Star, Clock, MapPin, Hash, Paperclip, Filter, X, ArrowRight, Award, LineChart, UserRound,
  Eye, CornerDownLeft, Zap, LayoutGrid, Rows3, ChevronDown,
} from "lucide-react";

/* ------------------------------------------------------------------ sample data ------------------------------------------------------------------ */
const ME = { name: "Sam Lee", initials: "SL", role: "Frontend Engineer · IC4", school: "Georgia Tech '25", handle: "@samlee" };

const EXTERNAL = [
  {
    id: "EXT-1042", company: "Northwind Labs", logo: "NL", logoBg: "bg-zinc-900", title: "Senior Frontend Engineer, Checkout",
    comp: "$165k – $195k + equity", place: "Remote (US) · Visa sponsor", stack: ["React + TypeScript Verified", "Shipped Design System", "Web Performance Verified"],
    manager: { name: "Priya Raman", initials: "PR", role: "Eng Manager, Payments", mutual: "Intro via Dev Patel" },
    fit: 94, tags: ["github", "warm"], posted: "2d",
    work: { kind: "pr", repo: "samlee/cart-kit", title: "feat: optimistic cart updates with rollback", num: 214, plus: 412, minus: 96, checks: "12/12 checks", status: "merged" },
    thread: true, unread: 2,
  },
  {
    id: "EXT-1057", company: "Lumen Studio", logo: "LS", logoBg: "bg-violet-600", title: "Product Designer, Growth",
    comp: "$130k – $155k", place: "New York · Hybrid", stack: ["Figma Prototyping Verified", "Shipped Design System", "UX Research"],
    manager: { name: "Marco Díaz", initials: "MD", role: "Head of Design", mutual: "2 mutual peers" },
    fit: 81, tags: ["design", "warm"], posted: "5d",
    work: { kind: "figma", file: "Onboarding v3 — interactive", frames: 18, comments: 7 },
    thread: true, unread: 0,
  },
  {
    id: "EXT-1063", company: "Helio Pay", logo: "HP", logoBg: "bg-amber-500", title: "Full-stack Engineer (New Grad)",
    comp: "$120k – $140k", place: "Atlanta, GA · On-site", stack: ["React + TypeScript Verified", "Node.js Verified", "Postgres"],
    manager: { name: "Jordan Kim", initials: "JK", role: "Staff Engineer", mutual: null },
    fit: 88, tags: ["github"], posted: "1d",
    work: { kind: "pr", repo: "samlee/ledger-lite", title: "perf: batch writes, p95 −41%", num: 58, plus: 188, minus: 140, checks: "9/9 checks", status: "open" },
    thread: true, unread: 1,
  },
  {
    id: "EXT-1071", company: "Atlas Health", logo: "AH", logoBg: "bg-emerald-600", title: "Frontend Engineer, Clinician Tools",
    comp: "$140k – $170k", place: "Remote (US/Canada)", stack: ["React + TypeScript Verified", "Accessibility Verified", "Shipped Design System"],
    manager: { name: "Lena Ortiz", initials: "LO", role: "Engineering Lead", mutual: "Intro via Caravan mentor" },
    fit: 76, tags: ["warm"], posted: "1w",
    work: { kind: "pr", repo: "samlee/a11y-table", title: "a11y: keyboard grid navigation", num: 12, plus: 230, minus: 31, checks: "6/6 checks", status: "merged" },
    thread: false, unread: 0,
  },
  {
    id: "EXT-1080", company: "Orbit Freight", logo: "OF", logoBg: "bg-sky-600", title: "Design Engineer",
    comp: "$150k – $175k", place: "San Francisco · Hybrid", stack: ["Shipped Design System", "Motion Verified", "React + TypeScript Verified"],
    manager: { name: "Noah Becker", initials: "NB", role: "Design Eng Manager", mutual: null },
    fit: 69, tags: ["design", "github"], posted: "3d",
    work: { kind: "figma", file: "Tracking map — motion study", frames: 9, comments: 3 },
    thread: false, unread: 0,
  },
];

const INTERNAL = [
  {
    id: "INT-311", dept: "Commerce Platform", team: "Checkout", title: "Staff Engineer, Checkout Performance", from: "IC4", to: "IC5",
    okr: "Q4 KR: Reduce checkout latency by 35%", okrPct: 62, match: 91, tags: ["level", "okr", "endorsed", "github"],
    manager: { name: "Priya Raman", initials: "PR", role: "Director, Commerce", mutual: "Your manager endorsed you" },
    comps: [["Technical depth", 4, 5], ["Systems design", 4, 5], ["Mentorship", 3, 4], ["Execution", 5, 5]],
    work: { kind: "pr", repo: "caravan/checkout", title: "perf: edge-cache price quotes", num: 1288, plus: 342, minus: 210, checks: "24/24 checks", status: "merged" },
    thread: true, unread: 1,
  },
  {
    id: "INT-318", dept: "Design Systems", team: "Foundations", title: "Senior Design Engineer, Tokens", from: "IC4", to: "IC4",
    okr: "Q4 KR: 90% of surfaces on v2 tokens", okrPct: 48, match: 84, tags: ["okr", "github"],
    manager: { name: "Aiko Tanaka", initials: "AT", role: "Design Systems Lead", mutual: "Worked together on Spatial UI" },
    comps: [["Craft", 4, 4], ["Collaboration", 5, 5], ["Systems design", 3, 4], ["Influence", 3, 4]],
    work: { kind: "figma", file: "Tokens v2 — migration map", frames: 24, comments: 11 },
    thread: true, unread: 0,
  },
  {
    id: "INT-322", dept: "Growth", team: "Activation", title: "Tech Lead, Onboarding Experiments", from: "IC4", to: "IC5",
    okr: "Q1 KR: Lift day-7 activation from 41% → 50%", okrPct: 27, match: 78, tags: ["level", "okr"],
    manager: { name: "Dev Patel", initials: "DP", role: "Group PM, Growth", mutual: "Stretch role · 6-month rotation" },
    comps: [["Execution", 4, 5], ["Product sense", 3, 4], ["Mentorship", 3, 4], ["Communication", 4, 5]],
    work: { kind: "pr", repo: "caravan/onboarding", title: "exp: split welcome flow by intent", num: 402, plus: 156, minus: 44, checks: "15/15 checks", status: "open" },
    thread: true, unread: 0,
  },
  {
    id: "INT-327", dept: "Data Platform", team: "Insights", title: "Frontend Engineer, Analytics UI", from: "IC4", to: "IC4",
    okr: "Q4 KR: Dashboards load in under 1.5s", okrPct: 71, match: 72, tags: ["endorsed", "github"],
    manager: { name: "Ravi Menon", initials: "RM", role: "Eng Manager, Insights", mutual: "Peer endorsement from Jordan K." },
    comps: [["Technical depth", 4, 4], ["Data literacy", 3, 4], ["Collaboration", 4, 4], ["Execution", 4, 4]],
    work: { kind: "pr", repo: "caravan/insights", title: "feat: virtualized chart legend", num: 77, plus: 120, minus: 18, checks: "8/8 checks", status: "merged" },
    thread: false, unread: 0,
  },
];

const SEED_MESSAGES = {
  "EXT-1042": [
    { id: 1, from: "them", text: "Hey Sam, Dev pointed me to your cart-kit PR. The rollback handling is exactly the problem we're fighting.", at: "10:02" },
    { id: 2, from: "me", text: "Thanks Priya! Happy to walk through the tradeoffs, especially the conflict case when two tabs edit the cart.", at: "10:05" },
    { id: 3, from: "them", text: "Perfect. Could you share a snapshot of anything perf-related too? Our p95 on checkout is our top KR.", at: "10:09" },
  ],
  "EXT-1057": [{ id: 1, from: "them", text: "Loved the onboarding prototype. How did you test the step order?", at: "Mon" }],
  "EXT-1063": [{ id: 1, from: "them", text: "Your ledger-lite batching PR came up in our review. Want to do a short work trial?", at: "Tue" }],
  "INT-311": [
    { id: 1, from: "them", text: "Your manager flagged you as ready for IC5. This role owns the latency KR directly.", at: "9:41" },
    { id: 2, from: "me", text: "That's the area I want to grow in. The edge-cache PR already took ~180ms off quote fetches.", at: "9:44" },
  ],
  "INT-318": [{ id: 1, from: "them", text: "We'd love your help on the v2 token migration. Lateral move, but big scope.", at: "Wed" }],
  "INT-322": [{ id: 1, from: "them", text: "This one's a stretch: a 6-month rotation with a clear IC5 case at the end.", at: "Thu" }],
};

const PROOF = [
  { kind: "repo", name: "cart-kit", desc: "Optimistic cart state with rollback", stars: 412, lang: "TypeScript", verified: true },
  { kind: "repo", name: "ledger-lite", desc: "Tiny double-entry ledger, batch writes", stars: 188, lang: "TypeScript", verified: true },
  { kind: "figma", name: "Onboarding v3", desc: "18-frame interactive prototype", stars: 64, lang: "Figma", verified: true },
  { kind: "repo", name: "a11y-table", desc: "Keyboard-first data grid", stars: 97, lang: "React", verified: true },
  { kind: "launch", name: "Caravan Arena", desc: "Launchpad #3 product of the day", stars: 231, lang: "Launch", verified: false },
  { kind: "repo", name: "motion-tokens", desc: "Spring presets as CSS linear()", stars: 52, lang: "CSS", verified: false },
];

const FILTERS = {
  work: [["github", "GitHub Repo Match", Github], ["design", "Design Portfolio Verified", Figma], ["warm", "Warm Peer Intro", Users]],
  lattice: [["level", "Ready for Next Level (L5)", TrendingUp], ["okr", "OKR Stretch Roles", Target], ["endorsed", "Manager Endorsed", ThumbsUp]],
};
const STAGES = ["Intro", "Work Trial", "Offer / Transfer"];
const SLOTS = ["Thu 10:00", "Thu 15:30", "Fri 11:00"];

/* ------------------------------------------------------------------ small pieces ------------------------------------------------------------------ */
const cx = (...a) => a.filter(Boolean).join(" ");
function Avatar({ initials, className = "", tone = "bg-zinc-200 text-zinc-700" }) {
  return <span className={cx("inline-flex shrink-0 items-center justify-center rounded-full text-[11px] font-semibold", tone, className)}>{initials}</span>;
}
function Verified({ children, tone = "emerald" }) {
  const t = tone === "emerald" ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-indigo-200 bg-indigo-50 text-indigo-700";
  return <span className={cx("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium", t)}><BadgeCheck className="h-3 w-3" />{children}</span>;
}
function Meter({ value, tone = "emerald", label }) {
  const bar = tone === "emerald" ? "bg-emerald-500" : "bg-indigo-500";
  return (
    <div className="min-w-[150px]">
      <div className="mb-1 flex items-center justify-between gap-2 text-[11px] text-zinc-500"><span>{label}</span><span className="font-semibold tabular-nums text-zinc-800">{value}%</span></div>
      <div className="h-1.5 rounded-full bg-zinc-100" role="meter" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
        <div className={cx("h-1.5 rounded-full transition-all duration-500", bar)} style={{ width: value + "%" }} />
      </div>
    </div>
  );
}
function Seg({ options, value, onChange, label, size = "md" }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-xl border border-zinc-200 bg-zinc-100/80 p-1">
      {options.map(([v, text, Icon]) => (
        <button key={v} role="radio" aria-checked={value === v} onClick={() => onChange(v)}
          className={cx("inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg font-medium transition", size === "sm" ? "px-2.5 py-1 text-xs" : "px-3 py-1.5 text-sm",
            value === v ? "bg-white text-zinc-900 shadow-sm ring-1 ring-zinc-200" : "text-zinc-500 hover:text-zinc-800")}>
          {Icon && <Icon className="h-3.5 w-3.5" />}{text}
        </button>
      ))}
    </div>
  );
}

/* work cards embedded in threads */
function PRCard({ w }) {
  const merged = w.status === "merged";
  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-3">
      <div className="flex items-center gap-2 text-xs text-zinc-500"><Github className="h-3.5 w-3.5" />{w.repo}<span className="ml-auto inline-flex items-center gap-1 rounded-full border border-zinc-200 px-1.5 py-0.5 text-[10px]">#{w.num}</span></div>
      <div className="mt-1.5 flex items-start gap-2">
        {merged ? <GitMerge className="mt-0.5 h-4 w-4 text-violet-600" /> : <GitPullRequest className="mt-0.5 h-4 w-4 text-emerald-600" />}
        <p className="text-sm font-medium text-zinc-900">{w.title}</p>
      </div>
      <div className="mt-2 flex items-center gap-3 text-[11px]">
        <span className="font-mono text-emerald-600">+{w.plus}</span><span className="font-mono text-rose-500">−{w.minus}</span>
        <span className="inline-flex items-center gap-1 text-zinc-500"><CheckCircle2 className="h-3 w-3 text-emerald-500" />{w.checks}</span>
        <span className={cx("ml-auto rounded-full px-2 py-0.5 font-medium", merged ? "bg-violet-50 text-violet-700" : "bg-emerald-50 text-emerald-700")}>{merged ? "Merged" : "Open"}</span>
      </div>
    </div>
  );
}
function FigmaCard({ w }) {
  return (
    <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
      <div className="relative h-24 bg-gradient-to-br from-violet-100 via-zinc-50 to-emerald-50">
        <div className="absolute left-3 top-3 h-14 w-9 rounded-md border border-zinc-300 bg-white shadow-sm" />
        <div className="absolute left-14 top-5 h-14 w-9 rounded-md border border-zinc-300 bg-white shadow-sm" />
        <div className="absolute left-25 top-3 h-14 w-9 rounded-md border border-violet-300 bg-white shadow-sm" style={{ left: "6.25rem" }} />
        <span className="absolute right-2 top-2 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-medium text-zinc-600 ring-1 ring-zinc-200">Prototype</span>
      </div>
      <div className="flex items-center gap-2 p-3 text-sm">
        <Figma className="h-4 w-4 text-violet-600" /><span className="font-medium text-zinc-900">{w.file}</span>
        <span className="ml-auto text-[11px] text-zinc-500">{w.frames} frames · {w.comments} comments</span>
      </div>
    </div>
  );
}
const WorkCard = ({ w }) => (w.kind === "figma" ? <FigmaCard w={w} /> : <PRCard w={w} />);

function SnapshotCard({ job, internal }) {
  return (
    <div className="rounded-xl border border-indigo-200 bg-gradient-to-br from-indigo-50 to-violet-50 p-3">
      <div className="flex items-center gap-2 text-xs font-semibold text-indigo-700"><Layers className="h-3.5 w-3.5" />Lattice snapshot · {ME.name}</div>
      <div className="mt-2 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-lg bg-white/80 p-2 ring-1 ring-indigo-100"><p className="text-[10px] text-zinc-500">Level</p><p className="text-sm font-semibold text-zinc-900">IC4 · ready L5</p></div>
        <div className="rounded-lg bg-white/80 p-2 ring-1 ring-indigo-100"><p className="text-[10px] text-zinc-500">OKRs this Q</p><p className="text-sm font-semibold text-zinc-900">3 of 4 on track</p></div>
        <div className="rounded-lg bg-white/80 p-2 ring-1 ring-indigo-100"><p className="text-[10px] text-zinc-500">Last review</p><p className="text-sm font-semibold text-zinc-900">Exceeds</p></div>
      </div>
      <p className="mt-2 text-[11px] text-indigo-700/80">{internal ? "Linked to " + job.okr : "Shared with " + job.company + " for this role only"}</p>
    </div>
  );
}
function ScheduleCard({ msg, onPick }) {
  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-3">
      <div className="flex items-center gap-2 text-xs font-semibold text-zinc-700"><Calendar className="h-3.5 w-3.5 text-emerald-600" />30-min sync · pick a time</div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {SLOTS.map(s => (
          <button key={s} onClick={() => onPick(msg.id, s)} disabled={!!msg.picked}
            className={cx("rounded-lg border px-2.5 py-1 text-xs font-medium transition",
              msg.picked === s ? "border-emerald-300 bg-emerald-50 text-emerald-700" : msg.picked ? "border-zinc-100 text-zinc-300" : "border-zinc-200 text-zinc-700 hover:border-emerald-300 hover:bg-emerald-50")}>
            {msg.picked === s && <CheckCircle2 className="mr-1 inline h-3 w-3" />}{s}
          </button>
        ))}
      </div>
      {msg.picked && <p className="mt-2 text-[11px] text-emerald-700">Booked {msg.picked} ET · invite sent to both calendars</p>}
    </div>
  );
}

/* ------------------------------------------------------------------ page ------------------------------------------------------------------ */
const CMDS = ["/share-work", "/lattice-snapshot", "/schedule-sync"];

export default function CaravanJobsMessaging() {
  const [mode, setMode] = useState("external");          // external | internal
  const [viewAs, setViewAs] = useState("candidate");     // candidate | manager
  const [view, setView] = useState("all");               // all | matched | threads | saved
  const [active, setActive] = useState([]);              // tag filters
  const [q, setQ] = useState("");
  const [density, setDensity] = useState("grid");        // grid | list
  const [saved, setSaved] = useState(() => new Set(["EXT-1057", "INT-322"]));
  const [openId, setOpenId] = useState(null);            // drawer: selected opportunity
  const [tab, setTab] = useState("chat");                // chat | dossier
  const [msgs, setMsgs] = useState(SEED_MESSAGES);
  const [draft, setDraft] = useState("");
  const [stages, setStages] = useState({ "EXT-1042": 0, "EXT-1063": 1, "INT-311": 1 });
  const [typing, setTyping] = useState(false);
  const searchRef = useRef(null), inputRef = useRef(null), chatRef = useRef(null), lastCard = useRef(null);
  const internal = mode === "internal", manager = viewAs === "manager";
  const jobs = internal ? INTERNAL : EXTERNAL;
  const sel = jobs.find(j => j.id === openId) || null;
  const thread = sel ? msgs[sel.id] || [] : [];

  // ⌘K / Ctrl+K focuses search · Esc closes the drawer
  useEffect(() => {
    const h = e => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); searchRef.current && searchRef.current.focus(); }
      if (e.key === "Escape" && openId) { e.preventDefault(); closeDrawer(); }
    };
    window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h);
  }, [openId]);
  // a new mode: Lattice-only filters drop off in external mode, and the drawer closes
  useEffect(() => { if (!internal) setActive(a => a.filter(k => !FILTERS.lattice.some(f => f[0] === k))); setOpenId(null); }, [internal]);
  // keep the newest message in view
  useEffect(() => { const c = chatRef.current; if (c) c.scrollTo({ top: c.scrollHeight, behavior: "smooth" }); }, [thread.length, typing, openId, tab]);
  // no page scroll behind an open drawer
  useEffect(() => { document.body.style.overflow = openId ? "hidden" : ""; return () => { document.body.style.overflow = ""; }; }, [openId]);

  const threadJobs = jobs.filter(j => (msgs[j.id] || []).length);
  const fitOf = j => (internal ? j.match : j.fit);
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return jobs.filter(j => {
      if (view === "matched" && fitOf(j) < 80) return false;
      if (view === "threads" && !(msgs[j.id] || []).length) return false;
      if (view === "saved" && !saved.has(j.id)) return false;
      if (active.length && !active.every(k => j.tags.includes(k))) return false;
      if (t) {
        const hay = [j.title, j.company, j.dept, j.team, j.okr, j.place, ...(j.stack || []), j.manager.name, j.id].join(" ").toLowerCase();
        if (!t.split(/\s+/).every(w => hay.includes(w))) return false;
      }
      return true;
    }).sort((a, b) => fitOf(b) - fitOf(a));
  }, [jobs, view, active, q, saved, msgs, internal]);

  const toggleFilter = k => setActive(a => (a.includes(k) ? a.filter(x => x !== k) : [...a, k]));
  const toggleSave = id => setSaved(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const now = () => new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const push = (id, m) => setMsgs(M => ({ ...M, [id]: [...(M[id] || []), { id: Date.now() + Math.random(), at: now(), ...m }] }));
  const reply = (id, text) => { setTyping(true); setTimeout(() => { setTyping(false); push(id, { from: "them", text }); }, 1100); };

  function openDrawer(id, t = "chat", cmd = null) {
    lastCard.current = document.activeElement;
    setOpenId(id); setTab(t);
    if (cmd) setTimeout(() => runCommand(cmd, id), 220);
    setTimeout(() => inputRef.current && inputRef.current.focus({ preventScroll: true }), 260);
  }
  function closeDrawer() { setOpenId(null); setTyping(false); setTimeout(() => lastCard.current && lastCard.current.focus && lastCard.current.focus(), 0); }
  function runCommand(cmd, id = openId) {
    const job = jobs.find(j => j.id === id); if (!job) return;
    if (cmd === "/share-work") { push(id, { from: "me", kind: "work", work: job.work, text: "Sharing the work most relevant to this role:" }); reply(id, "This is great context. Looping in the team to review."); }
    else if (cmd === "/lattice-snapshot") { push(id, { from: "me", kind: "snapshot", text: "Here's my Lattice snapshot:" }); reply(id, internal ? "Matches what your manager shared. The IC5 gap is mostly mentorship." : "Thanks, that answers our perf questions."); }
    else if (cmd === "/schedule-sync") push(id, { from: "me", kind: "schedule", text: "Want to find 30 minutes?" });
    setDraft("");
  }
  function send() {
    const t = draft.trim(); if (!t || !sel) return;
    if (CMDS.includes(t)) return runCommand(t);
    push(sel.id, { from: "me", text: t }); setDraft("");
    reply(sel.id, manager ? "Thanks! I'll review and get back to you today." : `Got it, thanks ${ME.name.split(" ")[0]}. I'll share this with the team.`);
  }
  const pickSlot = (mid, slot) => setMsgs(M => ({ ...M, [sel.id]: M[sel.id].map(m => (m.id === mid ? { ...m, picked: slot } : m)) }));
  const cmdMatches = draft.startsWith("/") ? CMDS.filter(c => c.startsWith(draft.trim())) : [];

  const viewPills = [["all", "All Roles", Briefcase], ["matched", "Proof-of-Work Match", Sparkles], ["threads", `Active Threads (${threadJobs.length})`, MessageSquare], ["saved", "Saved", Bookmark]];
  const tagPills = internal ? [["level", "L5 Level-Up Ready", TrendingUp], ["okr", "OKR Aligned", Target], ["endorsed", "Manager Endorsed", ThumbsUp]]
    : [["github", "GitHub Match", Github], ["design", "Design Verified", Figma], ["warm", "Warm Intro", Users]];
  const filtered = view !== "all" || active.length > 0 || q.trim();

  return (
    <div className="min-h-screen bg-[#FAFAFA] font-sans text-zinc-900 antialiased">
      {/* ---------------- header ---------------- */}
      <header className="sticky top-0 z-30 border-b border-zinc-200 bg-white/85 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-zinc-900 text-sm font-bold text-white">C</span>
            <div className="leading-tight"><p className="text-sm font-semibold">Caravan</p><p className="text-[11px] text-zinc-500">Jobs &amp; Messages</p></div>
          </div>
          <div className="order-3 w-full overflow-x-auto sm:order-none sm:w-auto">
            <Seg label="Hiring mode" value={mode} onChange={setMode}
              options={[["external", "External Hiring Mode", Building2], ["internal", "Internal Mobility (Lattice Workspace)", Layers]]} />
          </div>
          <div className="ml-auto flex items-center gap-2">
            <Seg size="sm" label="Perspective" value={viewAs} onChange={setViewAs}
              options={[["candidate", internal ? "Employee" : "Candidate", UserRound], ["manager", "Hiring Manager", Eye]]} />
            <Avatar initials={ME.initials} className="h-8 w-8" tone="bg-emerald-100 text-emerald-800" />
          </div>
        </div>
        {/* ---------------- search + filter pills + density ---------------- */}
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-2 px-4 pb-3 sm:flex-nowrap sm:px-6">
          <label className="relative flex w-full shrink-0 items-center sm:w-72">
            <Search className="pointer-events-none absolute left-3 h-4 w-4 text-zinc-400" />
            <input ref={searchRef} value={q} onChange={e => setQ(e.target.value)} placeholder={internal ? "Search roles, teams, OKRs" : "Search roles, companies, stacks"}
              aria-label="Search opportunities" className="h-9 w-full rounded-full border border-zinc-200 bg-white pl-9 pr-12 text-sm outline-none transition focus:border-zinc-400" />
            <kbd className="pointer-events-none absolute right-2.5 rounded-md border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500">⌘K</kbd>
          </label>
          <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto py-0.5 [scrollbar-width:none]" role="toolbar" aria-label="Filters">
            {viewPills.map(([k, label, Icon]) => (
              <button key={k} onClick={() => setView(k)} aria-pressed={view === k}
                className={cx("inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] font-medium transition",
                  view === k ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:text-zinc-900")}>
                <Icon className="h-3.5 w-3.5" />{label}
              </button>
            ))}
            <span className="mx-1 h-5 w-px shrink-0 bg-zinc-200" aria-hidden="true" />
            {tagPills.map(([k, label, Icon]) => {
              const on = active.includes(k), lat = internal;
              return (
                <button key={k} onClick={() => toggleFilter(k)} aria-pressed={on}
                  className={cx("inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] font-medium transition",
                    on ? (lat ? "border-indigo-300 bg-indigo-50 text-indigo-800" : "border-emerald-300 bg-emerald-50 text-emerald-800") : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:text-zinc-900")}>
                  <Icon className={cx("h-3.5 w-3.5", on && (lat ? "text-indigo-600" : "text-emerald-600"))} />{label}{on && <X className="h-3 w-3" />}
                </button>
              );
            })}
            {filtered && <button onClick={() => { setView("all"); setActive([]); setQ(""); }} className="shrink-0 px-2 text-[13px] font-medium text-zinc-500 underline-offset-2 hover:text-zinc-900 hover:underline">Reset</button>}
          </div>
          <div role="radiogroup" aria-label="Layout" className="hidden shrink-0 rounded-full border border-zinc-200 bg-white p-0.5 sm:flex">
            {[["grid", LayoutGrid, "Grid"], ["list", Rows3, "List"]].map(([v, Icon, l]) => (
              <button key={v} role="radio" aria-checked={density === v} aria-label={l + " view"} onClick={() => setDensity(v)}
                className={cx("grid h-8 w-8 place-items-center rounded-full transition", density === v ? "bg-zinc-900 text-white" : "text-zinc-500 hover:text-zinc-900")}><Icon className="h-4 w-4" /></button>
            ))}
          </div>
        </div>
      </header>

      {/* ---------------- card grid ---------------- */}
      <main className="mx-auto max-w-7xl px-4 pb-16 pt-6 sm:px-6" aria-label="Opportunities">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">{internal ? "Internal opportunities" : "Opportunities for you"}</h1>
            <p className="mt-0.5 text-sm text-zinc-500">{shown.length} of {jobs.length} roles · {internal ? "ranked by competency match to your growth plan" : "ranked by proof-of-work fit"}{manager ? " · viewing as hiring manager" : ""}</p>
          </div>
          <p className="text-xs text-zinc-400">{internal ? "Exploring is private: your manager isn't notified." : "Verified work ranks you higher with hiring managers."}</p>
        </div>
        <div className={cx("grid gap-5", density === "grid" ? "grid-cols-1 md:grid-cols-2 lg:grid-cols-3" : "grid-cols-1")}>
          {shown.map(j => (
            <OpportunityCard key={j.id} j={j} internal={internal} manager={manager} list={density === "list"} open={j.id === openId}
              saved={saved.has(j.id)} msgCount={(msgs[j.id] || []).length} unread={j.unread} stage={stages[j.id] ?? -1}
              onOpen={(t, cmd) => openDrawer(j.id, t, cmd)} onSave={() => toggleSave(j.id)} />
          ))}
        </div>
        {!shown.length && (
          <div className="mx-auto mt-6 max-w-md rounded-2xl border border-dashed border-zinc-300 bg-white p-10 text-center">
            <Filter className="mx-auto h-5 w-5 text-zinc-400" />
            <p className="mt-2 text-sm font-medium">No roles match</p>
            <p className="text-xs text-zinc-500">Remove a filter or clear the search.</p>
            <button onClick={() => { setActive([]); setView("all"); setQ(""); }} className="mt-3 rounded-full border border-zinc-200 px-3 py-1.5 text-xs font-medium hover:bg-zinc-50">Reset filters</button>
          </div>
        )}
      </main>

      {/* ---------------- slide-over drawer ---------------- */}
      <div className={cx("fixed inset-0 z-40 bg-zinc-900/20 backdrop-blur-[2px] transition-opacity duration-300", sel ? "opacity-100" : "pointer-events-none opacity-0")} onClick={closeDrawer} aria-hidden="true" />
      <aside role="dialog" aria-modal="true" aria-label={sel ? sel.title : "Opportunity"} aria-hidden={!sel}
        className={cx("fixed inset-y-0 right-0 z-50 flex w-full max-w-xl flex-col border-l border-zinc-200 bg-white shadow-2xl shadow-zinc-900/10 transition-transform duration-300 ease-out",
          sel ? "translate-x-0" : "pointer-events-none translate-x-full")}>
        {sel && (
          <>
            <div className="border-b border-zinc-200 px-5 pb-3 pt-4">
              <div className="flex items-center gap-2">
                <label className="relative min-w-0 flex-1">
                  <span className="sr-only">Jump to another thread</span>
                  <select value={sel.id} onChange={e => { setOpenId(e.target.value); }}
                    className="w-full appearance-none truncate rounded-lg border border-zinc-200 bg-zinc-50 py-1.5 pl-3 pr-8 text-xs font-medium text-zinc-700 outline-none focus:border-zinc-400">
                    {(threadJobs.some(j => j.id === sel.id) ? threadJobs : [sel, ...threadJobs]).map(j => (
                      <option key={j.id} value={j.id}>{(internal ? j.team : j.company) + " · " + j.title}{(msgs[j.id] || []).length ? ` (${(msgs[j.id] || []).length})` : ""}</option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                </label>
                <button onClick={closeDrawer} className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-2 py-1.5 text-xs text-zinc-500 hover:bg-zinc-50 hover:text-zinc-900" aria-label="Close (Esc)">
                  <kbd className="font-mono text-[10px]">Esc</kbd><X className="h-3.5 w-3.5" />
                </button>
              </div>
              {/* pinned summary of the card */}
              <div className="mt-3 flex items-start gap-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3">
                {internal ? <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-indigo-600 text-white"><Layers className="h-5 w-5" /></span>
                  : <span className={cx("grid h-10 w-10 shrink-0 place-items-center rounded-xl text-sm font-bold text-white", sel.logoBg)}>{sel.logo}</span>}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{sel.title}</p>
                  <p className="truncate text-xs text-zinc-500">{internal ? `${sel.dept} · ${sel.from} → ${sel.to} · ${sel.okr}` : `${sel.company} · ${sel.comp}`}</p>
                  <div className="mt-2 flex items-center gap-2 text-xs">
                    {manager ? <><Avatar initials={ME.initials} className="h-6 w-6" tone="bg-emerald-100 text-emerald-800" /><span className="font-medium text-zinc-800">{ME.name}</span><span className="text-zinc-500">· {internal ? "Employee" : "Candidate"}</span></>
                      : <><Avatar initials={sel.manager.initials} className="h-6 w-6" /><span className="font-medium text-zinc-800">{sel.manager.name}</span><span className="truncate text-zinc-500">· {sel.manager.mutual || sel.manager.role}</span></>}
                  </div>
                </div>
                <span className="rounded-md border border-zinc-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-zinc-500">{sel.id}</span>
              </div>
              <div className="mt-3"><Seg size="sm" label="Drawer tab" value={tab} onChange={setTab} options={[["chat", "Artifact Chat", MessageSquare], ["dossier", internal ? "Proof-of-Work & Lattice Dossier" : "Proof-of-Work Dossier", Award]]} /></div>
            </div>

            {tab === "chat" ? (
              <>
                <div ref={chatRef} className="flex-1 space-y-3 overflow-y-auto px-5 py-4" aria-live="polite">
                  <div className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50/70 p-3">
                    <p className="mb-2 flex items-center gap-1.5 text-[11px] font-medium text-zinc-500"><Hash className="h-3 w-3" />Thread pinned to {sel.id} · {sel.work.kind === "figma" ? "Figma prototype" : "pull request"}</p>
                    <WorkCard w={sel.work} />
                  </div>
                  {!thread.length && <p className="py-6 text-center text-xs text-zinc-500">No messages yet. Pitch with your work or say hello.</p>}
                  {thread.map(m => (
                    <div key={m.id} className={cx("flex flex-col gap-1.5", m.from === "me" ? "items-end" : "items-start")}>
                      {m.text && <div className={cx("max-w-[85%] rounded-2xl px-3 py-2 text-sm leading-relaxed", m.from === "me" ? "rounded-br-md bg-zinc-900 text-white" : "rounded-bl-md bg-zinc-100 text-zinc-800")}>{m.text}</div>}
                      {m.kind === "work" && <div className="w-[85%]"><WorkCard w={m.work} /></div>}
                      {m.kind === "snapshot" && <div className="w-[85%]"><SnapshotCard job={sel} internal={internal} /></div>}
                      {m.kind === "schedule" && <div className="w-[85%]"><ScheduleCard msg={m} onPick={pickSlot} /></div>}
                      <span className="text-[10px] text-zinc-400">{m.from === "me" ? (manager ? sel.manager.name.split(" ")[0] : "You") : (manager ? ME.name.split(" ")[0] : sel.manager.name.split(" ")[0])} · {m.at}</span>
                    </div>
                  ))}
                  {typing && <div className="inline-flex items-center gap-1 rounded-2xl bg-zinc-100 px-3 py-2">{[0, 1, 2].map(i => <span key={i} className="h-1.5 w-1.5 animate-bounce rounded-full bg-zinc-400" style={{ animationDelay: i * 120 + "ms" }} />)}</div>}
                </div>
                <div className="border-t border-zinc-200 p-3">
                  <div className="mb-2 flex flex-wrap gap-1.5">
                    {[["/share-work", Github, "emerald"], ["/lattice-snapshot", Layers, "indigo"], ["/schedule-sync", Calendar, "zinc"]].map(([c, Icon, t]) => (
                      <button key={c} onClick={() => runCommand(c)}
                        className={cx("inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-mono text-[11px] transition",
                          t === "emerald" ? "border-emerald-200 text-emerald-700 hover:bg-emerald-50" : t === "indigo" ? "border-indigo-200 text-indigo-700 hover:bg-indigo-50" : "border-zinc-200 text-zinc-600 hover:bg-zinc-50")}>
                        <Icon className="h-3 w-3" />{c}
                      </button>
                    ))}
                  </div>
                  <div className="relative">
                    {cmdMatches.length > 0 && (
                      <ul className="absolute bottom-full left-0 mb-2 w-60 overflow-hidden rounded-xl border border-zinc-200 bg-white text-sm shadow-lg" role="listbox" aria-label="Commands">
                        {cmdMatches.map(c => <li key={c}><button onClick={() => runCommand(c)} className="flex w-full items-center gap-2 px-3 py-2 text-left font-mono text-xs hover:bg-zinc-50"><Zap className="h-3 w-3 text-zinc-400" />{c}</button></li>)}
                      </ul>
                    )}
                    <div className="flex items-end gap-2 rounded-xl border border-zinc-200 bg-zinc-50 p-1.5 focus-within:border-zinc-400 focus-within:bg-white">
                      <button className="p-1.5 text-zinc-400 hover:text-zinc-700" aria-label="Attach"><Paperclip className="h-4 w-4" /></button>
                      <textarea ref={inputRef} rows={1} value={draft} onChange={e => setDraft(e.target.value)}
                        onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
                        placeholder={`Message ${manager ? ME.name.split(" ")[0] : sel.manager.name.split(" ")[0]} · type / for commands`} aria-label="Message"
                        className="max-h-28 min-h-[36px] flex-1 resize-none bg-transparent px-1 py-2 text-sm outline-none" />
                      <button onClick={send} disabled={!draft.trim()} aria-label="Send" className="grid h-9 w-9 place-items-center rounded-lg bg-zinc-900 text-white transition hover:bg-zinc-700 disabled:bg-zinc-200 disabled:text-zinc-400"><Send className="h-4 w-4" /></button>
                    </div>
                    <p className="mt-1.5 flex items-center gap-1 text-[10px] text-zinc-400"><CornerDownLeft className="h-3 w-3" />Enter to send · Shift+Enter for a new line · Esc to close</p>
                  </div>
                </div>
              </>
            ) : (
              <Dossier sel={sel} internal={internal} manager={manager} stage={stages[sel.id] ?? -1} setStage={s => setStages(S => ({ ...S, [sel.id]: s }))} />
            )}
          </>
        )}
      </aside>
    </div>
  );
}

function OpportunityCard({ j, internal, manager, list, open, saved, msgCount, unread, stage, onOpen, onSave }) {
  const stageLabel = stage >= 0 ? STAGES[stage].replace("Offer / Transfer", internal ? "Transfer" : "Offer") : null;
  return (
    <article tabIndex={0} onClick={() => onOpen("chat")} onKeyDown={e => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); onOpen("chat"); } }}
      aria-label={`${j.title}, ${internal ? j.dept : j.company}`}
      className={cx("group flex cursor-pointer flex-col rounded-2xl border bg-white transition duration-200 outline-none focus-visible:ring-2 focus-visible:ring-zinc-900",
        list ? "md:flex-row md:items-stretch" : "",
        open ? (internal ? "border-indigo-300 shadow-[0_0_0_3px_rgba(99,102,241,0.12)]" : "border-emerald-300 shadow-[0_0_0_3px_rgba(16,185,129,0.12)]")
          : "border-zinc-200 hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-[0_12px_32px_-16px_rgba(24,24,27,0.25)]")}>
      <div className={cx("flex flex-1 flex-col p-5", list && "md:flex-row md:gap-6")}>
        <div className={cx("min-w-0", list ? "md:w-[42%]" : "")}>
          {/* header: company / department */}
          <div className="flex items-start gap-3">
            {internal ? <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100"><Building2 className="h-5 w-5" /></span>
              : <span className={cx("grid h-11 w-11 shrink-0 place-items-center rounded-xl text-sm font-bold text-white", j.logoBg)}>{j.logo}</span>}
            <div className="min-w-0 flex-1">
              {internal ? <span className="inline-flex items-center rounded-md border border-indigo-100 bg-indigo-50/70 px-1.5 py-0.5 text-[11px] font-medium text-indigo-700">{j.dept}</span>
                : <p className="flex items-center gap-1 text-[13px] font-medium text-zinc-700">{j.company}<BadgeCheck className="h-3.5 w-3.5 text-emerald-500" aria-label="Verified company" /></p>}
              <p className="mt-0.5 font-mono text-[10px] text-zinc-400">{j.id}{internal ? " · " + j.team : " · " + j.posted + " ago"}</p>
            </div>
            <button onClick={e => { e.stopPropagation(); onSave(); }} aria-label={saved ? "Unsave" : "Save"} aria-pressed={saved}
              className="-mr-1 -mt-1 rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-800">{saved ? <BookmarkCheck className="h-4 w-4 text-zinc-900" /> : <Bookmark className="h-4 w-4" />}</button>
          </div>
          <h3 className="mt-4 text-[17px] font-semibold leading-snug tracking-tight text-zinc-900">{j.title}</h3>
          {internal ? (
            <p className="mt-1.5"><span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2 py-0.5 text-xs font-semibold text-violet-700 ring-1 ring-violet-100"><TrendingUp className="h-3 w-3" />{j.from} → {j.to}</span>
              <span className="ml-2 text-xs text-zinc-500">{j.to !== j.from ? "Level-up role" : "Lateral move"}</span></p>
          ) : (
            <p className="mt-1.5 text-sm"><span className="font-semibold text-zinc-900">{j.comp}</span><span className="ml-2 inline-flex items-center gap-1 text-xs text-zinc-500"><MapPin className="h-3 w-3" />{j.place}</span></p>
          )}
        </div>

        <div className={cx("min-w-0 flex-1", list ? "mt-4 md:mt-0" : "mt-4")}>
          {internal ? (
            <>
              <div className="rounded-xl border border-indigo-100 bg-gradient-to-br from-indigo-50/80 to-violet-50/50 p-3">
                <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-indigo-500"><Target className="h-3 w-3" />Lattice team OKR</p>
                <p className="mt-1 text-[13px] font-medium leading-snug text-indigo-900">{j.okr}</p>
                <div className="mt-2 flex items-center gap-2"><div className="h-1 flex-1 rounded-full bg-white"><div className="h-1 rounded-full bg-indigo-400" style={{ width: j.okrPct + "%" }} /></div><span className="text-[10px] font-medium tabular-nums text-indigo-700">{j.okrPct}%</span></div>
              </div>
              <div className="mt-4"><Meter value={j.match} tone="indigo" label="Lattice competency fit" /></div>
            </>
          ) : (
            <>
              <div className="flex flex-wrap gap-1.5">{j.stack.map(s => <Verified key={s}>{s}</Verified>)}</div>
              <div className="mt-4"><Meter value={j.fit} label={manager ? "Candidate fit" : "Proof-of-Work fit"} /></div>
            </>
          )}
        </div>
      </div>

      {/* footer: manager + CTA */}
      <div className={cx("flex items-center gap-3 border-t border-zinc-100 px-5 py-3.5", list && "md:w-[34%] md:flex-col md:items-stretch md:justify-center md:border-l md:border-t-0")}>
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <Avatar initials={j.manager.initials} className="h-7 w-7" />
          <div className="min-w-0 text-xs leading-tight">
            <p className="truncate font-medium text-zinc-800">{j.manager.name}</p>
            {j.manager.mutual ? <p className={cx("mt-0.5 inline-flex max-w-full items-center gap-1 truncate rounded-full px-1.5 py-px text-[10px] font-medium", internal ? "bg-indigo-50 text-indigo-700" : "bg-emerald-50 text-emerald-700")}><Users className="h-2.5 w-2.5 shrink-0" /><span className="truncate">{j.manager.mutual}</span></p>
              : <p className="truncate text-zinc-500">{j.manager.role}</p>}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {stageLabel && <span className="hidden rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-medium text-zinc-600 sm:inline">{stageLabel}</span>}
          {internal ? (
            msgCount ? <Cta onClick={() => onOpen("chat")} tone="dark">Open Thread{unread ? ` (${unread})` : ""}</Cta>
              : <Cta onClick={() => onOpen("chat", "/lattice-snapshot")} tone="indigo"><Layers className="h-3.5 w-3.5" />Share Lattice Snapshot</Cta>
          ) : (
            msgCount ? <Cta onClick={() => onOpen("chat")} tone="dark">View Active Thread ({msgCount})</Cta>
              : <Cta onClick={() => onOpen("chat", "/share-work")} tone="emerald"><Github className="h-3.5 w-3.5" />Pitch with Work</Cta>
          )}
        </div>
      </div>
    </article>
  );
}
function Cta({ children, onClick, tone }) {
  const t = tone === "dark" ? "bg-zinc-900 text-white hover:bg-zinc-700" : tone === "indigo" ? "bg-indigo-600 text-white hover:bg-indigo-500" : "bg-emerald-600 text-white hover:bg-emerald-500";
  return <button onClick={e => { e.stopPropagation(); onClick(); }} className={cx("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold transition", t)}>{children}</button>;
}

function Dossier({ sel, internal, manager, stage, setStage }) {
  const comps = internal ? sel.comps : [["Frontend craft", 4, 4], ["Systems design", 3, 4], ["Collaboration", 5, 4], ["Ownership", 4, 4]];
  const pct = internal ? sel.okrPct : 75;
  return (
    <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
      <div>
        <div className="mb-2 flex items-center justify-between"><p className="text-xs font-semibold uppercase tracking-wide text-zinc-400">Proof-of-work</p><span className="text-[11px] text-zinc-500">GitHub · Figma · Launchpad</span></div>
        <div className="grid grid-cols-2 gap-2">
          {PROOF.map(p => (
            <div key={p.name} className="rounded-xl border border-zinc-200 bg-white p-3 transition hover:border-zinc-300">
              <div className="flex items-center gap-1.5 text-[11px] text-zinc-500">
                {p.kind === "figma" ? <Figma className="h-3 w-3 text-violet-600" /> : p.kind === "launch" ? <Zap className="h-3 w-3 text-amber-500" /> : <Github className="h-3 w-3" />}
                {p.lang}{p.verified && <BadgeCheck className="ml-auto h-3.5 w-3.5 text-emerald-500" aria-label="Verified" />}
              </div>
              <p className="mt-1 text-sm font-semibold text-zinc-900">{p.name}</p>
              <p className="line-clamp-2 text-[11px] text-zinc-500">{p.desc}</p>
              <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-zinc-500"><Star className="h-3 w-3" />{p.stars}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50 via-white to-violet-50 p-4">
        <div className="flex items-center gap-2"><Layers className="h-4 w-4 text-indigo-600" /><p className="text-sm font-semibold text-indigo-900">Lattice alignment</p>
          <span className="ml-auto rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-indigo-700 ring-1 ring-indigo-200">{internal ? `${sel.from} → ${sel.to}` : "IC4 equivalent"}</span></div>
        <div className="mt-3 flex items-center gap-4">
          <div className="relative grid h-16 w-16 place-items-center">
            <svg viewBox="0 0 36 36" className="h-16 w-16 -rotate-90"><circle cx="18" cy="18" r="15.5" fill="none" stroke="#e0e7ff" strokeWidth="3.5" />
              <circle cx="18" cy="18" r="15.5" fill="none" stroke="#6366f1" strokeWidth="3.5" strokeLinecap="round" strokeDasharray={`${(pct / 100) * 97.4} 97.4`} /></svg>
            <span className="absolute text-sm font-semibold text-indigo-900">{pct}%</span>
          </div>
          <div className="text-xs text-zinc-600"><p className="font-medium text-zinc-800">{internal ? "Team OKR completion" : "Personal OKRs this quarter"}</p><p className="mt-0.5">{internal ? sel.okr : "3 of 4 key results on track · last review: Exceeds"}</p></div>
        </div>
        <p className="mt-4 text-[11px] font-semibold uppercase tracking-wide text-indigo-500">Growth matrix</p>
        <div className="mt-2 space-y-2">
          {comps.map(([name, cur, target]) => (
            <div key={name} className="flex items-center gap-2 text-xs">
              <span className="w-28 shrink-0 text-zinc-700">{name}</span>
              <div className="flex flex-1 gap-1" aria-label={`${name}: level ${cur} of 5, target ${target}`}>
                {[1, 2, 3, 4, 5].map(n => <span key={n} className={cx("h-2 flex-1 rounded-sm", n <= cur ? "bg-indigo-500" : n <= target ? "bg-indigo-200 ring-1 ring-inset ring-indigo-300" : "bg-zinc-100")} />)}
              </div>
              <span className={cx("w-12 text-right text-[10px] font-medium", cur >= target ? "text-emerald-600" : "text-violet-600")}>{cur >= target ? "Met" : `+${target - cur} gap`}</span>
            </div>
          ))}
        </div>
        <p className="mt-4 text-[11px] font-semibold uppercase tracking-wide text-indigo-500">Pipeline</p>
        <div className="mt-2 flex items-center gap-1">
          {STAGES.map((s, i) => {
            const label = i === 2 ? (internal ? "Transfer" : "Offer") : s, done = stage >= i, next = stage + 1 === i;
            return (
              <React.Fragment key={s}>
                <button onClick={() => manager && setStage(i)} disabled={!manager}
                  title={manager ? `Move to ${label}` : "Only the hiring manager can move stages"}
                  className={cx("inline-flex flex-1 items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium transition",
                    done ? "border-emerald-300 bg-emerald-50 text-emerald-700" : next && manager ? "border-indigo-300 bg-white text-indigo-700 hover:bg-indigo-50" : "border-zinc-200 bg-white text-zinc-400",
                    !manager && "cursor-default")}>
                  {done ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Circle className="h-3.5 w-3.5" />}{label}
                </button>
                {i < 2 && <ChevronRight className="h-3.5 w-3.5 shrink-0 text-zinc-300" />}
              </React.Fragment>
            );
          })}
        </div>
        <p className="mt-2 text-[11px] text-zinc-500">{manager ? "Click a stage to move this person forward." : stage < 0 ? "Not in a pipeline yet. Send a note to start an intro." : `You're at ${STAGES[stage].replace("Offer / Transfer", internal ? "Transfer" : "Offer")}. Switch to Hiring Manager View to move stages.`}</p>
      </div>

      <div className="rounded-2xl border border-zinc-200 p-4">
        <p className="flex items-center gap-1.5 text-sm font-semibold"><LineChart className="h-4 w-4 text-emerald-600" />Signals</p>
        <ul className="mt-2 space-y-1.5 text-xs text-zinc-600">
          <li className="flex items-center gap-2"><BadgeCheck className="h-3.5 w-3.5 text-emerald-500" />4 of 6 projects verified from source</li>
          <li className="flex items-center gap-2"><Users className="h-3.5 w-3.5 text-emerald-500" />{sel.manager.mutual || "No warm intro yet"}</li>
          <li className="flex items-center gap-2"><ArrowRight className="h-3.5 w-3.5 text-indigo-500" />{internal ? `Closest gap: ${(sel.comps.find(c => c[1] < c[2]) || ["none"])[0]}` : "Strongest match: " + sel.stack[0].replace(" Verified", "")}</li>
        </ul>
      </div>
    </div>
  );
}
