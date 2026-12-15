'use client';
import { Suspense } from 'react';
import { AskSection } from '@/components/sections/AskSection';
import { MapLayout } from '@/components/map/MapLayout';

/**
 * Ask Caravan: the only page (Dec 14, 2026, Raj). Every other screen is an answer inside this chat. Dec 15, 2026: the
 * map is always in view beside it (MapLayout). Suspense: the chat reads old links' filters from the URL.
 */
export default function ChatPage() { return <Suspense fallback={null}><MapLayout><AskSection withMap /></MapLayout></Suspense>; }
