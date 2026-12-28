# public

Copied as it is into `ui/dist`: the fonts with their licences, and `look.js`.

- `look.js` runs before the first paint and before the page: plain JavaScript in a file of its own, because the
  content policy allows no script in the HTML. It reads what `address` of `ant_farm/__main__.py` puts after the `#`.
- The page reads the same values from the root afterwards: `ui/src/lib/look.ts`.

Check: `tests/test_settings.py`, and a start in the light mode with no dark flash.
