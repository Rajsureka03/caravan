// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { useState } from 'react';

vi.mock('@/components/workspace/Workspace', () => ({ Workspace: () => null }));
vi.mock('@/lib/search', () => ({ universalSearch: vi.fn() }));

let store: Record<string, string> = {};
beforeEach(() => {
  store = {};
  Object.defineProperty(window, 'localStorage', { configurable: true, value: {
    getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = String(v); },
    removeItem: (k: string) => { delete store[k]; }, clear: () => { store = {}; },
  } });
});
afterEach(cleanup);

describe('Filter pills hidden under search bars (Dec 16, 2026)', () => {
  it('the switch is off, and the older pages gate their pill row with it', async () => {
    const { SHOW_FILTER_PILLS } = await import('@/lib/uiFlags');
    expect(SHOW_FILTER_PILLS).toBe(false);
    for (const f of ['features/EventsPage', 'features/PeoplePage']) {
      expect(readFileSync(path.resolve(__dirname, `../components/${f}.tsx`), 'utf8')).toMatch(/SHOW_FILTER_PILLS/);
    }
  });

  it('Events, Jobs, People and Q&A always show their filter pills (Dec 16, 2026 decision)', () => {
    for (const f of ['social/events/EventsHub', 'social/jobs/JobsBoard', 'social/people/PeopleHub', 'social/questions/QuestionsHub']) {
      expect(readFileSync(path.resolve(__dirname, `../components/${f}.tsx`), 'utf8')).not.toMatch(/SHOW_FILTER_PILLS/);
    }
  });

  it('SearchField: clear button appears with text, clears and refocuses; Escape clears', async () => {
    const { SearchField } = await import('@/components/features/common');
    function T() { const [v, setV] = useState(''); return <SearchField value={v} onChange={setV} label="Search jobs" placeholder="Search" />; }
    render(<T />);
    const box = screen.getByRole('searchbox', { name: 'Search jobs' }) as HTMLInputElement;
    expect(screen.queryByRole('button', { name: 'Clear search' })).toBeNull();
    fireEvent.change(box, { target: { value: 'nurse' } });
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(box.value).toBe('');
    expect(document.activeElement).toBe(box);
    fireEvent.change(box, { target: { value: 'nurse' } });
    fireEvent.keyDown(box, { key: 'Escape' });
    expect(box.value).toBe('');
  });

  it('Community: no pill row by default, typed search still filters, clear restores', async () => {
    const { CommunityHub } = await import('@/components/community/CommunityHub');
    render(<CommunityHub />);
    await act(async () => {});
    expect(screen.queryByRole('group', { name: 'Sort' })).toBeNull();
    const posts = () => within(screen.getByRole('list', { name: 'Posts' })).getAllByRole('article');
    expect(posts()).toHaveLength(10);
    fireEvent.change(screen.getByPlaceholderText('Search posts, schools, languages'), { target: { value: 'korean' } });
    expect(posts()).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(posts()).toHaveLength(10);
  });

  it('Campus: no filter row by default', async () => {
    const { CampusSocial } = await import('@/components/campus/CampusSocial');
    render(<CampusSocial />);
    await act(async () => {});
    expect(screen.queryByRole('group', { name: 'Filter' })).toBeNull();
  });
});
