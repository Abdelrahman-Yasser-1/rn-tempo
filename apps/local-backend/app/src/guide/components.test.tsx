import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { HelpIcon } from './HelpIcon';
import { HelpLink } from './HelpLink';
import { GuideContext } from './context';
import { Modal } from '../ui/Modal';
import { Tip, useTips } from './Tip';

beforeEach(() => { localStorage.clear(); });
it('AC-6: keyboard help opens a popover and Learn more opens its page', async () => {
  const open = vi.fn();
  render(<GuideContext value={open}><HelpIcon text="A route is an address." page="endpoints" /><HelpLink page="data">Data help</HelpLink></GuideContext>);
  await userEvent.tab();
  await userEvent.keyboard('{Enter}');
  expect(screen.getByRole('dialog', { name: 'Help' })).toHaveTextContent('A route is an address.');
  await userEvent.click(screen.getByRole('button', { name: 'Learn more' }));
  expect(open).toHaveBeenLastCalledWith('endpoints');
  expect(screen.queryByRole('dialog')).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'Data help' }));
  expect(open).toHaveBeenLastCalledWith('data');
});
function Tips() {
  const tips = useTips();
  return <><Tip id="home-intro" screen="home">Home tip</Tip><button onClick={() => { tips.setEnabled(!tips.enabled); }}>Toggle tips</button><button onClick={tips.reset}>Reset tips</button></>;
}
it('AC-6: dismissals survive remount, preferences update all tips and reset restores them', () => {
  const view = render(<Tips />);
  fireEvent.click(screen.getByRole('button', { name: 'Dismiss tip' }));
  expect(screen.queryByText('Home tip')).toBeNull();
  view.unmount();
  render(<Tips />);
  expect(screen.queryByText('Home tip')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Reset tips' }));
  expect(screen.getByText('Home tip')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Toggle tips' }));
  expect(localStorage.getItem('mockyard.tips.enabled')).toBe('false');
  expect(screen.queryByText('Home tip')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Toggle tips' }));
  expect(screen.getByText('Home tip')).toBeInTheDocument();
});
it('AC-6: unavailable or malformed storage keeps help usable', () => {
  localStorage.setItem('mockyard.tips.dismissed', '{}');
  const read = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
  const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
  render(<Tips />);
  expect(screen.getByText('Home tip')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Dismiss tip' }));
  expect(screen.queryByText('Home tip')).toBeNull();
  read.mockRestore(); write.mockRestore();
});
it('AC-6: help inside an implicit label preserves the field name and Space opens help', async () => {
  render(<label>Mode <HelpIcon text="Select a mode." /><select><option>Normal</option></select></label>);
  expect(screen.getByLabelText('Mode ?', { selector: 'select' })).toBeInTheDocument();
  screen.getByRole('button', { name: 'Select a mode.' }).focus();
  await userEvent.keyboard(' ');
  expect(screen.getByRole('dialog', { name: 'Help' })).toHaveTextContent('Select a mode.');
  await userEvent.keyboard('{Escape}');
  expect(screen.getByRole('button', { name: 'Select a mode.' })).toHaveFocus();
});

it('AC-6: a help popover remains keyboard reachable inside a form dialog', async () => {
  render(<Modal title="Edit" onClose={vi.fn()}><HelpIcon text="Field help" /></Modal>);
  await userEvent.tab();
  await userEvent.keyboard('{Enter}');
  expect(screen.getByRole('dialog', { name: 'Help' })).toHaveFocus();
});
it('AC-M16: a tip shows on the first visit only: a tip seen in an earlier session stays hidden', () => {
  localStorage.setItem('mockyard.tips.seen', JSON.stringify(['earlier-tip']));
  render(<><Tip id="earlier-tip" screen="home">Earlier tip</Tip><Tip id="new-tip" screen="home">New tip</Tip></>);
  expect(screen.queryByText('Earlier tip')).toBeNull();
  expect(screen.getByText('New tip')).toBeInTheDocument();
  expect(JSON.parse(localStorage.getItem('mockyard.tips.seen') ?? '[]')).toEqual(['earlier-tip', 'new-tip']);
});
