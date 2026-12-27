/** What the scene takes and tells. Plain values only: no view reads the bridge. */

/** A key of SOILS in `soils.ts`. */
export type Soil = string;
/** `letter`: size of the text in pixels, as on the root of the page. */
export type Look = { mode: "dark" | "light"; motion: "normal" | "little"; letter: number; spacing: "normal" | "wide" };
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
  /** How long it runs, in a few words, beside the name of the AI. */
  time: string | null;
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
  /** The person turned the wheel back. Esc belongs to the page. */
  onLeave?(): void;
  onFail?(message: string): void;
};

export interface LandView {
  show(plots: Plot[], look: Look): void;
  /** Goes to one project. */
  focus(id: string): void;
  /** Goes back to all of them. */
  whole(): void;
  stop(): void;
}
export interface NestView {
  show(plot: Plot, chambers: Chamber[], look: Look): void;
  focus(id: number | null): void;
  stop(): void;
}
