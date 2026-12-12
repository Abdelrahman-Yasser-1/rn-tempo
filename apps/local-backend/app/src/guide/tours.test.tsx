import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { guidePages } from './index';
import { Tour } from './Tour';
import { TOUR_STEPS } from './tourSteps';
import { TOURS, tourFor } from './tours';

afterEach(() => { localStorage.clear(); });

it('AC-10: J5 every tour has three to five steps and starts from real guide pages', () => {
  const ids = new Set(guidePages().map((page) => page.id));
  for (const tour of TOURS) {
    const steps = TOUR_STEPS[tour.id] ?? [];
    expect(steps.length, tour.id).toBeGreaterThanOrEqual(3);
    expect(steps.length, tour.id).toBeLessThanOrEqual(5);
    for (const page of tour.pages) expect(ids.has(page), page).toBe(true);
  }
  expect(Object.keys(TOUR_STEPS).sort()).toEqual(TOURS.map((tour) => tour.id).sort());
  expect(tourFor('requests')?.id).toBe('runner');
});

it('AC-10: J5 moves with the keyboard, lights the part on screen and gives focus back after Esc', () => {
  const tour = TOURS.find((entry) => entry.id === 'agents');
  if (tour === undefined) throw new Error('No agents tour');
  const onEnd = vi.fn();
  render(<><button type="button">Before</button><section aria-label="Connect an agent">Snippet</section></>);
  screen.getByRole('button', { name: 'Before' }).focus();
  const view = render(<Tour tour={tour} onEnd={onEnd} />);
  expect(screen.getByRole('dialog', { name: 'Connect an agent' })).toHaveTextContent('AI agents · 1 of 3');
  expect(document.querySelector('.guide-tour-hole')).not.toBeNull();
  expect(screen.getByRole('button', { name: 'Next' })).toHaveFocus();
  fireEvent.keyDown(screen.getByRole('button', { name: 'Next' }), { key: 'ArrowRight' });
  expect(screen.getByRole('dialog', { name: 'Access' })).toBeInTheDocument();
  expect(document.querySelector('.guide-tour-scrim')).not.toBeNull();
  fireEvent.keyDown(screen.getByRole('button', { name: 'Next' }), { key: 'ArrowLeft' });
  expect(screen.getByRole('dialog', { name: 'Connect an agent' })).toBeInTheDocument();
  fireEvent.keyDown(screen.getByRole('button', { name: 'Next' }), { key: 'Escape' });
  expect(onEnd).toHaveBeenCalledTimes(1);
  expect(localStorage.getItem('mockyard.tours.seen')).toBe('["agents"]');
  view.unmount();
  expect(screen.getByRole('button', { name: 'Before' })).toHaveFocus();
});

it('AC-10: J5 ends with Done on the last step', () => {
  const tour = TOURS.find((entry) => entry.id === 'devices');
  if (tour === undefined) throw new Error('No devices tour');
  const onEnd = vi.fn();
  render(<Tour tour={tour} onEnd={onEnd} />);
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  fireEvent.click(screen.getByRole('button', { name: 'Done' }));
  expect(onEnd).toHaveBeenCalledTimes(1);
});
