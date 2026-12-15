// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { LiquidSurface } from '../components/liquid/LiquidSurface';
import { LiquidPill } from '../components/liquid/LiquidPill';
import { SpatialOrb } from '../components/liquid/SpatialOrb';
import { CommandDock } from '../components/liquid/CommandDock';

afterEach(cleanup);

describe('liquid glass primitives', () => {
  it('LiquidSurface renders the tier class on the chosen element and passes props through', () => {
    render(<LiquidSurface tier="overlay" as="section" aria-label="Sheet" className="p-4">x</LiquidSurface>);
    const el = screen.getByLabelText('Sheet');
    expect(el.tagName).toBe('SECTION');
    expect(el.className).toBe('lg-overlay p-4');
  });

  it('LiquidPill exposes pressed state and only fills when pressed', () => {
    const { rerender } = render(<LiquidPill pressed={false}>Free</LiquidPill>);
    const b = screen.getByRole('button', { name: 'Free' });
    expect(b.getAttribute('aria-pressed')).toBe('false');
    expect(b.className).toContain('lg-control');
    rerender(<LiquidPill pressed>Free</LiquidPill>);
    expect(b.getAttribute('aria-pressed')).toBe('true');
    expect(b.className).toContain('bg-brand-fill');
  });

  it('SpatialOrb falls back to the CSS orb without WebGL and still announces its state', () => {
    render(<SpatialOrb state="thinking" />);
    expect(screen.getByRole('status').textContent).toContain('Thinking');
    expect(document.querySelector('canvas')).toBeNull();
  });

  it('CommandDock lays out the orb, chips and the caller-owned input', () => {
    render(<CommandDock orb="idle" top={<ul aria-label="Chips" />} bottom={<p>hint</p>}><input aria-label="Ask" /></CommandDock>);
    expect(screen.getByLabelText('Chips')).toBeTruthy();
    expect(screen.getByLabelText('Ask')).toBeTruthy();
    expect(screen.getByRole('status').textContent).toContain('Ready');
  });
});
