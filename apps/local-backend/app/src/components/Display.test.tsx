import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { EmptyState } from './EmptyState';
import { StatusChip } from './StatusChip';

describe('EmptyState and StatusChip', () => {
  it('AC-1: renders the empty title and guidance', () => { render(<EmptyState title="No requests" text="Create a request" />); expect(screen.getByRole('heading')).toHaveTextContent('No requests'); expect(screen.getByText('Create a request')).toBeVisible(); });
  it('AC-2: primary action works by keyboard', async () => { const action = vi.fn(); render(<EmptyState title="Empty" text="Start" primaryAction={{ label: 'Create', onClick: action }} />); await userEvent.tab(); await userEvent.keyboard('[Enter]'); expect(action).toHaveBeenCalledOnce(); });
  it('AC-3: secondary action remains visible and reachable', async () => { const action = vi.fn(); render(<EmptyState title="Empty" text="Start" secondaryAction={{ label: 'Learn', onClick: action }} />); await userEvent.tab(); await userEvent.keyboard(' '); expect(action).toHaveBeenCalledOnce(); });
  it('AC-4: treats the supplied empty illustration as decorative', () => { render(<EmptyState title="Empty" text="Start" icon={<svg data-testid="icon" />} />); expect(screen.getByTestId('icon').parentElement).toHaveAttribute('aria-hidden', 'true'); });
  it.each(['ok', 'warn', 'bad', 'info', 'neutral'] as const)('AC-5: %s status preserves visible text and an icon', (tone) => { render(<StatusChip tone={tone} text="Service status" icon={<svg data-testid="icon" />} />); expect(screen.getByText('Service status')).toBeVisible(); expect(screen.getByTestId('icon').parentElement).toHaveAttribute('aria-hidden', 'true'); });
});
