import { useId, useState } from 'react';
import { ContextMenu, ListBox, ListRow, useSelection } from '../components';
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
  onPermanent,
  showTeam = false,
  showSettings = true,
}: Readonly<{
  showTeam?: boolean;
  showSettings?: boolean;
  onPermanent?: (id: SectionId) => void;
  selected: SectionId | null;
  collapsed: readonly string[];
  onSelect: (id: SectionId) => void;
  onToggleBand: (band: Band) => void;
}>) {
  const prefix = useId();
  const [focused, setFocused] = useState<string | null>(selected);
  const [menu, setMenu] = useState<RowMenuRequest | null>(null);
  const permitted = SECTIONS.filter(
    (section) => (section.id !== 'team' || showTeam) && (section.id !== 'settings' || showSettings),
  );
  const visible = permitted.filter(
    (section) => section.band === null || !collapsed.includes(section.band),
  );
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
    <nav
      className="studio-sidebar"
      aria-label={text.navigation}
      onDoubleClick={(event) => {
        const id = (event.target as HTMLElement)
          .closest('[data-selection-id]')
          ?.getAttribute('data-selection-id');
        if (isSectionId(id)) onPermanent?.(id);
      }}
    >
      <ListBox label={text.sections} ids={ids}>
        <ListRow
          selectionMenu
          id="overview"
          title={sectionById('overview').label}
          icon={<Icon name="layers" />}
          selection={selection}
          menuLabel={text.actionsFor(sectionById('overview').label)}
          onMenu={setMenu}
        />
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
                permitted
                  .filter((section) => section.band === band)
                  .map((section) => (
                    <ListRow
                      selectionMenu
                      key={section.id}
                      id={section.id}
                      title={section.label}
                      icon={<Icon name={section.icon} />}
                      status={
                        section.oldTab === null ? (
                          <small className="studio-soon">{copy.soon}</small>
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
