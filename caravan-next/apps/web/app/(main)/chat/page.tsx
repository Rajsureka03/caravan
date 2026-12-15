'use client';
import { Suspense } from 'react';
import { Workspace } from '@/components/workspace/Workspace';

/**
 * Ask Caravan's workspace (Dec 15, 2026, Raj's spec): pills switch between Ask (the chat with its map drawer), People,
 * Events, Discover, Market, Feed and the Archive. Suspense: the chat and sections read old links' filters from the URL.
 */
export default function ChatPage() { return <Suspense fallback={null}><Workspace /></Suspense>; }
