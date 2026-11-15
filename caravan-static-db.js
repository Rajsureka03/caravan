/* Caravan website (Cloudflare / Netlify): read-only stand-in for the claude.ai page database.
   On claude.ai the page gets window.claude from the viewer and this file does nothing. On the Caravan website there is
   no viewer, so events (eventsets/*), jobs (jobsets/*) and their settings are read from static JSON files under ./data/,
   exported from the preview's database. Writes are refused (accounts, likes and saves use Supabase on the website).
   It must be the first script in the website's index.html (preview-site/build-site.sh puts it there).

   Errors (Nov 10, 2026): a 404 means "this document doesn't exist" (normal: events ask for up to 8 split files per school).
   Anything else (network failure, 5xx, broken JSON) is a real error: it's logged with console.error, listed in
   window.CaravanDataErrors, and passed to the onSnapshot error callback / get() rejection, so pages can say what failed
   instead of showing an empty list. */
(function () {
  if (window.claude && window.claude.use) return;
  window.CARAVAN_WEBSITE = true;   // other modules use this to tell the website from the claude.ai preview
  window.CaravanDataErrors = [];
  var cache = {};
  function DataError(path, detail) { this.code = 'data_unavailable'; this.path = path; this.message = 'Couldn’t load ' + path + ' (' + detail + ')'; }
  // resolves to the document's data, or null when the file doesn't exist (404); rejects with DataError on anything else
  function load(path) {
    if (!cache[path]) {
      cache[path] = fetch('./data/' + path + '.json', { cache: 'no-cache' }).then(function (r) {
        if (r.status === 404) return null;
        if (!r.ok) throw new DataError(path, 'HTTP ' + r.status);
        return r.json().catch(function () { throw new DataError(path, 'not valid JSON'); });
      }, function (e) { throw new DataError(path, 'network error: ' + ((e && e.message) || e)); });
      cache[path].catch(function (err) {
        delete cache[path];   // a later retry fetches again
        window.CaravanDataErrors.push({ path: path, message: err.message, at: new Date().toISOString() });
        console.error('Caravan data error:', err.message, err);
      });
    }
    return cache[path];
  }
  function snap(id, d) { return { id: id, exists: d != null, data: function () { return d == null ? undefined : JSON.parse(JSON.stringify(d)); }, metadata: { fromCache: false, hasPendingWrites: false } }; }
  function refuse() { return Promise.reject({ code: 'not_granted', message: 'Read-only on the Caravan website' }); }
  function doc(path) {
    var id = path.split('/').pop();
    return { id: id, path: path,
      get: function () { return load(path).then(function (d) { return snap(id, d); }); },
      onSnapshot: function (next, fail) {
        var on = true;
        load(path).then(function (d) { if (on) next(snap(id, d)); }, function (err) { if (on && typeof fail === 'function') fail(err); });
        return function () { on = false; };
      },
      set: refuse, update: refuse, delete: refuse, acquire: refuse,
      collection: function (p) { return collection(path + '/' + p); } };
  }
  function collection(path) {
    var q = { path: path,
      where: function () { return q; }, orderBy: function () { return q; }, limit: function () { return q; },
      get: function () { return docs(); },
      onSnapshot: function (next, fail) {
        var on = true;
        docs().then(function (s) { if (on) next(s); }, function (err) { if (on && typeof fail === 'function') fail(err); });
        return function () { on = false; };
      },
      doc: function (id) { return doc(path + '/' + id); }, add: refuse };
    function docs() {   // a collection is listed only if ./data/<collection>/index.json names its documents
      // index.json (Cloudflare doesn't serve files whose names start with "_"); _index.json kept for older hosts
      return load(path + '/index').then(function (ids) { return Array.isArray(ids) ? ids : load(path + '/_index'); }).then(function (ids) {
        return Promise.all((Array.isArray(ids) ? ids : []).map(function (id) { return load(path + '/' + id).then(function (d) { return snap(id, d); }); }));
      }).then(function (list) { list = list.filter(function (s) { return s.exists; }); return { docs: list, size: list.length, empty: !list.length, docChanges: function () { return []; }, metadata: { fromCache: false, hasPendingWrites: false } }; });
    }
    return q;
  }
  var db = { doc: doc, collection: collection };
  window.claude = { use: function (name) { return Promise.resolve(name === 'db' ? db : null); } };
})();
