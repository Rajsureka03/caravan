// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FocusStage } from '../components/focus/FocusStage';
import type { FocusSources } from '@caravan/shared';

const S: FocusSources = {
  restaurants: [{ id: 'r1', title: 'Desi Spice Indian Cuisine', text: 'indian' }, { id: 'r2', title: 'Niramish', text: 'indian vegetarian' }],
  events: [{ id: 'e1', title: 'Diwali night', text: 'indian students' }],
  jobs: [{ id: 'j1', title: 'Software Engineer Intern', text: '' }],
  people: [{ id: 'p1', title: 'Riya', text: 'indian' }],
};
const type = (el: HTMLElement, v: string) => fireEvent.change(el, { target: { value: v } });

describe('FocusStage', () => {
  beforeEach(() => vi.useFakeTimers()); afterEach(() => { cleanup(); vi.useRealTimers(); });
  it('stays empty before typing', () => { render(<FocusStage sources={S} />); expect(screen.queryByRole('tablist')).toBeNull(); });
  it('shows live results only after the debounce, newest keystroke wins', async () => {
    render(<FocusStage sources={S} />); const box = screen.getByRole('textbox');
    type(box, 'ind'); await act(async () => { vi.advanceTimersByTime(100); });
    expect(screen.queryByRole('tablist')).toBeNull();          // still debouncing
    type(box, 'indian'); await act(async () => { vi.advanceTimersByTime(200); });
    const tabs = screen.getAllByRole('tab'); expect(tabs[0]!.textContent).toMatch(/Restaurants.*Best match/);
    expect(tabs.length).toBeGreaterThanOrEqual(3);
  });
  it('switches category in one tap', async () => {
    render(<FocusStage sources={S} />); type(screen.getByRole('textbox'), 'indian'); await act(async () => { vi.advanceTimersByTime(200); });
    const ev = screen.getAllByRole('tab').find(t => /Events/.test(t.textContent || ''))!; fireEvent.click(ev);
    expect(ev.getAttribute('aria-selected')).toBe('true'); expect(screen.getByText('Diwali night')).toBeTruthy();
  });
  it('Enter commits and wipes; a new entry replaces the old one; Clear empties', async () => {
    render(<FocusStage sources={S} renderEntry={e => <p>answer:{e.text}</p>} />); const box = screen.getByRole('textbox');
    type(box, 'indian'); await act(async () => { vi.advanceTimersByTime(200); }); fireEvent.keyDown(box, { key: 'Enter' });
    expect(screen.getByText('answer:indian')).toBeTruthy(); expect((box as HTMLInputElement).value).toBe('');
    type(box, 'software intern'); fireEvent.keyDown(box, { key: 'Enter' });
    expect(screen.queryByText('answer:indian')).toBeNull(); expect(screen.getByText('answer:software intern')).toBeTruthy();
    fireEvent.click(screen.getByText('Clear')); expect(screen.queryByText(/answer:/)).toBeNull();
  });
  it('Esc clears the draft, Esc again clears the entry', async () => {
    render(<FocusStage sources={S} renderEntry={e => <p>answer:{e.text}</p>} />); const box = screen.getByRole('textbox');
    type(box, 'indian'); fireEvent.keyDown(box, { key: 'Enter' }); type(box, 'jobs');
    fireEvent.keyDown(box, { key: 'Escape' }); expect((box as HTMLInputElement).value).toBe(''); expect(screen.getByText('answer:indian')).toBeTruthy();
    fireEvent.keyDown(box, { key: 'Escape' }); expect(screen.queryByText(/answer:/)).toBeNull();
  });
  it('aborts a slow async load when the user keeps typing', async () => {
    const aborted: string[] = [];
    const load = (q: string, signal: AbortSignal) => new Promise<FocusSources>((res, rej) => { signal.addEventListener('abort', () => { aborted.push(q); rej(Object.assign(new Error('x'), { name: 'AbortError' })); }); setTimeout(() => res(S), 500); });
    render(<FocusStage load={load} />); const box = screen.getByRole('textbox');
    type(box, 'indi'); await act(async () => { vi.advanceTimersByTime(200); });
    type(box, 'indian'); await act(async () => { vi.advanceTimersByTime(200); });
    expect(aborted).toContain('indi');
    await act(async () => { vi.advanceTimersByTime(600); }); expect(screen.getAllByRole('tab')[0]!.textContent).toMatch(/Restaurants/);
  });
  it('touch targets are at least 48px (min-h-12 / h-12 / min-h-14) on pills, results, input and buttons', async () => {
    const { container } = render(<FocusStage sources={S} />); type(screen.getByRole('textbox'), 'indian'); await act(async () => { vi.advanceTimersByTime(200); });
    container.querySelectorAll('button,input').forEach(el => expect(el.className).toMatch(/(min-h-(12|14)|\bh-12)\b/));
  });
  it('input is 16px on phones so iOS does not zoom', () => {
    render(<FocusStage sources={S} />); expect(screen.getByRole('textbox').className).toMatch(/\btext-base\b/);
  });
  it('send is disabled (and aria-disabled) until there is text; clear-draft button empties the box', () => {
    render(<FocusStage sources={S} />); const send = screen.getByRole('button', { name: 'Send' }) as HTMLButtonElement;
    expect(send.disabled).toBe(true); expect(send.getAttribute('aria-disabled')).toBe('true');
    const box = screen.getByRole('textbox') as HTMLInputElement; type(box, 'indian'); expect(send.disabled).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Clear what you typed' })); expect(box.value).toBe('');
  });
  it('idle state offers suggestions that fill the box', () => {
    render(<FocusStage sources={S} suggestions={['Indian food near campus']} />);
    fireEvent.click(screen.getByRole('button', { name: 'Indian food near campus' }));
    expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe('Indian food near campus');
  });
  it('a failed load shows an alert with Retry and falls back to local sources', async () => {
    let n = 0; const load = () => { n++; return Promise.reject(new Error('offline')); };
    render(<FocusStage sources={S} load={load} />); type(screen.getByRole('textbox'), 'indian');
    await act(async () => { vi.advanceTimersByTime(200); });
    expect(screen.getByRole('alert').textContent).toMatch(/Couldn’t reach live results/);
    expect(screen.getAllByRole('tab')[0]!.textContent).toMatch(/Restaurants/);
    fireEvent.click(screen.getByRole('button', { name: 'Retry' })); await act(async () => { vi.advanceTimersByTime(200); });
    expect(n).toBe(2);
  });
  it('long unbroken text never forces horizontal overflow classes off', async () => {
    render(<FocusStage sources={S} renderEntry={() => null} />); const box = screen.getByRole('textbox');
    type(box, 'x'.repeat(200)); fireEvent.keyDown(box, { key: 'Enter' });
    expect(screen.getByRole('heading').className).toMatch(/overflow-wrap:anywhere/);
  });
  it('tabs control the results panel', async () => {
    render(<FocusStage sources={S} />); type(screen.getByRole('textbox'), 'indian'); await act(async () => { vi.advanceTimersByTime(200); });
    const t = screen.getAllByRole('tab')[0]!, panel = screen.getByRole('tabpanel');
    expect(t.getAttribute('aria-controls')).toBe(panel.id); expect(panel.getAttribute('aria-labelledby')).toBe(t.id);
  });
});
