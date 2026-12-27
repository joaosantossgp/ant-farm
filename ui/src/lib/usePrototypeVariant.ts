import { useState } from "react";

import type { Prototype } from "./prototypes";

const STORAGE_PREFIX = "ant_farm_prototype_variant.";

/** The variant of `prototype` on screen, and how to pick another. The choice lasts while the window is open. */
export function usePrototypeVariant({ id, variants }: Prototype): [string, (variant: string) => void] {
  const [variant, setVariant] = useState(() => {
    const stored = window.sessionStorage.getItem(STORAGE_PREFIX + id);
    return stored !== null && variants.includes(stored) ? stored : variants[0];
  });
  return [variant, (key) => {
    window.sessionStorage.setItem(STORAGE_PREFIX + id, key);
    setVariant(key);
  }];
}
