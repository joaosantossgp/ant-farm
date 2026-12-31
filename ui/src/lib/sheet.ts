/** What the one sheet at the right can hold. `ant_farm/habits.py` has the same names. */
export type SheetName = "front" | "limit" | "list" | "management" | "more" | "part" | "queue" | "reports" | "research" | "settings" | "task" | "tasks" | "unread" | "who";
/** `id`: which front, task, part (null: what belongs nowhere) or research. */
export type View = { name: SheetName; id?: string | number | null };
/** What is open, each one opened from the one before it. Only the last shows, and Esc goes back one. */
export type Stack = readonly View[];

const place = (stack: Stack, { name, id }: View) => stack.findIndex((one) => one.name === name && one.id === id);
export const isOpen = (stack: Stack, name: SheetName, id?: View["id"]) => stack.length > 0 && place(stack, { name, id }) === stack.length - 1;

/** Opened from inside the sheet: over what is there, or back to it when it is there already. */
export function into(stack: Stack, view: View): Stack {
  const at = place(stack, view);
  return at < 0 ? [...stack, view] : stack.slice(0, at + 1);
}
/** Opened from the page: in the place of all that is there. The same one again closes it. */
export const show = (stack: Stack, view: View): Stack => (isOpen(stack, view.name, view.id) ? [] : place(stack, view) < 0 ? [view] : into(stack, view));
