import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { makeApi, renderWithApi, STOPPED } from '../test/fakeApi';
import { Footer } from './Footer';
import { RightBar } from './RightBar';
import { initialProjectState } from './projectStore';

describe('Studio footer and right bar', () => {
  it('AC-2 uses only supplied Info metadata and exposes drawer and layout controls', async () => {
    const toggle = vi.fn();
    const drawer = vi.fn();
    renderWithApi(
      <>
        <RightBar backend={STOPPED} panel="Info" onPanel={vi.fn()} />
        <Footer
          backend={STOPPED}
          project={initialProjectState()}
          onDrawer={drawer}
          onToggle={toggle}
        />
      </>,
      makeApi(),
    );
    const info = screen.getByRole('complementary', { name: 'Project context' });
    expect(within(info).getByText('/work/shop')).toBeInTheDocument();
    expect(within(info).getByText('Not running')).toBeInTheDocument();
    expect(screen.getByRole('contentinfo')).toHaveTextContent('CA: not set up');
    await userEvent.click(screen.getByRole('button', { name: 'Console' }));
    expect(drawer).toHaveBeenCalledWith('Console');
    await userEvent.click(screen.getByRole('button', { name: 'Toggle right bar' }));
    expect(toggle).toHaveBeenCalledWith('right');
  });
});
