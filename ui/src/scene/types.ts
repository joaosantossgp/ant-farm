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

/** A part of a project: a chamber of its nest. */
export type Part = {
  id: string;
  name: string;
  /** How big it is beside the others, in any unit. null: not known, and it is drawn as one of the middle. */
  size: number | null;
  /** Tasks let in that belong to it, since ever; and how many of them are recent. null: not known, so nothing grows there. */
  delivered: number | null;
  recent: number | null;
  /** Parts with the same word belong together. Only a tree asks, and gives them one branch. */
  kin?: string;
};
/** A task as a leaf. "called": the person clicked, and the driver gave no sign yet. "done": it was let in just now, and `delivered`
 * of its part counts it already. */
export type Leaf = {
  id: number;
  title: string;
  /** The title of its issue, when `title` is another. */
  original?: string | null;
  /** The part it touches most; null when nobody knows. */
  part: string | null;
  state: "queued" | "called" | "runs" | "waits" | "failed" | "done";
  work: Body;
  ai: string | null;
  /** It runs, and its AI was not chosen yet. */
  choosing?: boolean;
  /** 0 to 1: how much of it is built, 1 only when the building ended. */
  cut: number;
};
/** What a nest holds. `lost`: what was delivered and belongs to no part. `reading`: more of it is still to come, and a leaf that comes next was there
 * all the time. */
export type Inside = { parts: Part[]; lost: Pick<Part, "delivered" | "recent">; leaves: Leaf[]; reading?: boolean };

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
  /** A leaf was clicked: outside, on its way or in its chamber. */
  onPick?(id: number): void;
  /** A chamber was clicked, where no leaf is. null: the one of what belongs nowhere. */
  onPart?(id: string | null): void;
  /** The leaf that is under the pointer, and where that is, in the window. */
  onOver?(id: number | null, x: number, y: number): void;
  /** The empty boxes for the words of a nest. The view places them, and puts the class `few` on the tasks of a chamber where only the first one
   * fits, with how many more in an element `more`, and `alone` where only their signs do. */
  onTags?(tags: NestTags): void;
  /** The person turned the wheel back. Esc belongs to the page. */
  onLeave?(): void;
  onFail?(message: string): void;
};
/** `parts`: for the name of each chamber and for the tasks that are in it; null is the one of what belongs nowhere. `leaves`: over
 * each leaf on the ground that waits for its turn. */
export type NestTags = { parts: Map<string | null, { name: HTMLElement; tasks: HTMLElement }>; leaves: Map<number, HTMLElement> };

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
  /** At the left, at the right and at the bottom the soil goes on, but nothing is dug there. */
  margin: Margin;
  /** The look of #248, that the owner has not seen moving yet: the page of the app leaves it off. Set it before the first `show`. */
  tree: boolean;
  /** Digs it ahead when nobody is inside yet. */
  show(plot: Plot, inside: Inside, look: Look): void;
  /** Keeps one task lit, or none. */
  focus(id: number | null): void;
  /** Lights a task wherever it is, as the pointer does. */
  point(id: number | null): void;
  /** Goes near the chamber of a part, by its id, null for what belongs nowhere; without one, back to all of the nest. `right`: what the page has there meanwhile. */
  near(part?: string | null, right?: number): void;
  /** The page wrote the words in their boxes: puts each where it has room. */
  fit(): void;
  stop(): void;
}
