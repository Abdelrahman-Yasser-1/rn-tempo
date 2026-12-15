import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { KeyValueTable } from './KeyValueTable';
import type { KeyValueRow } from './KeyValueTable';

const row: KeyValueRow = { id: 'a', enabled: true, key: 'host', value: '{{base}}', description: 'Server' };
const initial: readonly KeyValueRow[] = [row];
const labels = { table: 'Headers', enabled: 'Enabled', key: 'Key', value: 'Value', description: 'Description', add: 'Add row', rowMenu: 'Row actions', delete: 'Delete row', bulk: 'Bulk edit', bulkInput: 'Header lines' };
function Table() {
  const [rows, setRows] = useState(initial);
  return <KeyValueTable rows={rows} onChange={setRows} createRow={() => ({ id: 'new', enabled: true, key: '', value: '', description: '' })} labels={labels} renderValueHighlight={(value) => <mark>{value}</mark>} />;
}
describe('KeyValueTable', () => {
  it('AC-1: exposes a named table and labelled row fields', () => { render(<Table />); expect(screen.getByRole('table')).toHaveAccessibleName('Headers'); expect(screen.getByLabelText('Key 1')).toHaveValue('host'); expect(screen.getByLabelText('Description 1')).toHaveValue('Server'); });
  it('AC-2: checkbox updates the controlled enabled flag', async () => { render(<Table />); await userEvent.click(screen.getByRole('checkbox')); expect(screen.getByRole('checkbox')).not.toBeChecked(); });
  it('AC-3: edits preserve identity and other fields', () => { const change = vi.fn(); render(<KeyValueTable rows={initial} onChange={change} createRow={() => row} labels={labels} />); fireEvent.change(screen.getByLabelText('Value 1'), { target: { value: 'next' } }); expect(change).toHaveBeenCalledWith([{ id: 'a', enabled: true, key: 'host', value: 'next', description: 'Server' }]); expect(screen.getByLabelText('Value 1')).toHaveValue('{{base}}'); });
  it('AC-4: adds a final row and focuses its key', async () => { render(<Table />); await userEvent.click(screen.getByText('Add row')); expect(screen.getAllByRole('row')).toHaveLength(3); expect(screen.getByLabelText('Key 2')).toHaveFocus(); });
  it('AC-5: persistent menu deletes and moves focus to add', async () => { render(<Table />); await userEvent.click(screen.getByLabelText('Row actions 1')); await userEvent.keyboard('[Enter]'); expect(screen.queryByLabelText('Key 1')).toBeNull(); expect(screen.getByText('Add row')).toHaveFocus(); });
  it('AC-6: menu Escape restores the row menu button', async () => { render(<Table />); await userEvent.click(screen.getByLabelText('Row actions 1')); await userEvent.keyboard('[Escape]'); expect(screen.getByLabelText('Row actions 1')).toHaveFocus(); });
  it('AC-7: bulk edits preserve matching row metadata and split only the first colon', async () => { render(<Table />); await userEvent.click(screen.getByText('Bulk edit')); const input = screen.getByLabelText('Header lines'); expect(input).toHaveValue('host: {{base}}'); fireEvent.change(input, { target: { value: 'host: https://example.com\nx: 2' } }); await userEvent.click(screen.getByText('Bulk edit')); expect(screen.getByLabelText('Value 1')).toHaveValue('https://example.com'); expect(screen.getByLabelText('Description 1')).toHaveValue('Server'); expect(screen.getByLabelText('Key 2')).toHaveValue('x'); });
  it('AC-9: empty bulk input deletes all rows and restores the toggle', async () => { render(<Table />); await userEvent.click(screen.getByText('Bulk edit')); expect(screen.getByLabelText('Header lines')).toHaveFocus(); fireEvent.change(screen.getByLabelText('Header lines'), { target: { value: '  \n' } }); await userEvent.click(screen.getByText('Bulk edit')); expect(screen.getAllByRole('row')).toHaveLength(1); expect(screen.getByText('Bulk edit')).toHaveAttribute('aria-pressed', 'false'); });
  it('AC-10: duplicate keys retain distinct disabled flags and descriptions', async () => {
    const change = vi.fn(); const duplicate = [{ ...row, enabled: false }, { ...row, id: 'b', description: 'Second' }];
    render(<KeyValueTable rows={duplicate} onChange={change} createRow={() => ({ ...row, id: 'new' })} labels={labels} />);
    await userEvent.click(screen.getByText('Bulk edit')); fireEvent.change(screen.getByLabelText('Header lines'), { target: { value: 'host: first\nhost: second' } }); await userEvent.click(screen.getByText('Bulk edit'));
    expect(change).toHaveBeenCalledWith([{ id: 'a', enabled: false, key: 'host', value: 'first', description: 'Server' }, { id: 'b', enabled: true, key: 'host', value: 'second', description: 'Second' }]);
  });
  it('AC-11: bulk entry accepts CRLF, no-colon values, and blank lines', async () => { render(<Table />); await userEvent.click(screen.getByText('Bulk edit')); fireEvent.change(screen.getByLabelText('Header lines'), { target: { value: '\r\nhost\r\n' } }); await userEvent.click(screen.getByText('Bulk edit')); expect(screen.getByLabelText('Key 1')).toHaveValue('host'); expect(screen.getByLabelText('Value 1')).toHaveValue(''); });
  it('AC-12: external rows remove a currently open row menu', async () => { const view = render(<KeyValueTable rows={initial} onChange={() => undefined} createRow={() => row} labels={labels} />); await userEvent.click(screen.getByLabelText('Row actions 1')); view.rerender(<KeyValueTable rows={[]} onChange={() => undefined} createRow={() => row} labels={labels} />); expect(screen.queryByRole('menu')).toBeNull(); });
  it('AC-8: exposes a variable highlight without replacing the editable field', () => { render(<Table />); expect(within(screen.getByRole('table')).getByText('{{base}}', { selector: 'mark' })).toBeVisible(); expect(screen.getByLabelText('Value 1')).toHaveValue('{{base}}'); });
  it('AC-13: compact shows only the name and value columns', () => { render(<KeyValueTable rows={initial} onChange={() => undefined} createRow={() => row} labels={labels} compact />); expect(screen.getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual(['Name', 'Value', '']); expect(screen.queryByRole('checkbox')).toBeNull(); expect(screen.queryByLabelText('Description 1')).toBeNull(); expect(screen.getByLabelText('Value 1')).toHaveValue('{{base}}'); });
  it('AC-M7: headers are one short word, with the long name as the accessible name', () => {
    render(<KeyValueTable rows={initial} onChange={() => undefined} createRow={() => row} labels={labels} />);
    const headers = screen.getAllByRole('columnheader');
    expect(headers.map((cell) => cell.textContent)).toEqual(['On', 'Name', 'Value', 'Note', '']);
    expect(headers.map((cell) => cell.getAttribute('aria-label'))).toEqual([labels.enabled, labels.key, labels.value, labels.description, labels.rowMenu]);
  });
});
