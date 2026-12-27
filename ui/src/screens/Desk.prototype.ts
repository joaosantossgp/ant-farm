import type { Prototype } from "@/lib/prototypes";

export const prototype: Prototype = {
  id: "desk-layout",
  screen: "Desk",
  question: "Should the steps of a run be open all the time, or only when you ask for them?",
  about: "The whole window: what needs you, what runs, what comes next, what was delivered and the plan limit.",
  variants: ["A", "B"],
  notes: {
    A: "One column by priority. The steps open on a click, beside the list or below it.",
    B: "The list on the left. The steps of the running or chosen task always on the right.",
  },
  recommended: {
    variant: "B",
    why: "you see what waits for you and what the agent is doing at once, with no click; A fits better in a narrow window beside other work.",
  },
  stops: [{ label: "The whole window" }],
};
