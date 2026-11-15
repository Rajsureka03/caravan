// Offline demo: a scripted answer with the same events the real engine sends. Nothing leaves the machine.
import type { AskInput, Identity, Provider, StreamEvent } from './types.js';

const OFFICIAL = `[[OFFICIAL]]
You can work on campus up to **20 hours a week** while classes are in session, and full time during official breaks.

1. Find a job through **Handshake** or the student employment office.
2. Apply for a Social Security number at the **SSA office** once you have the offer letter.
3. Tell your international office (DSO) before you start, so your record stays correct.

> Off-campus work needs separate permission (CPT or OPT). Don't start without it.

[[STUDENTS]]
- Library and dining jobs open first, usually in the **first two weeks** of the semester.
- Research assistant roles come from emailing professors directly.

[[GENERAL]]
Here's a quick way to track your hours each week:

\`\`\`python
hours = [6, 5, 4, 5]          # shifts this week
assert sum(hours) <= 20, "over the F-1 limit"
print(f"{sum(hours)} of 20 hours used")
\`\`\``;

const sleep = (ms: number, signal: AbortSignal) => new Promise<void>((res) => { const t = setTimeout(res, ms); signal.addEventListener('abort', () => { clearTimeout(t); res(); }, { once: true }); });

export class DemoProvider implements Provider {
  name = 'Demo (offline)';
  constructor(private speed = 1) {}
  async connect(): Promise<Identity> { return { label: 'demo@caravan.local', signedIn: true, school: 'Georgia Institute of Technology' }; }

  async *ask({ signal }: AskInput): AsyncIterable<StreamEvent> {
    const steps: StreamEvent[] = [
      { type: 'status', kind: 'search', detail: 'site:gatech.edu on-campus jobs international students', n: 1 },
      { type: 'status', kind: 'fetch', detail: 'https://oie.gatech.edu/employment', n: 1 },
      { type: 'status', kind: 'search', detail: 'F-1 on-campus employment 20 hours studyinthestates', n: 2 },
    ];
    for (const s of steps) { await sleep(350 * this.speed, signal); if (signal.aborted) return; yield s; }
    yield { type: 'status', kind: 'writing' };
    for (const piece of OFFICIAL.match(/[^\s]+\s*/g) || []) {
      await sleep(18 * this.speed, signal);
      if (signal.aborted) return;
      yield { type: 'delta', text: piece };
    }
    const strip = (s: string) => s.trim();
    const [, off = '', stu = '', gen = ''] = OFFICIAL.split(/\[\[(?:OFFICIAL|STUDENTS|GENERAL)\]\]/);
    yield { type: 'done', answer: {
      parts: {
        official: { text: strip(off), sources: [{ url: 'https://oie.gatech.edu/employment', title: 'Employment for F-1 students · Office of International Education' }, { url: 'https://studyinthestates.dhs.gov/students/work/working-in-the-united-states', title: 'Working in the United States · Study in the States' }] },
        students: { text: strip(stu).replace(/\*\*/g, ''), sources: [{ url: 'https://www.reddit.com/r/gatech/', title: 'r/gatech' }] },
        general: { text: strip(gen), sources: [] },
      },
      usage: { input: 6120, output: 412 },
    } };
  }
}
