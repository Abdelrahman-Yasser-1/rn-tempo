import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Sidebar } from './Sidebar';
import type { SectionId } from './sections';

function Harness() {
  const [selected, setSelected] = useState<SectionId>('endpoints');
  const [collapsed, setCollapsed] = useState<readonly string[]>([]);
  return (
    <Sidebar
      selected={selected}
      collapsed={collapsed}
      onSelect={setSelected}
      onToggleBand={(band) => {
        setCollapsed(
          collapsed.includes(band)
            ? collapsed.filter((value) => value !== band)
            : [...collapsed, band],
        );
      }}
    />
  );
}
describe('Studio sidebar', () => {
  it('AC-1 selects with keyboard, keeps one tab stop and supports collapsed bands', async () => {
    render(<Harness />);
    expect(screen.getByRole('listbox', { name: 'Project sections' })).toBeInTheDocument();
    const endpoints = screen.getByRole('option', { name: 'Endpoints' });
    endpoints.focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(screen.getByRole('option', { name: 'Data' })).toHaveFocus();
    expect(screen.getByRole('option', { name: 'Data' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getAllByRole('option').filter((node) => node.tabIndex === 0)).toHaveLength(1);
    await userEvent.click(screen.getByRole('button', { name: 'Build' }));
    expect(screen.queryByRole('option', { name: 'Endpoints' })).toBeNull();
    expect(screen.getAllByRole('option').filter((node) => node.tabIndex === 0)).toHaveLength(1);
    await userEvent.click(screen.getByRole('option', { name: 'Requests' }));
    expect(screen.getByRole('option', { name: 'Requests' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });
  it('AC-2 exposes selected and focused menus and supports Shift+F10', async () => {
    render(<Harness />);
    expect(screen.queryByRole('button', { name: 'Actions for Data' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Actions for Endpoints' })).toBeInTheDocument();
    screen.getByRole('option', { name: 'Data' }).focus();
    await userEvent.keyboard('{Shift>}{F10}{/Shift}');
    expect(screen.getByRole('menu', { name: 'Section actions' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Open Data' }));
    expect(screen.getByRole('option', { name: 'Data' })).toHaveAttribute('aria-selected', 'true');
  });
});
