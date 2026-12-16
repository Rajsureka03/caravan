import type { EventItem, SocialGroup } from './types';

/**
 * Invented events and groups for the preview (Dec 16, 2026), labelled Sample wherever they show. Dates are relative to
 * now so they always read as upcoming. Real events come from the Events tab's data when this is wired.
 */
export function sampleEvents(now = Date.now()): EventItem[] {
  const at = (d: number, h: number) => { const t = new Date(now); t.setDate(t.getDate() + d); t.setHours(h, 0, 0, 0); return t.toISOString(); };
  const e = (x: Omit<EventItem, 'sample'>): EventItem => ({ ...x, sample: true });
  return [
    e({ id: 'ev1', title: 'Pre-departure Q&A: your first week in the US', kind: 'orientation', city: null, where: 'Online', when: at(3, 19), going: 240, stages: ['pre-arrival'], countries: [], interests: [] }),
    e({ id: 'ev2', title: 'Visa interview prep with current students', kind: 'workshop', city: null, where: 'Online', when: at(6, 10), going: 180, stages: ['pre-arrival'], countries: ['India', 'Nigeria', 'Vietnam'], interests: [] }),
    e({ id: 'ev3', title: 'New-student welcome walk', kind: 'orientation', city: 'new york', where: 'Washington Square Park', when: at(9, 16), going: 95, stages: ['just-arrived'], countries: [], interests: [] }),
    e({ id: 'ev4', title: 'Roommate and housing mixer', kind: 'housing-mixer', city: 'new york', where: 'Brooklyn Commons', when: at(5, 18), going: 70, stages: ['pre-arrival', 'just-arrived'], countries: [], interests: [] }),
    e({ id: 'ev5', title: 'Desi Hack Night', kind: 'cultural', city: 'new york', where: 'Tandon MakerSpace', when: at(4, 19), going: 64, stages: [], countries: ['India'], interests: ['Hackathons'] }),
    e({ id: 'ev6', title: 'Lunar New Year potluck', kind: 'cultural', city: 'new york', where: 'Kimmel Center', when: at(12, 18), going: 120, stages: [], countries: ['China', 'South Korea', 'Vietnam'], interests: ['Potlucks'] }),
    e({ id: 'ev7', title: 'Afrobeats night', kind: 'cultural', city: 'atlanta', where: 'Midtown', when: at(7, 21), going: 210, stages: [], countries: ['Nigeria', 'Ghana'], interests: ['Afrobeats'] }),
    e({ id: 'ev8', title: 'Opening a bank account without an SSN', kind: 'workshop', city: null, where: 'Online', when: at(2, 12), going: 310, stages: ['pre-arrival', 'just-arrived'], countries: [], interests: [] }),
    e({ id: 'ev9', title: 'Weekend cricket in Prospect Park', kind: 'social', city: 'new york', where: 'Prospect Park Parade Ground', when: at(8, 10), going: 26, stages: [], countries: [], interests: ['Cricket'] }),
    e({ id: 'ev10', title: 'Austin housing mixer for spring arrivals', kind: 'housing-mixer', city: 'austin', where: 'West Campus', when: at(10, 18), going: 40, stages: ['pre-arrival', 'just-arrived'], countries: [], interests: [] }),
    e({ id: 'ev11', title: 'OPT and first-job workshop', kind: 'workshop', city: null, where: 'Online', when: at(14, 13), going: 150, stages: ['settled'], countries: [], interests: [] }),
    e({ id: 'ev12', title: 'Indie film night', kind: 'social', city: 'new york', where: 'Film Forum', when: at(11, 20), going: 18, stages: [], countries: [], interests: ['Indie film'] }),
  ];
}

const g = (x: Omit<SocialGroup, 'sample'>): SocialGroup => ({ ...x, sample: true });
export const SAMPLE_GROUPS: SocialGroup[] = [
  g({ id: 'g1', name: 'Indian students in NYC', blurb: 'Housing leads, festivals, chai meetups', members: 1840, city: 'new york', countries: ['India'], interests: [], stages: [] }),
  g({ id: 'g2', name: 'Spring ’27 arrivals', blurb: 'Everyone landing in January, all schools', members: 620, city: null, countries: [], interests: [], stages: ['pre-arrival'] }),
  g({ id: 'g3', name: 'Brooklyn roommate search', blurb: 'Rooms, sublets and roommate intros', members: 930, city: 'new york', countries: [], interests: [], stages: ['pre-arrival', 'just-arrived'] }),
  g({ id: 'g4', name: 'NYC hackathon crew', blurb: 'Teams for weekend hackathons', members: 410, city: 'new york', countries: [], interests: ['Hackathons'], stages: [] }),
  g({ id: 'g5', name: 'African Students Union, Atlanta', blurb: 'Potlucks, mentoring and Afrobeats nights', members: 760, city: 'atlanta', countries: ['Nigeria', 'Ghana'], interests: ['Afrobeats', 'Potlucks'], stages: [] }),
  g({ id: 'g6', name: 'Street food explorers', blurb: 'One new cuisine every weekend', members: 380, city: 'new york', countries: [], interests: ['Street food'], stages: [] }),
  g({ id: 'g7', name: 'Korean students in the US', blurb: 'Online, all cities', members: 1220, city: null, countries: ['South Korea'], interests: [], stages: [] }),
];
