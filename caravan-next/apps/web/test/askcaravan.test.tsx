// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { answer, domainsOf, EMPTY_CTX, extract, isIntake } from '../components/askcaravan/engine';
import { Workspace } from '../components/askcaravan/Workspace';
import { activityStore, ctxStore, EMPTY_ACTIVITY } from '../components/askcaravan/activity';

describe('askcaravan engine', () => {
  it('pulls area, budget, timing, interests and needs out of one message', () => {
    const { ctx, learned } = extract('I just moved to Midtown, I play cricket, want a sublease under $1000 and plans this weekend', EMPTY_CTX);
    expect(ctx.area).toBe('Midtown');
    expect(ctx.budget).toBe(1000);
    expect(ctx.when).toBe('weekend');
    expect(ctx.interests).toContain('cricket');
    expect(ctx.looking).toContain('housing');
    expect(learned.length).toBeGreaterThan(3);
  });
  it('blends several sections when a message spans them', () => {
    const { answer: a } = answer('I just moved to Midtown and want to meet people, find a sublease under $1000, and join weekend events', EMPTY_CTX);
    const kinds = a.blocks.map(b => b.kind);
    expect(kinds).toEqual(expect.arrayContaining(['events', 'people', 'market']));
    const market = a.blocks.find(b => b.kind === 'market');
    expect(market && market.kind === 'market' && market.items.every(l => l.category === 'housing' && l.price <= 1000)).toBe(true);
  });
  it('treats "sell my …" and "post: …" as things to publish, with a preview first', () => {
    expect(isIntake('Sell my desk for $40')).toBe(true);
    expect(isIntake('Where can I buy a desk?')).toBe(false);
    const sell = answer('Sell my desk for $40', EMPTY_CTX).answer.blocks[0];
    expect(sell).toMatchObject({ kind: 'draft-listing', draft: { title: 'Desk', price: 40, category: 'furniture' } });
    expect(answer('Post: anyone up for cricket on Sunday?', EMPTY_CTX).answer.blocks[0]?.kind).toBe('draft-post');
  });
  it('explains an empty result and offers a wider search', () => {
    const { answer: a } = answer('Find a sublease in Buckhead under $300', EMPTY_CTX);
    const zero = a.blocks.find(b => b.kind === 'zero');
    expect(zero && zero.kind === 'zero' && zero.relax.map(c => c.label)).toEqual(expect.arrayContaining(['Show all neighborhoods']));
  });
  it('routes plain words to the right sections', () => {
    expect(domainsOf('What’s new in the feed')).toEqual(['feed']);
    expect(domainsOf('Meet people nearby')).toEqual(['people']);
    expect(domainsOf('Browse market & housing')).toEqual(['market']);
  });
});

describe('askcaravan workspace', () => {
  beforeEach(() => { activityStore.set(EMPTY_ACTIVITY); ctxStore.set(EMPTY_CTX); vi.useFakeTimers(); });
  afterEach(() => { cleanup(); vi.useRealTimers(); });
  const send = (q: string) => {
    fireEvent.change(screen.getByLabelText(/Ask, tell AskCaravan/), { target: { value: q } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    act(() => { vi.advanceTimersByTime(600); });
  };

  it('fills the context bar from what you type and lets you remove a pill', () => {
    render(<Workspace />);
    send('I live in Decatur and love hiking');
    const bar = screen.getByRole('group', { name: /What AskCaravan knows/ });
    expect(within(bar).getByRole('button', { name: 'Edit Decatur' })).toBeTruthy();
    fireEvent.click(within(bar).getByRole('button', { name: 'Remove hiking' }));
    expect(within(bar).queryByText('hiking')).toBeNull();
  });
  it('registers for an event inline and can undo it', () => {
    render(<Workspace />);
    send('Find events this week');
    const card = screen.getAllByRole('article')[0]!;
    fireEvent.click(within(card).getByRole('button', { name: 'Register' }));
    expect(within(card).getByText('Registered')).toBeTruthy();
    expect(within(card).getByText('Add to calendar')).toBeTruthy();
    fireEvent.click(within(card).getByRole('button', { name: 'Cancel registration' }));
    expect(within(card).getByRole('button', { name: 'Register' })).toBeTruthy();
  });
  it('shows a preview before a connection request, then marks it sent', () => {
    render(<Workspace />);
    send('Meet people who play cricket');
    const card = screen.getAllByRole('article')[0]!;
    fireEvent.click(within(card).getByRole('button', { name: 'Connect' }));
    expect(within(card).getByText(/will see your first name, school and this note/)).toBeTruthy();
    fireEvent.click(within(card).getByRole('button', { name: /Send request/ }));
    expect(within(card).getByText('Request sent')).toBeTruthy();
    expect(screen.getByRole('button', { name: /My activity|Activity/ }).textContent).toContain('1');
  });
  it('never sends text that looks like an ID or card number', () => {
    render(<Workspace />);
    send('my passport number is X1234567');
    expect(screen.getByRole('alert').textContent).toMatch(/wasn’t sent/);
  });
});
