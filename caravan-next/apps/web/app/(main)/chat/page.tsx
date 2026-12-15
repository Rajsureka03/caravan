'use client';
import { Suspense } from 'react';
import { AskSection } from '@/components/sections/AskSection';

/**
 * Ask Caravan: the only page (Dec 14, 2026, Raj). Every other screen is an answer inside this chat; no tabs, phone layout at
 * every width. Suspense: the chat reads old links' filters from the URL.
 */
export default function ChatPage() { return <Suspense fallback={null}><AskSection /></Suspense>; }
