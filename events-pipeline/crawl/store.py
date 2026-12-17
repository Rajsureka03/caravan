"""SQLite store keyed by canonical_id (Dec 17, 2026). Idempotent: running the same scrape twice changes nothing.

Tables
  events     one row per canonical event (the canonical schema + first_seen/updated_at/archived)
  sightings  one row per source record (platform + the source's own link) -> canonical_id

Upsert rules
  * A source record seen before keeps its row: a changed time or venue updates that row (its canonical_id is
    recomputed) instead of adding a second card.
  * A new record matching an existing event (same canonical_id, or same title at the same minute) joins that event as
    another sighting, and fills fields the event was missing.
  * archive(now) marks events whose end (or start) is past; they are kept for history but never exported.
"""
import json
import os
import sqlite3
from datetime import datetime, timezone

from . import canonical as C

COLS = ['canonical_id', 'title', 'description', 'details_md', 'start_time', 'end_time', 'location_type', 'venue_name', 'address',
        'city', 'state', 'price_type', 'price_amount', 'source_platform', 'registration_url', 'tags']
FILLABLE = ['description', 'details_md', 'end_time', 'location_type', 'venue_name', 'address', 'city', 'state', 'price_type', 'price_amount']
SCHEMA = '''
create table if not exists events (
  canonical_id text primary key, title text not null, description text, details_md text,
  start_time text not null, end_time text, start_utc text not null, title_start text not null,
  location_type text, venue_name text, address text, city text, state text,
  price_type text, price_amount real, source_platform text not null, registration_url text, tags text not null default '[]',
  metro text, first_seen text not null, updated_at text not null, archived integer not null default 0
);
create index if not exists events_ts on events(title_start);
create table if not exists sightings (
  source_key text primary key, canonical_id text not null, platform text not null, url text, source_label text, seen_at text not null
);
create index if not exists sightings_cid on sightings(canonical_id);
'''


def _now():
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


class Store:
    def __init__(self, path):
        os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
        self.db = sqlite3.connect(path)
        self.db.row_factory = sqlite3.Row
        self.db.executescript(SCHEMA)

    def close(self):
        self.db.commit()
        self.db.close()

    def _row(self, cid):
        return self.db.execute('select * from events where canonical_id=?', (cid,)).fetchone()

    def upsert(self, ev, source_key, metro, source_label=''):
        """-> 'new' | 'updated' | 'unchanged' | 'merged' (joined an existing event from another source)."""
        now = _now()
        sd = C.parse_time(ev['start_time'])
        ts = C.title_start_key(ev['title'], sd)
        vals = dict(ev, tags=json.dumps(ev['tags']), start_utc=C.utc_minute(sd), title_start=ts, metro=metro)
        seen = self.db.execute('select canonical_id from sightings where source_key=?', (source_key,)).fetchone()
        cid = ev['canonical_id']
        result, moved = None, False
        if seen and seen['canonical_id'] != cid and self._row(seen['canonical_id']):
            old = seen['canonical_id']
            others = self.db.execute('select count(*) from sightings where canonical_id=? and source_key<>?', (old, source_key)).fetchone()[0]
            if others == 0 and not self._row(cid):
                self.db.execute('update events set canonical_id=? where canonical_id=?', (cid, old))     # time/venue moved
                self.db.execute('update sightings set canonical_id=? where canonical_id=?', (cid, old))
                result, moved = 'updated', True
        if not self._row(cid):
            twin = self.db.execute('select canonical_id from events where title_start=? and archived=0', (ts,)).fetchone()
            if twin and not seen:
                cid = twin['canonical_id']                                   # cross-posted copy with a different venue spelling
        row = self._row(cid)
        if row is None:
            self.db.execute('insert into events (%s, start_utc, title_start, metro, first_seen, updated_at) values (%s)'
                            % (', '.join(COLS), ', '.join('?' * (len(COLS) + 5))),
                            [vals[c] for c in COLS] + [vals['start_utc'], ts, metro, now, now])
            result = 'new'
        else:
            same_source = seen is not None and (moved or seen['canonical_id'] == cid)
            changes = {}
            for c in COLS[1:]:
                if c == 'source_platform' or (c == 'registration_url' and not same_source):
                    continue
                new, old = vals[c], row[c]
                if same_source:
                    if new != old and (new not in (None, '', '[]') or c in ('end_time',)):
                        changes[c] = new
                elif c in FILLABLE and old in (None, '') and new not in (None, ''):
                    changes[c] = new
            if same_source:
                changes.update(start_utc=vals['start_utc'], title_start=ts) if changes else None
            if row['archived'] and same_source:
                changes['archived'] = 0
            if changes:
                changes['updated_at'] = now
                self.db.execute('update events set %s where canonical_id=?' % ', '.join('%s=?' % k for k in changes),
                                list(changes.values()) + [cid])
            result = result or ('updated' if changes and same_source else 'merged' if not same_source else 'unchanged')
        self.db.execute('insert into sightings (source_key, canonical_id, platform, url, source_label, seen_at) values (?,?,?,?,?,?) '
                        'on conflict(source_key) do update set canonical_id=excluded.canonical_id, url=excluded.url, seen_at=excluded.seen_at',
                        (source_key, cid, ev['source_platform'], ev['registration_url'], source_label, now))
        return result

    def archive(self, now=None):
        now = (now or datetime.now(timezone.utc)).astimezone(timezone.utc)
        n = 0
        for r in self.db.execute('select canonical_id, start_time, end_time from events where archived=0').fetchall():
            last = C.parse_time(r['end_time'] or r['start_time'])
            if last is None or last < now:
                self.db.execute('update events set archived=1, updated_at=? where canonical_id=?', (_now(), r['canonical_id']))
                n += 1
        return n

    def drop_matching(self, rx):
        """Delete events (and their sightings) whose title matches rx. Returns how many."""
        ids = [r['canonical_id'] for r in self.db.execute('select canonical_id, title from events').fetchall() if rx.search(r['title'] or '')]
        for cid in ids:
            self.db.execute('delete from sightings where canonical_id=?', (cid,))
            self.db.execute('delete from events where canonical_id=?', (cid,))
        self.db.commit()
        return len(ids)

    def active(self, metro=None):
        q = 'select * from events where archived=0' + (' and metro=?' if metro else '') + ' order by start_utc'
        rows = self.db.execute(q, (metro,) if metro else ()).fetchall()
        out = []
        for r in rows:
            d = {c: r[c] for c in COLS}
            d['tags'] = json.loads(r['tags'] or '[]')
            d['metro'] = r['metro']
            d['sources'] = [dict(s) for s in self.db.execute(
                'select platform, url, source_label from sightings where canonical_id=? order by seen_at', (r['canonical_id'],))]
            out.append(d)
        return out

    def counts(self):
        return {'events': self.db.execute('select count(*) from events').fetchone()[0],
                'active': self.db.execute('select count(*) from events where archived=0').fetchone()[0],
                'sightings': self.db.execute('select count(*) from sightings').fetchone()[0]}
