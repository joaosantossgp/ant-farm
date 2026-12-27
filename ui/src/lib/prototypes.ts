/**
 * A question for the owner, answered by looking at its variants in the running app. It lives in a `<Screen>.prototype.ts`
 * file next to the screen, which exports `prototype: Prototype`.
 */
export type PrototypeStop = {
  /** Names the thing to look at. */
  label: string;
  /** Route to open first. Omit to stay on the screen in use. */
  route?: string;
  /** Opens the thing through the app's own controls. Stops at `signal`. When it cannot open, returns the plain line to show in its place. */
  open?(signal: AbortSignal): void | string | Promise<void | string>;
  /** Selector of what to look at, when it is small: side by side, each copy shows that part of the screen at real size. */
  closeUp?: string;
  /** With `closeUp`, for what is as wide as the window: the copies stand one under the other, each showing this many px from its top. */
  strip?: number;
  /** Closes what `open()` opened, without recording anything. */
  close?(): void;
};

export type Prototype = {
  /** Unique id; also names the stored variant choice. */
  id: string;
  /** The screen being prototyped. */
  screen: string;
  /** The route that shows the screen. Omit for the screen in use. */
  route?: string;
  /** The design question the variants answer. */
  question: string;
  /** One plain line for the owner: what kind of thing this is. */
  about?: string;
  /** Variant keys in display order; the first is the default. */
  variants: readonly [string, ...string[]];
  /** One line per variant key: what it changes. */
  notes?: Record<string, string>;
  /** What the builder would choose, and one plain sentence on why. */
  recommended?: { variant: string; why: string };
  /** Where the difference shows, in the order to look at it. */
  stops?: readonly PrototypeStop[];
};
