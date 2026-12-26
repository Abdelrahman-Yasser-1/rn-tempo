---
status: implemented
owner: rn-tempo
created: 2026-11-02
---

# Items

## Problem

The samples module needs a complete reference feature (list, details, create) that shows the full feature pattern: paginated server data, search, forms, flags and loading, empty and error states.

## User stories

- As a user, I want to browse a long list of items that loads more as I scroll, so that I can find what I need.
- As a user, I want to search items by title, so that I can narrow the list quickly.
- As a user, I want to see an item's image, price and details, so that I can decide about it.
- As a user, I want to add a new item, so that the catalog stays current.
- As a user, I want to sort the list and see one category, so that I can compare items.
- As a user, I want to correct or delete an item, so that the catalog stays right.
- As a developer, I want a reference feature, so that I can copy its structure for my own features.

## Acceptance criteria

- **AC-1** Given ItemsList, when the user scrolls to the end, then the next page (limit 20) loads.
- **AC-2** Given ItemsList, when pulled to refresh, then the list reloads from the first page.
- **AC-3** Given no results, then an empty state shows; given a failed request, then an error state with Retry shows.
- **AC-4** Given the search field, when the user types, then the server search runs once, 300 ms after typing stops.
- **AC-5** Given a valid ItemCreate form, when submitted, then the item is created and the list is invalidated.
- **AC-6** Given the `itemsCreateEnabled` flag is off, then the create button is hidden and ItemCreate shows an unavailable state.
- **AC-7** Given an item id, when ItemDetails opens, then a shimmer shows, then title, image and formatted price.
- **AC-8** Given ItemsList, when the user chooses a category or a way to sort, then the list loads from the first page with it, also together with a search. Choosing the category again shows all.
- **AC-9** Given ItemEdit, when a changed form is submitted, then only the changed fields are sent, and the details and the list show the new values. An unchanged form sends nothing.
- **AC-10** Given ItemDetails, when the user deletes the item and confirms, then the item is deleted, the screen closes and the list is invalidated. Without the confirmation nothing happens.
- **AC-11** Given an item that is already gone, when it is changed or deleted, then a message says so and the list reloads.

## Out of scope

- Who may change which item: every signed-in user may change all of them.
- Offline persistence of the list.
- Image upload for new items.

## Open questions

-
