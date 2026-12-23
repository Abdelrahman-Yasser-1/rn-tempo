# Web view

## Purpose

The in-app browser screen: a header with back, reload and "open in browser", over the shared `WebView` component. Belongs to the optional `webview` module.

## Public API

Everything `index.ts` exports. `yarn lint:readmes` fails when this list and the barrel differ, so update both together.

- `WebViewScreen`: Loads an `https` address; any other address shows an error instead.

## Screens and routes

Route `WebView` of the root stack. Open it with `navigate('WebView', { url, title? })`.

## Data

No requests of its own; the page loads inside the web view.

## Spec

No spec of its own.
