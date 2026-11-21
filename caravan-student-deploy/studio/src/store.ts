// Where the Studio keeps things. Posts, stories and the current draft live in this browser only (localStorage, under the
// app's own "caravan2." prefix); photos are kept as files in IndexedDB. Nothing here is uploaded.
import type { Draft, Item } from './model';

const K = 'caravan2.studio.';
export const load = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem(K + k); return v ? JSON.parse(v) as T : d; } catch { return d; } };
export const save = (k: string, v: unknown) => { try { localStorage.setItem(K + k, JSON.stringify(v)); } catch { /* storage full or blocked */ } };

export const loadItems = () => load<Item[]>('items', []);
export const saveItems = (items: Item[]) => save('items', items);
export const loadDraft = () => load<Draft | null>('draft', null);
export const saveDraft = (d: Draft) => save('draft', d);

// ---- photos (IndexedDB) ----
export type Photo = { id: string; name: string; added: string };
let dbp: Promise<IDBDatabase> | null = null;
function db() {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open('caravan-studio', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('photos');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  return dbp;
}
async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  return new Promise((res, rej) => { const q = fn(d.transaction('photos', mode).objectStore('photos')); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
}
export const photoList = () => load<Photo[]>('photos', []);
const urls = new Map<string, string>();

// Shrink big camera photos to at most 1600 px on the long side (JPEG) before keeping them.
async function shrink(file: File): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file);
    const s = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    if (s === 1 && file.size < 1.5e6) return file;
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise<Blob>(res => c.toBlob(b => res(b || file), 'image/jpeg', 0.86));
  } catch { return file; }
}
export async function addPhoto(file: File): Promise<Photo> {
  const id = 'ph_' + Math.random().toString(36).slice(2, 10);
  const blob = await shrink(file);   // resolved before the transaction opens: IndexedDB transactions close across awaits
  await tx('readwrite', s => s.put(blob, id));
  const p: Photo = { id, name: (file.name || 'photo').replace(/\.[a-z0-9]+$/i, '').slice(0, 40), added: new Date().toISOString() };
  save('photos', [p, ...photoList()].slice(0, 60));
  return p;
}
export async function removePhoto(id: string) {
  await tx('readwrite', s => s.delete(id)).catch(() => {});
  save('photos', photoList().filter(p => p.id !== id));
  const u = urls.get(id); if (u) { URL.revokeObjectURL(u); urls.delete(id); }
}
export async function photoURL(id: string | null): Promise<string | null> {
  if (!id) return null;
  if (urls.has(id)) return urls.get(id)!;
  try { const b = await tx<Blob | undefined>('readonly', s => s.get(id)); if (!b) return null; const u = URL.createObjectURL(b); urls.set(id, u); return u; } catch { return null; }
}

// ---- the member, from the Caravan app's own saved profile (same site, so same storage) ----
export type Member = { name: string; from: string; city: string; school: string; langs: string[] };
const app = (k: string) => { try { const v = localStorage.getItem('caravan2.' + k); return v ? JSON.parse(v) : null; } catch { return null; } };
const label = (v: unknown): string => !v ? '' : typeof v === 'string' ? v : typeof v === 'object' ? String((v as Record<string, unknown>).n || (v as Record<string, unknown>).name || '') : '';
// The app keeps the city as a slug ("atlanta-ga") and the home country as a numeric code ("356"): turn the slug back
// into a name, and use the hometown's name (home.n) rather than the code.
const unslug = (v: unknown) => {
  if (typeof v !== 'string' || !v) return label(v);
  const w = v.split('-'); const st = w.length > 1 && w[w.length - 1].length === 2 ? w.pop()!.toUpperCase() : '';
  return w.map(x => x.charAt(0).toUpperCase() + x.slice(1)).join(' ') + (st ? ', ' + st : '');
};
export function member(): Member {
  const a = app('account') || {};
  const uni = app('uni');
  const origin = label(app('origin'));
  return {
    name: String(a.name || '').split(' ')[0].slice(0, 30),
    from: (label(app('home')) || (/^\d+$/.test(origin) ? '' : origin)).slice(0, 40),
    city: unslug(app('city')).slice(0, 40),
    school: (Array.isArray(uni) ? label(uni[0]) : label(uni)).slice(0, 80),
    langs: Array.isArray(a.langs) ? a.langs.map(label).filter(Boolean).slice(0, 5) : [],
  };
}
