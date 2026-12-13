---
title: Content and tables
summary: Edit table records in a grid, select several at once and move data with JSON or CSV files.
screen: [data]
keywords: [table, collection, records, fields, grid, json, csv, import, export, response]
level: basics
questions: [How do I edit a record?, How do I import records from a CSV file?]
---
# Content and tables

Content lists the running backend's tables, then Content, Users and tokens, and Media. Choose a table to see its records in a grid. The header shows how many records it holds, the address that serves it and its number of fields. The + button makes a new table; add its fields with Edit fields in the ••• menu.

Double-click a cell, or press ↵ on it, to edit it. Tab saves and moves to the next cell, Esc cancels and ↵ saves. Arrow keys move between cells. ↵ on an id opens the whole record. Choose a column header to sort by it.

Select records with their checkboxes, ⌘-click, ⇧-click or Space. The bar below the grid can set one field on all of them, duplicate them, export them or delete them; deleting always asks first. ⌘⌫ asks to delete the selection.

Export saves the whole table as JSON or CSV. Import reads a JSON or CSV file and previews its records first, naming any columns the table has no field for, which are left out. Editing and importing need write access.

A stopped backend shows one line: start it to see and edit its content.
