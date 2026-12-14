'use client';
import { createLocalStore } from '@/lib/localStore';
import type { Ctx } from './engine';
import { EMPTY_CTX } from './engine';

/** What the member did inside the thread. Device-only: these are sample people and events, so nothing is sent anywhere. */
export interface Activity {
  registered: string[];
  requests: Record<string, { note: string; intro?: string }>;
  liked: string[];
  replies: Record<string, string[]>;
  saved: string[];
  inquiries: Record<string, string>;
  myListings: { id: string; title: string; price: number; category: string; area: string; per?: 'month' }[];
  myPosts: { id: string; text: string; tags: string[] }[];
}
export const EMPTY_ACTIVITY: Activity = { registered: [], requests: {}, liked: [], replies: {}, saved: [], inquiries: {}, myListings: [], myPosts: [] };

export const activityStore = createLocalStore<Activity>('cv-askcaravan-activity', EMPTY_ACTIVITY);
export const ctxStore = createLocalStore<Ctx>('cv-askcaravan-context', EMPTY_CTX);
