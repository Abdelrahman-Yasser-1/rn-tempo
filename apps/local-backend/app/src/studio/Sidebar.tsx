import { useId, useState } from 'react';
import { ContextMenu, ListBox, ListRow, StatusChip, useSelection } from '../components';
import type { RowMenuRequest } from '../components';
import { Icon } from './Icon';
import { BANDS, SECTIONS, isSectionId, sectionById } from './sections';
import type { Band, SectionId } from './sections';
import { copy, sidebarText as text } from './labels';

export function Sidebar({
  selected,
  collapsed,
  onSelect,
  onToggleBand,
}: Readonly<{
  selected: SectionId | null;
  collapsed: readonly string[];
  onSelect: (id: SectionId) => void;
  onToggleBand: (band: Band) => void;
}>) {
  const prefix = useId();
  const [focused, setFocused] = useState<string | null>(selected);
  const [menu, setMenu] = useState<RowMenuRequest | null>(null);
  const visible = SECTIONS.filter((section) => !collapsed.includes(section.band));
  const ids = visible.map((section) => section.id);
  const selection = useSelection({
    ids,
    value: { selected: selected ? [selected] : [], focused, anchor: selected },
    onChange: (value) => {
      setFocused(value.focused);
      const next = value.selected.at(-1);
      if (isSectionId(next) && next !== selected) onSelect(next);
    },
  });
  const target = menu && isSectionId(menu.id) ? sectionById(menu.id) : null;
  return (
    <nav className="studio-sidebar" aria-label={text.navigation}>
      <ListBox label={text.sections} ids={ids}>
        {BANDS.map((band) => (
          <section key={band}>
            <button
              className="studio-band"
              type="button"
              aria-expanded={!collapsed.includes(band)}
              aria-controls={`${prefix}-${band}`}
              onClick={() => {
                onToggleBand(band);
              }}
            >
              <span aria-hidden="true">{collapsed.includes(band) ? '›' : '⌄'}</span>
              {band}
            </button>
            <div id={`${prefix}-${band}`} hidden={collapsed.includes(band)}>
              {!collapsed.includes(band) &&
                SECTIONS.filter((section) => section.band === band).map((section) => (
                  <ListRow
                    key={section.id}
                    id={section.id}
                    title={section.label}
                    icon={<Icon name={section.icon} />}
                    status={
                      section.oldTab === null ? (
                        <StatusChip tone="neutral" icon="◷" text={copy.soon} />
                      ) : undefined
                    }
                    selection={selection}
                    menuLabel={text.actionsFor(section.label)}
                    onMenu={setMenu}
                  />
                ))}
            </div>
          </section>
        ))}
      </ListBox>
      <ContextMenu
        label={text.actions}
        position={menu?.position ?? null}
        returnFocus={menu?.returnFocus}
        onClose={() => {
          setMenu(null);
        }}
        items={
          target
            ? [
                {
                  id: 'open',
                  label: text.open(target.label),
                  onSelect: () => {
                    onSelect(target.id);
                  },
                },
              ]
            : []
        }
      />
    </nav>
  );
}
