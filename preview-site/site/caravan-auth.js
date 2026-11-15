/* Caravan accounts on Supabase (browser side).
   Load after supabase-js:  <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js"></script>
   Then: CaravanAuth.init({ url: 'https://<project>.supabase.co', key: '<publishable (anon) key>' })
   The publishable key is meant to be public; never put the service_role key in a web page. */
(function () {
  var sb = null, cfgRedirect = '';
  var FIELDS = { segment: 'segment', first: 'first_name', last: 'last_name', country: 'country', school: 'school', degree: 'degree',
    gradYear: 'grad_year', major: 'major', field: 'field', myHobbies: 'hobbies', myOrgs: 'orgs', mySkills: 'skills', myInterests: 'interests',
    myEthnicity: 'ethnicity', showInCommunity: 'show_in_community', chatLang: 'language' };

  var base = '', key = '';
  function init(cfg) { base = cfg.url; key = cfg.key; cfgRedirect = cfg.redirect || ''; sb = window.supabase.createClient(cfg.url, cfg.key); return sb; }
  // Links in emails go to cfg.redirect (the live site). Without one, Supabase uses the project's Site URL.
  function here(path) { return cfgRedirect ? cfgRedirect + (path || '') : undefined; }
  // Can this page reach Supabase at all? Resolves true/false, never rejects.
  function ping() {
    return fetch(base + '/auth/v1/settings', { headers: { apikey: key } }).then(function (r) { return r.ok; }).catch(function () { return false; });
  }
  function friendly(e) {
    var m = (e && e.message) || '';
    if (/Invalid login credentials/i.test(m)) return 'That email and password don’t match an account.';
    if (/Email not confirmed/i.test(m)) return 'Confirm your email first. We sent you a link when you signed up.';
    if (/already registered/i.test(m)) return 'There’s already an account with that email. Log in instead.';
    if (/Password should be/i.test(m)) return 'Choose a stronger password.';
    return m || 'Something went wrong. Try again.';
  }
  function wrap(p) { return p.then(function (r) { if (r.error) throw new Error(friendly(r.error)); return r.data; }); }

  // ---- accounts ----
  // The sign-up details travel with the new account; a database trigger copies them into profiles right away,
  // so the profile exists before the email is confirmed and on any device.
  function signUp(email, password, profile, unitid) {
    var p = profile || {}, data = {};
    [['first', 'first_name'], ['last', 'last_name'], ['segment', 'segment'], ['country', 'country'], ['school', 'school'], ['degree', 'degree'],
     ['gradYear', 'grad_year'], ['major', 'major'], ['field', 'field']].forEach(function (k) { if (p[k[0]]) data[k[1]] = String(p[k[0]]); });
    if (unitid) data.school_unitid = String(unitid);
    data.show_in_community = p.showInCommunity === false ? 'false' : 'true';   // public by default; students can hide it in My profile
    return wrap(sb.auth.signUp({ email: email, password: password, options: { emailRedirectTo: here('?confirmed=1'), data: data } }));
  }
  function logIn(email, password) { return wrap(sb.auth.signInWithPassword({ email: email, password: password })); }
  function withProvider(provider) { return wrap(sb.auth.signInWithOAuth({ provider: provider, options: { redirectTo: here() } })); } // 'google' | 'apple'
  function logOut() { return wrap(sb.auth.signOut()); }
  function session() { return sb.auth.getSession().then(function (r) { return r.data.session; }); }
  function onChange(fn) { return sb.auth.onAuthStateChange(function (event, s) { fn(event, s); }); } // event 'PASSWORD_RECOVERY' -> show "Choose a new password"

  // ---- forgot password ----
  // Supabase sends the email (via your email service once SMTP is set) and always answers the same way, whether or not the account exists.
  function sendReset(email) { return wrap(sb.auth.resetPasswordForEmail(email, { redirectTo: here('?reset=1') })); }
  function setNewPassword(pw) { return wrap(sb.auth.updateUser({ password: pw })); }

  // ---- profile ----
  function toRow(s, uid, unitid) {
    var r = { id: uid, school_unitid: unitid || null };
    Object.keys(FIELDS).forEach(function (k) { if (k in s) r[FIELDS[k]] = s[k] == null ? null : s[k]; });
    return r;
  }
  function fromRow(r) {
    var s = {}; Object.keys(FIELDS).forEach(function (k) { if (r[FIELDS[k]] != null) s[k] = r[FIELDS[k]]; });
    s.verified = !!(r.verified_school_unitid && r.verified_school_unitid === r.school_unitid);
    return s;
  }
  function loadProfile() {
    return session().then(function (ses) {
      if (!ses) return null;
      return wrap(sb.from('profiles').select('*').eq('id', ses.user.id).maybeSingle()).then(function (r) { return r ? fromRow(r) : null; });
    });
  }
  function schoolId(name) {
    if (!name) return Promise.resolve(null);
    return wrap(sb.from('schools').select('unitid').eq('name', name).limit(1)).then(function (r) { return r && r[0] ? r[0].unitid : null; });
  }
  function saveProfile(s, unitid) {
    return session().then(function (ses) {
      if (!ses) throw new Error('Log in to save your profile.');
      var u = typeof unitid === 'number' ? Promise.resolve(unitid) : schoolId(unitid || s.school);
      return u.then(function (id) {
        var row = toRow(s, ses.user.id, id);
        return wrap(sb.from('profiles').upsert(row)).catch(function (e) {
          // language.sql not run yet: save everything else (the language stays in this browser)
          if (/language/.test(String(e && e.message)) && 'language' in row) { delete row.language; return wrap(sb.from('profiles').upsert(row)); }
          throw e;
        });
      });
    });
  }
  function members(limit) { return wrap(sb.from('members').select('*').limit(limit || 500)); }

  // ---- school email check ----
  function sendSchoolLink(schoolEmail) {
    return wrap(sb.functions.invoke('school-verify', { body: { action: 'send', email: schoolEmail } }));
  }


  // ---- Claude (through the ask-claude server function; the API key never reaches the browser) ----
  function ask(input, opts) {
    opts = opts || {};
    return callClaude({ input: input, system: opts.system, maxTokens: opts.maxTokens });
  }
  // Ask Caravan live web search: { question, school, domains, history, profile } -> { official, students, searched }
  function webAsk(w) { return callClaude({ web: w }); }
  // Caravan's page text in the student's language: { lang, texts } -> { translations } (shared cache on the server)
  function translate(lang, texts) { return callClaude({ translate: { lang: lang, texts: texts } }); }
  function callClaude(body) {
    if (!sb) return Promise.reject({ code: 'unavailable', message: 'Accounts aren’t connected.' });
    return session().then(function (ses) {
      if (!ses) throw { code: 'not_signed_in', message: 'Log in to use this.' };
      return sb.functions.invoke('ask-claude', { body: body });
    }).then(function (r) {
      if (!r.error) return r.data;
      var ctx = r.error.context;
      if (ctx && typeof ctx.json === 'function') {
        return ctx.json().catch(function () { return {}; }).then(function (b) {
          var code = b.code || (ctx.status === 404 ? 'unavailable' : 'error');
          throw { code: code, message: b.message || 'Claude isn’t available right now.' };
        });
      }
      throw { code: 'unavailable', message: 'Claude isn’t available on this site yet.' };
    });
  }

  window.CaravanAuth = { client: function () { return sb; }, init: init, ping: ping, ask: ask, webAsk: webAsk, translate: translate, signUp: signUp, logIn: logIn, withProvider: withProvider, logOut: logOut, session: session, onChange: onChange,
    sendReset: sendReset, setNewPassword: setNewPassword, loadProfile: loadProfile, saveProfile: saveProfile, members: members, sendSchoolLink: sendSchoolLink };
})();
