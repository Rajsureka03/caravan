/* Caravan agent client (Nov 29, 2026): the ONE browser client for /api/caravan-agent, used by web and mobile alike.
 * Contract + event shapes: preview-site/src/agent/contract.ts (types for this file: agent-client.d.ts).
 * No dependencies. Inlined into the app by build.py; also loadable in Node for tests (module.exports).
 * What it handles: SSE parsing over fetch, the tool loop (tools run in the page), abort, automatic retry of a step that
 * failed before any tool ran, a session-expired refresh hook, partial-reply extraction while streaming, thread history
 * calls, and resuming after the phone sleeps (watchLifecycle). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CaravanAgentClient = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var RETRYABLE = { upstream_error: 1, busy: 1, server_error: 1, stream_interrupted: 1 };

  /** Incremental SSE parser. Feed it text chunks; returns the complete events seen so far (keeps partial frames in state). */
  function createParser() {
    var buf = '';
    return function feed(chunk) {
      buf += chunk.replace(/\r\n?/g, '\n');
      var out = [], i;
      while ((i = buf.indexOf('\n\n')) >= 0) {
        var frame = buf.slice(0, i); buf = buf.slice(i + 2);
        var ev = { id: null, event: 'message', data: '' }, lines = frame.split('\n'), any = false;
        for (var k = 0; k < lines.length; k++) {
          var l = lines[k]; if (!l || l[0] === ':') continue;   // comments are keep-alive pings
          var c = l.indexOf(':'), f = c < 0 ? l : l.slice(0, c), v = c < 0 ? '' : l.slice(c + 1).replace(/^ /, '');
          if (f === 'data') { ev.data += (ev.data ? '\n' : '') + v; any = true; } else if (f === 'event') ev.event = v; else if (f === 'id') ev.id = Number(v);
        }
        if (!any) continue;
        try { ev.data = JSON.parse(ev.data); } catch (e) { /* leave as text */ }
        out.push(ev);
      }
      return out;
    };
  }

  /** The `reply` of the model's JSON answer, readable while it is still streaming ({"reply":"Hel...). */
  function partialReply(text) {
    var m = /"reply"\s*:\s*"((?:[^"\\]|\\.)*)/.exec(text || '');
    if (!m) return '';
    var s = m[1].replace(/\\$/, '');
    try { return JSON.parse('"' + s + '"'); } catch (e) { return s.replace(/\\n/g, '\n').replace(/\\"/g, '"'); }
  }
  function finalReply(text) {
    try { var j = JSON.parse(text); return { reply: String(j.reply || ''), show: Array.isArray(j.show) ? j.show.map(String) : [] }; }
    catch (e) { var t = String(text || '').trim().replace(/^```(?:json)?\s*|\s*```$/g, ''); try { var k = JSON.parse(t); return { reply: String(k.reply || ''), show: k.show || [] }; } catch (x) { return { reply: t, show: [] }; } }
  }
  var wait = function (ms, signal) { return new Promise(function (ok, no) { var t = setTimeout(ok, ms); if (signal) signal.addEventListener('abort', function () { clearTimeout(t); no(abortErr()); }, { once: true }); }); };
  function abortErr() { var e = new Error('aborted'); e.name = 'AbortError'; e.code = 'cancelled'; return e; }
  function fail(code, status) { var e = new Error(code); e.code = code; e.status = status || 0; e.retryable = !!RETRYABLE[code]; return e; }

  function create(opts) {
    var api = (opts && opts.api) || '/api/caravan-agent';
    var getToken = (opts && opts.token) || function () { return Promise.resolve(null); };
    var doFetch = (opts && opts.fetch) || (typeof fetch !== 'undefined' ? fetch.bind(globalThis) : null);
    var onSessionExpired = (opts && opts.onSessionExpired) || null;

    function headers(token, extra) { var h = { 'content-type': 'application/json' }; if (token) h.authorization = 'Bearer ' + token; for (var k in extra || {}) h[k] = extra[k]; return h; }
    function getJSON(path, method, body) {
      return getToken().then(function (token) {
        if (!token) throw fail('not_signed_in', 401);
        return doFetch(api + path, { method: method || 'GET', headers: headers(token), body: body ? JSON.stringify(body) : undefined });
      }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw fail(j.error || 'server_error', r.status); return j; }); });
    }

    /** One streamed step. Resolves with { content, stop_reason, run_id, thread_id, calls, text, status }. */
    function step(body, h) {
      return getToken().then(function (token) {
        return doFetch(api + '/run', { method: 'POST', headers: headers(token, { accept: 'text/event-stream' }), body: JSON.stringify(body), signal: h.signal });
      }).then(function (r) {
        if (!r.ok) return r.json().catch(function () { return {}; }).then(function (j) { throw fail(j.error || (r.status === 429 ? 'rate_limited' : 'server_error'), r.status); });
        var feed = createParser(), res = { content: null, stop_reason: null, run_id: null, thread_id: r.headers.get('x-caravan-thread'), calls: [], text: '', status: null };
        var reader = r.body.getReader(), dec = new TextDecoder();
        function pump() {
          return reader.read().then(function (x) {
            if (x.done) { if (!res.status) throw fail('stream_interrupted'); return res; }
            var evs = feed(dec.decode(x.value, { stream: true }));
            for (var i = 0; i < evs.length; i++) {
              var e = evs[i], d = e.data; h.lastEventId = e.id;
              if (e.event === 'run.started') { res.run_id = h.runId = d.run_id; if (d.thread_id) res.thread_id = h.threadId = d.thread_id; }
              else if (e.event === 'text.delta') { res.text += d.text; if (h.onText) h.onText(partialReply(res.text), res.text); }
              else if (e.event === 'step.done') { res.content = d.content; res.stop_reason = d.stop_reason; }
              else if (e.event === 'tool.call') res.calls.push(d);
              else if (e.event === 'run.ended') { res.status = d.status; res.seq = d.seq; }
              else if (e.event === 'error') throw fail(d.code);
              if (h.onEvent) h.onEvent(e.event, d);
            }
            return pump();
          });
        }
        return pump();
      });
    }

    /**
     * Run one member turn end to end: stream a step, run any tool calls with `execute`, post the results, repeat.
     * args: { userText, history (AgentMessage[] without the new turn), context, tools (ToolDef[]), execute(name,input) -> Promise<any>,
     *         threadId, platform, route, signal, onText(reply), onTool({id,name,status}), onEvent(name,data), maxSteps }
     */
    function runTurn(a) {
      var messages = (a.history || []).concat([{ role: 'user', content: a.userText }]);
      var runId = null, threadId = a.threadId || null, ran = 0, max = a.maxSteps || 10, h = { signal: a.signal, onText: a.onText, onEvent: a.onEvent };
      function once(attempt, refreshed) {
        // a retry after the server already started this run continues it (same run_id), so the member's words aren't stored twice
        var rid = runId || h.runId || null, body = { thread_id: threadId || h.threadId || null, run_id: rid, platform: a.platform || 'web', route: a.route || 'home', context: a.context || '', messages: messages, tools: a.tools || [], user_text: rid ? undefined : a.userText };
        return step(body, h).catch(function (e) {
          if (e && e.name === 'AbortError') throw abortErr();
          if (e && e.code === 'session_expired' && onSessionExpired && !refreshed) return Promise.resolve(onSessionExpired()).then(function () { return once(attempt, true); });
          if (e && e.retryable && attempt < 2) return wait(600 * Math.pow(2, attempt), a.signal).then(function () { return once(attempt + 1, refreshed); });
          throw e;
        });
      }
      function loop() {
        if (a.signal && a.signal.aborted) return Promise.reject(abortErr());
        if (++ran > max) return Promise.reject(fail('too_many_steps'));
        return once(0, false).then(function (r) {
          runId = r.run_id || runId; threadId = r.thread_id || threadId;
          if (r.status === 'awaiting_tools' && r.calls.length) {
            messages.push({ role: 'assistant', content: r.content });   // replayed exactly as it came (thinking blocks included)
            var results = [];
            return r.calls.reduce(function (p, c) {
              return p.then(function () {
                if (a.onTool) a.onTool({ id: c.id, name: c.name, status: 'running' });
                return Promise.resolve().then(function () { return a.execute(c.name, c.input || {}); }).then(function (out) {
                  results.push({ type: 'tool_result', tool_use_id: c.id, content: JSON.stringify(out === undefined ? { ok: true } : out).slice(0, 20000) });
                  if (a.onTool) a.onTool({ id: c.id, name: c.name, status: 'done' });
                }, function (x) {
                  results.push({ type: 'tool_result', tool_use_id: c.id, is_error: true, content: String((x && x.message) || x).slice(0, 500) });
                  if (a.onTool) a.onTool({ id: c.id, name: c.name, status: 'error' });
                });
              });
            }, Promise.resolve()).then(function () { messages.push({ role: 'user', content: results }); return loop(); });
          }
          var txt = (r.content || []).filter(function (b) { return b.type === 'text'; }).map(function (b) { return b.text; }).join('') || r.text;
          var fin = finalReply(txt); fin.thread_id = threadId; fin.run_id = runId; fin.seq = r.seq; return fin;
        });
      }
      return loop();
    }

    return {
      runTurn: runTurn,
      enabled: function () { return doFetch(api).then(function (r) { return r.ok ? r.json() : { enabled: false }; }, function () { return { enabled: false }; }); },
      threads: function () { return getJSON('/threads').then(function (j) { return j.threads || []; }); },
      messages: function (threadId, after) { return getJSON('/threads/' + threadId + '?after=' + (after || 0)).then(function (j) { return j.messages || []; }); },
      remove: function (threadId) { return getJSON('/threads/' + threadId, 'DELETE'); },
      cancel: function (threadId) { return threadId ? getJSON('/cancel', 'POST', { thread_id: threadId }).catch(function () {}) : Promise.resolve(); },
    };
  }

  /** Mobile lifecycle: call onResume when the page becomes visible again or the network comes back; returns an unsubscribe. */
  function watchLifecycle(onResume, onHide) {
    if (typeof document === 'undefined') return function () {};
    var vis = function () { if (document.visibilityState === 'visible') onResume('visible'); else if (onHide) onHide(); };
    var on = function () { onResume('online'); };
    document.addEventListener('visibilitychange', vis); window.addEventListener('online', on);
    return function () { document.removeEventListener('visibilitychange', vis); window.removeEventListener('online', on); };
  }

  return { create: create, createParser: createParser, partialReply: partialReply, finalReply: finalReply, watchLifecycle: watchLifecycle };
});
