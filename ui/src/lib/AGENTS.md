# lib

What the screens share and does not draw.

- `bridge.ts`: the only way to Python, and the types of what comes back. No screen uses
  `window.pywebview`. Nothing checks these types against `ant_farm/`: change both.
- `format.ts`: times and ages, in the time of this computer.
- `prototypes.ts` and `usePrototypeVariant.ts`: how a question with variants is declared,
  and which one is on. The type keeps fields that no code here reads yet, for the dev
  tools to come.

Check: `npm --prefix ui run build`.
