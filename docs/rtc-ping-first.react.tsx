/**
 * Caravan 1:1 calls — Ping First + WebRTC: React 18 + Tailwind 3 reference (Nov 10, 2026).
 * The live prototype implements the same in caravan-rtc.js (engine, banner, call window), with
 * supabase/migrations/20261110_sync_requests.sql (server rules) and the Worker's /api/rtc/ice (STUN/TURN).
 *
 * - Calls only between connected students; otherwise <CallButton> is disabled with the required tooltip.
 * - Ping First: status check (Focus Mode → "…Send a direct message instead."), optional topic (< 10 words), 45 s request,
 *   recipient banner with Join Now / Give me 2 mins / Reply in Text / Busy, quiet expiry ("didn't answer. Leave a message?" /
 *   "Missed sync request from …"). No ringtone, no full-screen overlay, no urgent flag (allow_emergency_override: false).
 * - WebRTC: offer/answer/ice/bye over Supabase Realtime broadcast "rtc:<request id>"; audio + video transceivers negotiated once,
 *   camera on/off and screen share via replaceTrack (no renegotiation); hang-up stops every track and closes the connection.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';

export const TTL_SECONDS = 45;
export type SyncAction = 'ACCEPT_CALL' | 'DELAY_CALL' | 'OPEN_TEXT' | 'DECLINE_CALL';
export interface SyncRequest {
  request_id: string; scope: 'ONE_TO_ONE'; caller_id: string; recipient_id: string; topic: string; media: 'audio' | 'video';
  ttl_seconds: 45; allow_emergency_override: false; status: 'pending' | 'accepted' | 'delayed' | 'texted' | 'declined' | 'expired' | 'cancelled' | 'ended';
  created_at: string;
  actions: [{ label: 'Join Now'; action: 'ACCEPT_CALL' }, { label: 'Give me 2 mins'; action: 'DELAY_CALL'; delay_seconds: 120 }, { label: 'Reply in Text'; action: 'OPEN_TEXT' }, { label: 'Busy'; action: 'DECLINE_CALL' }];
}
export type PeerStatus = 'available' | 'meeting' | 'focus' | 'offline';
export const NOT_CONNECTED = 'You must be connected with this student to initiate a call.';

/* ---------- Call button with connection gating ---------- */
export function CallButton({ name, connected, onCall }: { name: string; connected: boolean; onCall: (media: 'audio' | 'video') => void }) {
  const [open, setOpen] = useState(false);
  if (!connected) return (
    <span tabIndex={0} aria-describedby="call-tip" className="group relative inline-flex rounded-xl focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-amber-200">
      <button type="button" disabled aria-label={`Call ${name} (not available)`} aria-describedby="call-tip" className="h-9 cursor-not-allowed rounded-xl border border-gray-600 bg-gray-700 px-3 text-sm font-semibold text-gray-300">Call</button>
      <span id="call-tip" role="tooltip" className="invisible absolute right-0 top-[calc(100%+8px)] z-20 w-max max-w-[240px] rounded-xl border border-gray-700 bg-gray-900 px-2.5 py-2 text-[13px] text-gray-100 opacity-0 shadow-xl transition-opacity group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100">{NOT_CONNECTED}</span>
    </span>
  );
  return (
    <span className="relative">
      <button type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="h-9 rounded-xl bg-emerald-700 px-3 text-sm font-semibold text-white">Call</button>
      {open && <span role="menu" className="absolute right-0 top-10 z-20 flex flex-col rounded-xl border border-gray-700 bg-gray-900 p-1">
        {(['audio', 'video'] as const).map((m) => <button key={m} role="menuitem" type="button" onClick={() => { setOpen(false); onCall(m); }} className="rounded-lg px-3 py-2 text-left text-sm text-gray-100 hover:bg-gray-800">{m === 'audio' ? 'Audio call' : 'Video call'}</button>)}
      </span>}
    </span>
  );
}

/* ---------- server calls (see the migration) ---------- */
export const syncApi = (sb: SupabaseClient) => ({
  peerStatus: async (id: string) => { const r = await sb.rpc('rtc_peer_status', { p_with: id }); if (r.error) throw r.error; return r.data as PeerStatus; },
  create: async (id: string, topic: string, media: 'audio' | 'video') => { const r = await sb.rpc('create_sync_request', { p_with: id, p_topic: topic || null, p_media: media }); if (r.error) throw r.error; return r.data as { id: string }; },
  respond: async (id: string, action: SyncAction) => { const r = await sb.rpc('respond_sync_request', { p_id: id, p_action: action }); if (r.error) throw r.error; },
  close: async (id: string, status: 'expired' | 'cancelled' | 'ended') => { await sb.rpc('close_sync_request', { p_id: id, p_status: status }); },
});

/* ---------- recipient banner ---------- */
export function SyncBanner({ req, callerName, onAction, onExpire }: { req: SyncRequest; callerName: string; onAction: (a: SyncAction) => void; onExpire: () => void }) {
  const started = useRef(new Date(req.created_at).getTime() || Date.now());
  const [left, setLeft] = useState(TTL_SECONDS);
  useEffect(() => {
    const t = setInterval(() => { const s = Math.max(0, TTL_SECONDS - (Date.now() - started.current) / 1000); setLeft(s); if (s <= 0) { clearInterval(t); onExpire(); } }, 250);
    return () => clearInterval(t);
  }, [onExpire]);
  const btn = 'min-h-10 rounded-full text-sm font-bold';
  return (
    <section role="region" aria-label={`Sync request from ${callerName}`} className="fixed bottom-6 right-4 z-50 flex w-[min(380px,calc(100vw-32px))] flex-col gap-2.5 rounded-2xl border border-gray-700 bg-gray-900 p-3.5 text-gray-100 shadow-2xl">
      <div><b className="block text-[15px] text-white">{callerName} requested a quick 1:1 sync</b>
        <span className="mt-1 inline-block rounded-full border border-gray-600 bg-gray-800 px-2 py-0.5 text-[12.5px] font-semibold">{req.topic || 'No topic'}</span>
        <small className="block text-gray-400">{req.media === 'video' ? 'Video call' : 'Audio call'}</small></div>
      <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-gray-800"><i className="block h-full bg-amber-200 transition-[width] duration-200 ease-linear" style={{ width: `${(left / TTL_SECONDS) * 100}%` }} /></div>
      <div className="grid grid-cols-2 gap-1.5">
        <button type="button" onClick={() => onAction('ACCEPT_CALL')} className={`${btn} bg-amber-200 text-gray-950`}>Join Now</button>
        <button type="button" onClick={() => onAction('DELAY_CALL')} className={`${btn} border border-gray-600`}>Give me 2 mins</button>
        <button type="button" onClick={() => onAction('OPEN_TEXT')} className={`${btn} border border-gray-600`}>Reply in Text</button>
        <button type="button" onClick={() => onAction('DECLINE_CALL')} className={`${btn} border border-gray-600`}>Busy</button>
      </div>
    </section>
  );
}

/* ---------- WebRTC hook ---------- */
export interface Signal { send: (d: Record<string, unknown>) => void; on: (h: (d: Record<string, unknown>) => void) => void; close: () => void }
export function realtimeSignal(sb: SupabaseClient, requestId: string, me: string, peer: string): Signal {
  const handlers: ((d: Record<string, unknown>) => void)[] = [];
  const queue: Record<string, unknown>[] = []; let ready = false;
  const ch = sb.channel(`rtc:${requestId}`, { config: { broadcast: { self: false, ack: false } } })
    .on('broadcast', { event: 'sig' }, (m: { payload?: Record<string, unknown> }) => { const d = m.payload || {}; if (d.to === me && d.from === peer) handlers.forEach((h) => h(d)); })
    .subscribe((s: string) => { if (s === 'SUBSCRIBED') { ready = true; queue.splice(0).forEach((p) => ch.send({ type: 'broadcast', event: 'sig', payload: p })); } });
  return {
    send: (d) => { const p = { from: me, to: peer, ...d }; if (ready) ch.send({ type: 'broadcast', event: 'sig', payload: p }); else queue.push(p); },
    on: (h) => handlers.push(h),
    close: () => { sb.removeChannel(ch); },
  };
}
export function useOneToOneCall(opts: { role: 'caller' | 'callee'; media: 'audio' | 'video'; signal: Signal; iceServers: RTCIceServer[]; onEnd: (why: string) => void }) {
  const pc = useRef<RTCPeerConnection | null>(null);
  const tracks = useRef<{ mic?: MediaStreamTrack; cam?: MediaStreamTrack; screen?: MediaStreamTrack }>({});
  const senders = useRef<{ a?: RTCRtpSender; v?: RTCRtpSender }>({});
  const [remote] = useState(() => new MediaStream());
  const [state, setState] = useState<RTCPeerConnectionState | 'starting'>('starting');
  const [ui, setUi] = useState({ mic: true, cam: opts.media === 'video', sharing: false });
  const ended = useRef(false);
  const hangup = useCallback((why = 'local') => {
    if (ended.current) return; ended.current = true;
    if (why !== 'remote') opts.signal.send({ t: 'bye' });
    Object.values(tracks.current).forEach((t) => t?.stop());
    pc.current?.getSenders().forEach((s) => s.track?.stop());
    pc.current?.close(); pc.current = null;
    setTimeout(() => opts.signal.close(), 300);
    opts.onEnd(why);
  }, [opts]);
  useEffect(() => {
    let pending: RTCIceCandidateInit[] = [];
    const p = new RTCPeerConnection({ iceServers: opts.iceServers }); pc.current = p;
    p.onicecandidate = (e) => { if (e.candidate) opts.signal.send({ t: 'ice', c: e.candidate.toJSON() }); };
    p.ontrack = (e) => { if (!remote.getTracks().includes(e.track)) remote.addTrack(e.track); };
    p.onconnectionstatechange = () => { setState(p.connectionState); if (p.connectionState === 'failed') hangup('failed'); };
    const flush = () => { pending.forEach((c) => p.addIceCandidate(c)); pending = []; };
    const media = (async () => {
      try { tracks.current.mic = (await navigator.mediaDevices.getUserMedia({ audio: true })).getAudioTracks()[0]; } catch { setUi((u) => ({ ...u, mic: false })); }
      if (opts.media === 'video') try { tracks.current.cam = (await navigator.mediaDevices.getUserMedia({ video: true })).getVideoTracks()[0]; } catch { setUi((u) => ({ ...u, cam: false })); }
    })();
    opts.signal.on(async (d) => {
      await media;
      if (d.t === 'ready' && opts.role === 'caller' && !p.localDescription) {
        senders.current.a = p.addTransceiver('audio', { direction: 'sendrecv' }).sender; senders.current.v = p.addTransceiver('video', { direction: 'sendrecv' }).sender;
        await senders.current.a.replaceTrack(tracks.current.mic ?? null); await senders.current.v.replaceTrack(tracks.current.cam ?? null);
        await p.setLocalDescription(await p.createOffer()); opts.signal.send({ t: 'offer', sdp: (p.localDescription as RTCSessionDescription | null)?.toJSON() });
      } else if (d.t === 'offer' && opts.role === 'callee') {
        await p.setRemoteDescription(d.sdp as RTCSessionDescriptionInit);
        p.getTransceivers().forEach((t) => { t.direction = 'sendrecv'; if (t.receiver.track.kind === 'audio') senders.current.a = t.sender; else senders.current.v = t.sender; });
        await senders.current.a?.replaceTrack(tracks.current.mic ?? null); await senders.current.v?.replaceTrack(tracks.current.cam ?? null);
        await p.setLocalDescription(await p.createAnswer()); opts.signal.send({ t: 'answer', sdp: (p.localDescription as RTCSessionDescription | null)?.toJSON() }); flush();
      } else if (d.t === 'answer' && opts.role === 'caller') { await p.setRemoteDescription(d.sdp as RTCSessionDescriptionInit); flush(); }
      else if (d.t === 'ice') { if (p.remoteDescription) p.addIceCandidate(d.c as RTCIceCandidateInit); else pending.push(d.c as RTCIceCandidateInit); }
      else if (d.t === 'bye') hangup('remote');
    });
    if (opts.role === 'callee') media.then(() => opts.signal.send({ t: 'ready' }));
    const leave = () => hangup('local');
    window.addEventListener('pagehide', leave);
    return () => { window.removeEventListener('pagehide', leave); hangup('local'); };   // unmount = clean disconnect
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  const toggleMic = () => { const m = tracks.current.mic; if (!m) return; m.enabled = !m.enabled; setUi((u) => ({ ...u, mic: m.enabled })); };
  const toggleCam = async () => {
    if (tracks.current.cam) { tracks.current.cam.stop(); tracks.current.cam = undefined; if (!ui.sharing) await senders.current.v?.replaceTrack(null); setUi((u) => ({ ...u, cam: false })); return; }
    const cam = (await navigator.mediaDevices.getUserMedia({ video: true })).getVideoTracks()[0]; tracks.current.cam = cam;
    if (!ui.sharing) await senders.current.v?.replaceTrack(cam); setUi((u) => ({ ...u, cam: true }));
  };
  const toggleScreen = async () => {
    if (tracks.current.screen) { tracks.current.screen.stop(); tracks.current.screen = undefined; await senders.current.v?.replaceTrack(tracks.current.cam ?? null); setUi((u) => ({ ...u, sharing: false })); return; }
    const s = (await navigator.mediaDevices.getDisplayMedia({ video: true })).getVideoTracks()[0]; tracks.current.screen = s;
    s.onended = () => { tracks.current.screen = undefined; void senders.current.v?.replaceTrack(tracks.current.cam ?? null); setUi((u) => ({ ...u, sharing: false })); };
    await senders.current.v?.replaceTrack(s); setUi((u) => ({ ...u, sharing: true }));
  };
  return { remote, state, ui, toggleMic, toggleCam, toggleScreen, hangup, localTracks: tracks };
}

/* ---------- floating, dockable call window ---------- */
export function CallWindow({ name, call }: { name: string; call: ReturnType<typeof useOneToOneCall> }) {
  const rv = useRef<HTMLVideoElement>(null);
  const [docked, setDocked] = useState(false);
  useEffect(() => { if (rv.current) rv.current.srcObject = call.remote; }, [call.remote]);
  const ctl = (pressed: boolean, label: string, fn: () => void, cls = '') =>
    <button type="button" aria-pressed={pressed} aria-label={label} title={label} onClick={fn} className={`grid h-12 w-12 place-items-center rounded-full ${pressed ? 'bg-gray-100 text-gray-950' : 'bg-gray-800 text-gray-100'} ${cls}`}>{label[0]}</button>;
  return (
    <section role="dialog" aria-modal="false" aria-label={`Call with ${name}`} className={`fixed bottom-4 right-4 z-50 overflow-hidden rounded-2xl border border-gray-700 bg-[#07090E] text-gray-100 shadow-2xl ${docked ? 'w-[260px]' : 'w-[min(420px,calc(100vw-32px))]'}`}>
      <div className="flex items-center gap-2 bg-gray-900 px-3 py-2"><b className="flex-1 text-sm">{name} · {call.state === 'connected' ? 'Connected' : 'Connecting…'}</b>
        <button type="button" aria-label={docked ? 'Expand call window' : 'Minimise call window'} onClick={() => setDocked((d) => !d)} className="h-8 w-8 rounded-lg hover:bg-gray-800">{docked ? '▢' : '–'}</button></div>
      {!docked && <video ref={rv} autoPlay playsInline className="aspect-[16/10] w-full bg-[#0B1220] object-cover" />}
      <div role="toolbar" aria-label="Call controls" className="flex justify-center gap-2.5 p-2.5">
        {ctl(!call.ui.mic, call.ui.mic ? 'Mute microphone' : 'Unmute microphone', call.toggleMic)}
        {ctl(!call.ui.cam, call.ui.cam ? 'Turn camera off' : 'Turn camera on', () => void call.toggleCam())}
        {ctl(call.ui.sharing, call.ui.sharing ? 'Stop sharing your screen' : 'Share your screen', () => void call.toggleScreen())}
        <button type="button" aria-label="End call" onClick={() => call.hangup('local')} className="grid h-12 w-12 place-items-center rounded-full bg-red-700 font-bold text-white">✕</button>
      </div>
    </section>
  );
}
