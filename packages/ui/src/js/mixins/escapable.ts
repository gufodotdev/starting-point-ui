// Escape hides the component when it is the last opened overlay. Preventing the
// default keeps the key from the ones below it and from a native dialog.

import type { Mixin, SpInstance } from "../define";
import { topLayer } from "./togglable";

export const Escapable: Mixin = {
  init(this: SpInstance) {
    this.on(document, "keydown", (e) => {
      if ((e as KeyboardEvent).key !== "Escape" || e.defaultPrevented || topLayer() !== this) return;
      e.preventDefault();
      this.hide();
    });
  },
};
