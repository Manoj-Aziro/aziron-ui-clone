import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import DimensionCards from '../DimensionCards';

// Navigates from a card's label text up to its card container.
function cardFor(label) {
  return screen.getByText(label).closest('.rounded-xl');
}

function pctOf(card) {
  return card.querySelector('.text-2xl').textContent;
}

function barWidthOf(card) {
  return card.querySelector('.bg-primary').style.width;
}

function noteOf(card) {
  const paragraphs = card.querySelectorAll('p');
  return paragraphs[paragraphs.length - 1].textContent;
}

describe('DimensionCards', () => {
  it('renders all five dimension cards at 0% with —/active fallbacks when config is omitted', () => {
    render(<DimensionCards />);
    const labels = [
      'Root-cause signature',
      'Topology / dependency',
      'Causal chain',
      'Change anchor',
      'Temporal proximity',
    ];
    labels.forEach((label) => {
      const card = cardFor(label);
      expect(pctOf(card)).toBe('0%');
      expect(barWidthOf(card)).toBe('0%');
    });
    expect(noteOf(cardFor('Change anchor'))).toContain('≤—');
    expect(noteOf(cardFor('Temporal proximity'))).toContain('the active window profile');
  });

  it('renders live weights, percentages, and config-derived notes', () => {
    render(
      <DimensionCards
        config={{
          weights: { signature: 0.35, topology: 0.2, causal: 0.15, change: 0.25, temporal: 0.05 },
          windows: { change_lookback_sec: 3600 },
          active_profile: 'aggressive',
        }}
      />
    );
    expect(pctOf(cardFor('Root-cause signature'))).toBe('35%');
    expect(pctOf(cardFor('Topology / dependency'))).toBe('20%');
    expect(pctOf(cardFor('Causal chain'))).toBe('15%');
    expect(pctOf(cardFor('Change anchor'))).toBe('25%');
    expect(pctOf(cardFor('Temporal proximity'))).toBe('5%');
    expect(barWidthOf(cardFor('Root-cause signature'))).toBe('35%');
    expect(noteOf(cardFor('Change anchor'))).toContain('≤1h before the first alert');
    expect(noteOf(cardFor('Temporal proximity'))).toContain('the aggressive window profile');
  });

  it('falls back to — and the active profile when config is present but windows/active_profile are missing', () => {
    render(<DimensionCards config={{ weights: { signature: 0.5 } }} />);
    expect(pctOf(cardFor('Root-cause signature'))).toBe('50%');
    expect(noteOf(cardFor('Change anchor'))).toContain('≤—');
    expect(noteOf(cardFor('Temporal proximity'))).toContain('the active window profile');
  });

  it('shows the raw (unclamped) percentage but clamps the bar width to [0, 100]', () => {
    render(<DimensionCards config={{ weights: { signature: 1.5, topology: -0.3 } }} />);
    expect(pctOf(cardFor('Root-cause signature'))).toBe('150%');
    expect(pctOf(cardFor('Topology / dependency'))).toBe('-30%');
    expect(barWidthOf(cardFor('Root-cause signature'))).toBe('100%');
    expect(barWidthOf(cardFor('Topology / dependency'))).toBe('0%');
  });
});
