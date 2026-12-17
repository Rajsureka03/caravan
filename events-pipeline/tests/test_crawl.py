"""Tests for the Crawl4AI worker's pure parts: python3 -m unittest discover -s tests (from events-pipeline/)."""
import os
import sys
import tempfile
import unittest
from datetime import datetime, timedelta, timezone

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from crawl import canonical as C, extract as X  # noqa: E402
from crawl.store import Store  # noqa: E402

SOON = (datetime.now(timezone.utc) + timedelta(days=5)).replace(hour=23, minute=0, second=0, microsecond=0)
ISO = SOON.isoformat()

LD_PAGE = '''<html><script type="application/ld+json">{"@context":"https://schema.org","@type":"ItemList","itemListElement":[
 {"@type":"ListItem","position":1,"item":{"@type":"Event","name":"🔥🔥🔥 FREE: Atlanta AI Builders Night 🚀","startDate":"%s",
  "endDate":"%s","eventAttendanceMode":"https://schema.org/OfflineEventAttendanceMode",
  "location":{"@type":"Place","name":"Atlanta Tech Village","address":{"@type":"PostalAddress","streetAddress":"3423 Piedmont Rd NE",
  "addressLocality":"Atlanta","addressRegion":"GA","postalCode":"30305"}},
  "offers":[{"@type":"Offer","price":"0","priceCurrency":"USD","url":"https://www.eventbrite.com/e/ai-builders-123?aff=ebdssbdestsearch"}],
  "url":"https://www.eventbrite.com/e/ai-builders-123?aff=x","description":"Demos from local founders building with LLMs."}},
 {"@type":"ListItem","position":2,"url":"https://www.eventbrite.com/e/other-456"}]}</script></html>''' % (ISO, (SOON + timedelta(hours=2)).isoformat())


class Canonical(unittest.TestCase):
    def test_title_cleaning(self):
        self.assertEqual(C.clean_title('🔥🔥🔥 FREE: Atlanta AI Builders Night 🚀'), 'Atlanta AI Builders Night')
        self.assertEqual(C.clean_title('[NEW] Python Meetup 🐍'), 'Python Meetup')
        self.assertEqual(C.clean_title('Coffee & Code ☕'), 'Coffee & Code')

    def test_canonical_id_ignores_link_tracking_and_case(self):
        sd = C.parse_time(ISO)
        a = C.canonical_id('Atlanta AI Builders Night', sd, 'in_person', 'Atlanta Tech Village', 'https://x.com/a?utm_source=z')
        b = C.canonical_id('atlanta ai builders night!', sd, 'in_person', 'ATLANTA TECH VILLAGE', 'https://y.com/b')
        self.assertEqual(a, b)                  # venue, not the link, identifies an in-person event
        self.assertNotEqual(a, C.canonical_id('Atlanta AI Builders Night', sd + timedelta(hours=1), 'in_person', 'Atlanta Tech Village', ''))

    def test_default_timezone_is_new_york(self):
        self.assertTrue(C.iso_local(C.parse_time('2026-12-20T19:00:00')).endswith('-05:00'))

    def test_price_never_guessed(self):
        self.assertEqual(C.price_from([{'price': '0'}]), ('free', 0.0))
        self.assertEqual(C.price_from([{'lowPrice': '15.00'}]), ('paid', 15.0))
        self.assertEqual(C.price_from(None, None, 'Join us for talks and pizza.'), (None, None))
        self.assertEqual(C.price_from(None, None, 'Admission is free for students.'), ('free', 0.0))

    def test_tags(self):
        self.assertEqual(C.auto_tags('Atlanta AI Builders Night', 'Demos from founders')[:2], ['AI', 'Startup'])


class JsonLd(unittest.TestCase):
    def test_itemlist_events_and_follow_urls(self):
        nodes, urls = X.json_ld_nodes(LD_PAGE)
        self.assertEqual(len(nodes), 1)
        self.assertEqual(urls, ['https://www.eventbrite.com/e/other-456'])
        e = X.from_json_ld(nodes[0], 'https://www.eventbrite.com/d/ga--norcross/events/', 'eventbrite')
        self.assertEqual(e['title'], 'Atlanta AI Builders Night')
        self.assertEqual((e['location_type'], e['venue_name'], e['city'], e['state']), ('in_person', 'Atlanta Tech Village', 'Atlanta', 'GA'))
        self.assertEqual((e['price_type'], e['price_amount']), ('free', 0.0))
        self.assertIn('AI', e['tags'])
        self.assertLessEqual(len(e['description']), 500)

    def test_cancelled_dropped(self):
        n = {'@type': 'Event', 'name': 'Gone', 'startDate': ISO, 'eventStatus': 'https://schema.org/EventCancelled'}
        self.assertIsNone(X.from_json_ld(n, 'https://a.b', 'web'))


class ModelRows(unittest.TestCase):
    PAGE = 'Upcoming at the Library. Teen Coding Club — %s %d, 4:00 PM. Norcross Branch. Free.' % (SOON.strftime('%B'), SOON.day)

    def test_kept_when_backed_by_page(self):
        row = {'title': 'Teen Coding Club', 'start_time': SOON.strftime('%Y-%m-%dT16:00:00'), 'venue_name': 'Norcross Branch', 'price': 'Free'}
        e = X.from_row(row, 'https://lib.example/events', self.PAGE, [], 'web')
        self.assertEqual((e['title'], e['venue_name'], e['price_type']), ('Teen Coding Club', 'Norcross Branch', 'free'))

    def test_invented_rows_dropped(self):
        self.assertIsNone(X.from_row({'title': 'Robotics Expo', 'start_time': ISO}, 'u', self.PAGE, [], 'web'))      # title not on page
        other = (SOON + timedelta(days=9)).strftime('%Y-%m-%dT16:00:00')
        self.assertIsNone(X.from_row({'title': 'Teen Coding Club', 'start_time': other}, 'u', self.PAGE, [], 'web'))  # date not on page

    def test_invented_fields_cleared(self):
        row = {'title': 'Teen Coding Club', 'start_time': SOON.strftime('%Y-%m-%dT16:00:00'), 'venue_name': 'Gas South Arena',
               'price': '$25', 'url': 'https://made.up/rsvp'}
        e = X.from_row(row, 'https://lib.example/events', self.PAGE, ['https://lib.example/x'], 'web')
        self.assertEqual((e['venue_name'], e['price_type'], e['registration_url']), (None, None, 'https://lib.example/events'))


class StoreUpsert(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.s = Store(os.path.join(self.tmp, 'e.db'))

    def ev(self, **kw):
        base = dict(title='Atlanta AI Builders Night', start=ISO, location_type='in_person', venue_name='Atlanta Tech Village',
                    source_platform='eventbrite', registration_url='https://eventbrite.com/e/1', description='Demos.')
        base.update(kw)
        return C.build(**base)

    def test_idempotent(self):
        self.assertEqual(self.s.upsert(self.ev(), 'eventbrite:1', 'Atlanta, GA'), 'new')
        self.assertEqual(self.s.upsert(self.ev(), 'eventbrite:1', 'Atlanta, GA'), 'unchanged')
        self.assertEqual(self.s.counts()['events'], 1)

    def test_changed_time_updates_same_card(self):
        self.s.upsert(self.ev(), 'eventbrite:1', 'Atlanta, GA')
        later = (SOON + timedelta(hours=1)).isoformat()
        self.assertEqual(self.s.upsert(self.ev(start=later, venue_name='ATV Studio B'), 'eventbrite:1', 'Atlanta, GA'), 'updated')
        rows = self.s.active()
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]['venue_name'], 'ATV Studio B')

    def test_cross_posted_copy_merges(self):
        self.s.upsert(self.ev(), 'eventbrite:1', 'Atlanta, GA')
        r = self.s.upsert(self.ev(source_platform='luma', venue_name='Atlanta Tech Village, 3423 Piedmont',
                                  registration_url='https://lu.ma/ai'), 'luma:ai', 'Atlanta, GA')
        self.assertEqual(r, 'merged')
        rows = self.s.active()
        self.assertEqual(len(rows), 1)
        self.assertEqual({x['platform'] for x in rows[0]['sources']}, {'eventbrite', 'luma'})

    def test_archive_past(self):
        self.s.upsert(self.ev(start=(datetime.now(timezone.utc) - timedelta(days=2)).isoformat()), 'x:1', 'Atlanta, GA')
        self.s.upsert(self.ev(title='Future thing'), 'x:2', 'Atlanta, GA')
        self.assertEqual(self.s.archive(), 1)
        self.assertEqual([r['title'] for r in self.s.active()], ['Future thing'])


if __name__ == '__main__':
    unittest.main()


class HumanDates(unittest.TestCase):
    def test_formats(self):
        s, e = C.parse_human('Thursday, December 18, 2026 6:00 PM - 8:00 PM')
        self.assertEqual((s.isoformat(), e.hour), ('2026-12-18T18:00:00-05:00', 20))
        s, _ = C.parse_human('12/20/2026 18:30')
        self.assertEqual(s.isoformat(), '2026-12-20T18:30:00-05:00')
        self.assertEqual(C.parse_human('December 18, 2026'), (None, None))   # no time: not guessed


class VenueNotes(unittest.TestCase):
    def test_board_notices_and_virtual(self):
        e = C.build(title='Lego Robots', start=ISO, venue_name='New venueLilburn Branch', location_type='in_person')
        self.assertEqual(e['venue_name'], 'Lilburn Branch')
        e = C.build(title='Baby Storytime', start=ISO, venue_name='Virtual', location_type='in_person')
        self.assertEqual((e['venue_name'], e['location_type']), (None, 'virtual'))


class DateOnly(unittest.TestCase):
    def test_listing_dates_without_time_are_not_midnight(self):
        n = {'@type': 'Event', 'name': 'Some Party', 'startDate': SOON.strftime('%Y-%m-%d'), 'url': 'https://eventbrite.com/e/1'}
        self.assertTrue(X.date_only(n))
        self.assertIsNone(X.from_json_ld(n, 'https://eventbrite.com/d/x', 'eventbrite'))


class ModelDateOnly(unittest.TestCase):
    def test_model_row_without_time_is_dropped(self):
        d = SOON.strftime('%Y-%m-%d')
        page = 'Festival of Trees ' + d + ' ' + SOON.strftime('%B %d, %Y')
        self.assertIsNone(X.from_row({'title': 'Festival of Trees', 'start_time': d}, 'https://x.org', page, [], 'web', strict=True))


class FullStreetAddress(unittest.TestCase):
    def test_city_not_repeated(self):
        loc = {'@type': 'Place', 'name': 'GT College of Design', 'address': {'streetAddress': '247 4th Street Northwest, Atlanta, GA 30332',
               'addressLocality': 'Atlanta', 'addressRegion': 'GA'}}
        self.assertEqual(X._place(loc)[1], '247 4th Street Northwest, Atlanta, GA 30332')
        loc['address'] = {'streetAddress': '5 Main St', 'addressLocality': 'Norcross', 'addressRegion': 'GA', 'postalCode': '30071'}
        self.assertEqual(X._place(loc)[1], '5 Main St, Norcross, GA 30071')


class Dec17Fixes(unittest.TestCase):
    def setUp(self):
        self.s = Store(os.path.join(tempfile.mkdtemp(), 'e.db'))

    def ev(self, title, start=ISO):
        return C.build(title=title, start=start, location_type='in_person', venue_name='Somewhere', source_platform='eventbrite',
                       registration_url='https://eventbrite.com/e/' + str(abs(hash(title))), description='x')

    def test_promo_rows_removed(self):
        import collect
        self.s.upsert(self.ev('Naughty Holiday Lingerie Party'), 'a', 'Atlanta, GA')
        self.s.upsert(self.ev('Atlanta AI Builders Night'), 'b', 'Atlanta, GA')
        self.assertEqual(self.s.drop_matching(collect.SPAM), 1)
        self.assertEqual([r['title'] for r in self.s.active()], ['Atlanta AI Builders Night'])

    def test_past_events_archived(self):
        self.s.upsert(self.ev('Tonight', ISO), 'a', 'Atlanta, GA')
        self.assertEqual(self.s.archive(now=SOON - timedelta(days=1)), 0)
        self.assertEqual(self.s.archive(now=SOON + timedelta(days=1)), 1)
        self.assertEqual(self.s.active(), [])

    def test_crawled_events_get_room_beyond_the_cap(self):
        import collect
        cal = [{'source': 'Campus', 'start': (SOON + timedelta(hours=i)).isoformat(), 'title': 'c%d' % i} for i in range(200)]
        crawl = [{'source': 'Luma', 'cid': 'x%d' % i, 'start': (SOON + timedelta(days=30, hours=i)).isoformat(), 'title': 'l%d' % i} for i in range(40)]
        out = collect._pick(cal + crawl, 90, 12, per_day=5)
        self.assertEqual(sum(1 for e in out if e.get('cid')), 40)
        self.assertEqual(sum(1 for e in out if not e.get('cid')), 90)
        self.assertEqual(len(collect._pick(cal, 90, 12, per_day=5)), 90)        # cities without crawled events: unchanged


class LumaLinks(unittest.TestCase):
    def test_georgia_events_and_calendars(self):
        state = {'props': {'pageProps': {'initialData': {'data': {'events': [
            {'event': {'api_id': 'evt-1', 'url': 'abc12345', 'geo_address_info': {'region': 'Georgia', 'city_state': 'Atlanta, Georgia'}}, 'calendar': {'slug': 'atlcraftclub'}},
            {'event': {'api_id': 'evt-2', 'url': 'nyc-party', 'geo_address_info': {'region': 'New York'}}, 'calendar': {'slug': 'nycfun'}},
            {'event': {'api_id': 'evt-3', 'url': 'tbilisi', 'geo_address_info': {'region': 'Georgia', 'city_state': 'Tbilisi, Georgia'}}}]}}}}}
        import json
        html = '<script id="__NEXT_DATA__" type="application/json">%s</script>' % json.dumps(state)
        ev, cals = X.luma_links(html)
        self.assertEqual(ev, ['https://luma.com/abc12345'])
        self.assertEqual(cals, ['https://luma.com/atlcraftclub', 'https://luma.com/nycfun'])


class TitleAddress(unittest.TestCase):
    def test_glued_address_cut(self):
        self.assertEqual(C.clean_title('Christkindl Market210 Luckie St Lawrenceville, GA 30046 United States'), 'Christkindl Market')
        self.assertEqual(C.clean_title('Holiday Market at 5 Points, GA 30303'), 'Holiday Market at 5 Points, GA 30303')
        self.assertEqual(C.clean_title('Meetup at 123 Main St, Atlanta, GA 30303'), 'Meetup at 123 Main St, Atlanta, GA 30303')
        self.assertEqual(C.clean_title('Founders Breakfast 2026'), 'Founders Breakfast 2026')
        self.assertEqual(C.clean_title('Top 10 AI Tools for 2027'), 'Top 10 AI Tools for 2027')
