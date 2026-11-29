# Studio lists, menus and tabs

Implementation plan: build and test selection/ListRow first, ContextMenu second,
Tabs third, then run the app lint, typecheck, component tests, full tests, brand
and boundary checks. No dependencies or old UI changes. The supplied C2a brief
and `specs/ws17-backend-app-v2/spec.md` define the interactions; the Studio
design and `src/design` define all visual values.

- `selection/`: controlled selection state (IDs, focus and range anchor), rows,
  and a bulk action bar. Context requests contain the resulting selection so
  callers never act on a stale controlled render. A selected row preserves the
  selection when opening its menu; an unselected row becomes the selection.
- `context-menu/`: controlled anchor/open state with incidental keyboard and
  submenu focus state. Item callbacks close the menu and restore trigger focus.
- `tabs/`: controlled items, active ID, preview and dirty flags. Callbacks own
  closing, pinning, promotion and reordering; the component never discards edits.

Review focus: deleted selection anchors, selected versus unselected context
targets, disabled menu reasons and submenu focus, preview promotion on editing,
and tab focus/drag order. Tests cover these cases and the required shortcuts.

Each group imports its own CSS and the existing Studio tokens. All visible and
accessible strings come from props. Import components directly from their group;
there is deliberately no barrel that forces the other groups into a consumer.

## Selection and rows

```tsx
const [value, onChange] = useState(emptySelection);
const [menu, setMenu] = useState<RowMenuRequest | null>(null);
const selection = useSelection({ ids, value, onChange });

<ListBox label={labels.list} ids={ids}>
  {rows.map(row => <ListRow key={row.id} {...row} selection={selection}
    menuLabel={labels.rowMenu(row.title)} onMenu={setMenu} />)}
</ListBox>
<SelectionBar selected={selection.selected} actions={actions}
  label={labels.selection} countLabel={labels.count} clearLabel={labels.clear}
  onClear={selection.clear} />
<ContextMenu label={labels.actions} position={menu?.position ?? null}
  returnFocus={menu?.returnFocus} onClose={() => setMenu(null)}
  items={selectionMenuItems(actions, menu?.selected ?? [])} />
```

Supply unique stable IDs in visible order. Selection state includes `selected`,
`focused` and `anchor`; parent updates must be synchronous. Shift replaces the
selection with an anchored range, Ctrl/Meta toggles, and Ctrl/Meta+Shift adds a
range. Ctrl/Meta+arrows moves focus alone. Space toggles; Escape clears. Removed
IDs are ignored. SelectionBar appears at two selections, formats its count via
props, and shares actions with the menu through `selectionMenuItems`.

Right-click, Shift+F10, ContextMenu key and the persistent row menu all call
`onMenu`. A selected row preserves the selection; an unselected row selects
itself. Use the request's `selected` snapshot to avoid a stale controlled value.
The option and menu button are siblings. ListBox uses `aria-owns` to own only the
options, keeping the separate menu buttons accessible rather than flattening
interactive descendants inside options. Pass the same `ids` order to ListBox
and useSelection. Subtitle is an accessible description; icons are decorative.

## ContextMenu

`position: null` closes it. The caller owns `position`, `items`, `onClose` and
optionally `returnFocus`. Without an explicit trigger it remembers the focused
element at opening. `menuPosition(element)` anchors keyboard/button menus;
right-click supplies client coordinates. Menus portal to `document.body`, clamp
to the viewport, scroll if needed, and close on outside pointer/click, Escape,
Tab or window resize. Focus returns on dismissal unless an action moved focus
elsewhere or the trigger was removed.

Items are actions (`id`, `label`, `onSelect`, optional `shortcut`, `danger`,
`disabledReason`), separators (`id`, `separator: true`), or submenus (`id`,
`label`, `children` of actions). Disabled actions remain focusable so their
reason tooltip can be read, but never execute. Up/Down wrap, Home/End jump,
type-ahead matches labels (700 ms reset; repeated characters cycle), Right/Enter
opens a submenu and Left returns. Escape dismisses the whole menu. Submenus are
one level by type. All action labels and shortcut hints come from props.

## Tabs

`Tabs` receives `id` (unique group ID), `variant`, controlled `tabs`, `activeId`,
`labels`, and callbacks for activate, close, pin, permanence and reorder. The
project variant uses raised title-bar tabs and an optional running dot; editor
tabs have an active underline. Close buttons are persistent siblings of tabs;
`aria-owns` keeps them outside the tablist's accessibility ownership.

Render a `TabPanel groupId={id} tabId={tab.id} active={...}` per tab. It supplies
IDs, `aria-labelledby`, focusability and hidden state; `tabWiring` exposes the
same IDs for custom panels. Tab IDs may contain punctuation and remain unique
across groups. Arrow keys activate and focus, Home/End jump, Alt+Left/Right
reorder, and HTML drag/drop sends the entire new ID order to `onReorder`.

Preview titles are italic. Double-click calls `onMakePermanent`. For editor
changes, update the controlled model with `editedTab(tab)` (dirty, permanent),
or wire TabPanel's `onEdit` to your editor state. Externally dirty previews also
request promotion once. Editors such as Monaco should report edits explicitly.
Unsaved and running markers have caller-supplied accessible labels.

Middle-click, close buttons and Ctrl/Meta+W request `onClose(ids)`. The shortcut
is scoped to this group's tabs and active panel, avoiding duplicate closes in
project/editor groups. The owner handles unsaved confirmation, removal and the
next active ID. Pinned tabs cannot close until unpinned; bulk close preserves
them. Pinning promotes a preview. Pinning does not change order automatically.
Right-click or Shift+F10/ContextMenu activates the target before showing Close,
Close others, Close all and Pin/Unpin. On overflow, the More button lists every
tab (including offscreen tabs); choosing one activates, focuses and scrolls it
into view. Native horizontal scrolling remains available.

## Styling, validation and commit boundaries

Import `../design/tokens.css` once at the application entry when integrating.
Each component group imports only its own CSS and uses existing `--md-*` tokens
for palette, spacing, type, focus, borders and radii. No animation is introduced.
No product text, state persistence, native shell or old UI is wired here.

Proposed cumulative commits, with matching tests and docs in each:

1. `feat(mockyard): add accessible controlled context menus` — ContextMenu and
   context-menu.css, including its tests and the menu documentation.
2. `feat(mockyard): add list selection and persistent row actions` — useSelection,
   ListRow, SelectionBar and selection.css, their tests and selection docs.
3. `feat(mockyard): add controlled project and editor tabs` — Tabs, tabs.css,
   their tests, public index and tab docs.

Menu precedes lists so the ListRow integration test imports an existing module;
Tabs also depends on ContextMenu. Run lint, typecheck and tests after each group.
