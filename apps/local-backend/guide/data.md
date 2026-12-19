---
title: Content and tables
summary: Edit table records in a grid, select several at once and move data with JSON or CSV files.
screen: [data]
keywords: [table, collection, records, record editor, fields, grid, json, csv, import, export, response]
level: basics
questions: [How do I edit a record?, How do I add a record?, How do I import records from a CSV file?]
---
# Content and tables

Content lists the running backend's tables, then Content, Users and tokens, and Media. Choose a table to see its records in a grid, with how many it holds, the address that serves it and its fields. The + button makes a new table. Its Fields tab adds, changes and removes fields and says who can read and write each.

Double-click a cell, or press ↵ on it, to edit it. Tab saves and moves on, Esc cancels.

↵ on an id, or a double-click on it, opens the whole record beside the grid. Each field gets a control for its type: text, number, a switch, a date, a list, a related record, a file from Media or JSON. A value that cannot be read is named beside its field. Save (⌘S) sends only the changed fields and can be undone; Revert drops your edits. Unsaved changes are asked about first. New record opens the same editor empty.

Select records with their checkboxes, ⌘-click, ⇧-click or Space. The bar below the grid can set one field on all of them, duplicate, export or delete them; deleting always asks first.

Export saves the table as JSON or CSV. Import previews a file's records first and names the columns the table has no field for. ••• then Generate rows adds 1 to 1000 made-up records; the same seed repeats them. Editing needs write access; viewers can read records.

See Public content locales for language negotiation.
