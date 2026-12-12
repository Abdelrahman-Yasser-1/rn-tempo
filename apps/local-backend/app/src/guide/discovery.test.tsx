import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { DidYouKnow } from './DidYouKnow';
import { pickSuggestion, releasesToShow, WHATS_NEW_SEEN, type Release } from './discovery';
import { WhatsNew } from './WhatsNew';

afterEach(() => { localStorage.clear(); });
const releases: Release[] = [
  { version: '1.0.4', items: [{ title: 'Scenarios match the request', text: 'A scenario can answer only when a header matches.', page: 'scenario-conditions' }] },
  { version: '1.0.3', items: [{ title: 'Linux builds', text: 'An AppImage and a .deb.' }] },
];

it('AC-9: J6 suggests the first built feature not tried or dismissed, from local flags only', () => {
  expect(pickSuggestion(new Set(), [])?.flag).toBe('switch-scenario');
  expect(pickSuggestion(new Set(['switch-scenario']), ['did-you-know-save-as-scenario'])?.flag).toBe('simulate-offline');
  expect(pickSuggestion(new Set(['switch-scenario', 'save-as-scenario', 'simulate-offline', 'env-secret', 'mcp', 'export-openapi']), [])).toBeNull();
});

it('AC-9: J6 shows one Did you know with Show me, and Dismiss hides it for good', () => {
  const onShowMe = vi.fn();
  const { unmount } = render(<DidYouKnow used={new Set()} onShowMe={onShowMe} />);
  expect(screen.getAllByRole('complementary', { name: 'Did you know' })).toHaveLength(1);
  fireEvent.click(screen.getByRole('button', { name: 'Show me' }));
  expect(onShowMe).toHaveBeenCalledWith({ page: 'scenario-conditions', place: 'mocks' });
  fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
  expect(screen.queryByRole('complementary', { name: 'Did you know' })).toBeNull();
  unmount();
  render(<DidYouKnow used={new Set()} onShowMe={onShowMe} />);
  expect(screen.getByText(/saved as a scenario/)).toBeInTheDocument();
});

it('AC-9: J6 hides Did you know while tips are off', () => {
  localStorage.setItem('mockyard.tips.enabled', 'false');
  render(<DidYouKnow used={new Set()} onShowMe={vi.fn()} />);
  expect(screen.queryByRole('complementary', { name: 'Did you know' })).toBeNull();
});

it('AC-9: J6 picks the releases newer than the one seen, and none on a first launch', () => {
  expect(releasesToShow(releases, null)).toEqual([]);
  expect(releasesToShow(releases, '1.0.4')).toEqual([]);
  expect(releasesToShow(releases, '1.0.3').map((r) => r.version)).toEqual(['1.0.4']);
  expect(releasesToShow(releases, '').map((r) => r.version)).toEqual(['1.0.4']);
  expect(releasesToShow([], '1.0.3')).toEqual([]);
});

it('AC-9: J6 shows What\'s new once per version and links to the guide page', () => {
  const { unmount } = render(<WhatsNew releases={releases} onGuide={vi.fn()} />);
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(localStorage.getItem(WHATS_NEW_SEEN)).toBe('1.0.4');
  unmount();
  localStorage.setItem(WHATS_NEW_SEEN, '1.0.3');
  const onGuide = vi.fn();
  const second = render(<WhatsNew releases={releases} onGuide={onGuide} />);
  expect(screen.getByRole('dialog', { name: "What's new in 1.0.4" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Learn more: Scenarios match the request' }));
  expect(onGuide).toHaveBeenCalledWith('scenario-conditions');
  expect(screen.queryByRole('dialog')).toBeNull();
  second.unmount();
  render(<WhatsNew releases={releases} onGuide={onGuide} />);
  expect(screen.queryByRole('dialog')).toBeNull();
});
