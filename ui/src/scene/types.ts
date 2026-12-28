/** What the scene takes and tells. Plain values only: no view reads the bridge. */

/** A key of SOILS in `soils.ts`. */
export type Soil = string;
/** `letter`: size of the text in pixels, as on the root of the page. */
export type Look = { mode: "dark" | "light"; motion: "normal" | "little"; letter: number; spacing: "tight" | "normal" | "wide" };
/** null: no kind is known, a plain carrier with no tag of work. */
export type Body = "gardener" | "carrier" | "scout" | "soldier" | null;

/** A project on the land. `star`: a lower one is nearer the centre; null has none. */
export type Plot = {
  id: string;
  name: string;
  soil: Soil;
  star: number | null;
  running: { work: Body; ai: string | null }[];
  needs: "question" | "failed" | null;
  /** What waits or failed, in a few words: under the name, when there is room. */
  line: string | null;
  /** Drawn as quiet, with no ants, whatever `running` says. Who needs the person is lit all the same. */
  dim: boolean;
};

/** A task inside a nest. "queued" is a leaf at the entrance, all others have a chamber. */
export type Chamber = {
  id: number;
  title: string;
  state: "runs" | "waits" | "failed" | "queued" | "done";
  work: Body;
  ai: string | null;
};

/** What the scene needs to show a project by its parts. Python does not give it yet; `docs/design.md` says what each value means there. */
export type Part = {
  id: string;
  name: string;
  /** How big it is beside the others, in any unit: files, lines. */
  size: number;
  /** Tasks let in that belong to it, since ever; and how many of them are recent. */
  delivered: number;
  recent: number;
};
/** A task as a leaf. "called": the person clicked, and the driver gave no sign yet. "done": it was let in just now, and `delivered`
 * of its part counts it already. */
export type Leaf = {
  id: number;
  title: string;
  /** The part it touches most; null when nobody knows. */
  part: string | null;
  state: "queued" | "called" | "runs" | "waits" | "failed" | "done";
  work: Body;
  ai: string | null;
  /** 0 to 1: how much of it is built. Told by the time it takes and the time such a task takes, so never 1 before the building ends. */
  cut: number;
};
export type PartsEvents = {
  /** A leaf was clicked, outside, on the way or in its chamber. */
  onPick?(id: number): void;
  /** A chamber was clicked, where no leaf, piece or ant is. */
  onEnter?(part: string | null): void;
  /** What the pointer is on, for the words of the page. */
  onOver?(id: number | null, x: number, y: number): void;
  /** Each chamber with two empty boxes: over it for its name, under it for the tasks that are there. `null` is the one of the
   * tasks whose part nobody knows. */
  onTags?(tags: Map<string | null, [name: HTMLElement, tasks: HTMLElement]>): void;
  onFail?(message: string): void;
};

/** Space at each side of the window that something else covers, in pixels. */
export type Margin = { left: number; top: number; right: number; bottom: number };

export type LandEvents = {
  /** The pointer is on this project, or on none: a good moment to prepare its nest. */
  onPick?(id: string | null): void;
  onEnter?(id: string): void;
  /** The projects near enough for their card, each with the empty box where the card is drawn. The view places the boxes. */
  onNear?(cards: Map<string, HTMLElement>): void;
  /** Without it a star is only a sign; with it every project shows one, and it can be clicked. */
  onStar?(id: string): void;
  /** Something could not be drawn. */
  onFail?(message: string): void;
};
export type NestEvents = {
  /** A chamber or a leaf at the entrance was clicked. */
  onPick?(id: number): void;
  /** The chambers of the nest, each with the empty box where the name of its task is drawn. The view places the boxes.
   * `alone`: there is room for the sign only. */
  onTags?(tags: Map<number, { box: HTMLElement; alone: boolean }>): void;
  /** The person turned the wheel back. Esc belongs to the page. */
  onLeave?(): void;
  onFail?(message: string): void;
};

export interface LandView {
  /** What the bars and the list cover, so that the land uses what is left. */
  margin: Margin;
  show(plots: Plot[], look: Look): void;
  /** Goes to one project. */
  focus(id: string): void;
  /** Goes back to all of them. */
  whole(): void;
  /** Lights one project, or none, as the pointer does. */
  pick(id: string | null): void;
  /** Nearer (above 1) or farther, around the middle of what is free. */
  zoom(factor: number): void;
  stop(): void;
}
export interface NestView {
  /** At the right and at the bottom the soil goes on, but nothing is dug there. */
  margin: Margin;
  /** Digs it ahead when nobody is inside yet. */
  show(plot: Plot, chambers: Chamber[], look: Look): void;
  /** Rings one chamber, or none. */
  focus(id: number | null): void;
  stop(): void;
}
