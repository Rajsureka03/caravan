/** A one-event calendar file (.ics, RFC 5545) for "Add to calendar" (Dec 16, 2026). Times are written in UTC. */
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

export function eventIcs(e: { id: string; title: string; start: string; end?: string; venue?: string; url?: string | null }): string {
  const start = new Date(e.start);
  if (isNaN(+start)) throw new Error('bad_start');
  const endD = e.end ? new Date(e.end) : null;
  const end = endD && !isNaN(+endD) && +endD > +start ? endD : new Date(+start + 60 * 60 * 1000);
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Caravan//Events//EN', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
    `UID:${esc(e.id)}@caravan`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`,
    `SUMMARY:${esc(e.title)}`,
    ...(e.venue && e.venue !== 'Not specified' ? [`LOCATION:${esc(e.venue)}`] : []),
    ...(e.url ? [`URL:${e.url}`, `DESCRIPTION:${esc('Event page: ' + e.url)}`] : []),
    'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n');
}

export function downloadIcs(e: Parameters<typeof eventIcs>[0]) {
  const blob = new Blob([eventIcs(e)], { type: 'text/calendar;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = (e.title.replace(/[^\w\- ]+/g, '').trim().slice(0, 60) || 'event') + '.ics';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
