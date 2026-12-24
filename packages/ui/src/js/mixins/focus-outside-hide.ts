// Focus landing outside the panel and trigger hides it (keyboard parity with
// ClickOutsideHide). Shift+Tab back onto the trigger keeps it open.

import type { Mixin, SpInstance } from "../define";
import { anchoredPanels, isHoverFocus } from "../utils";

export const FocusOutsideHide: Mixin = {
  init(this: SpInstance) {
    this.on(document, "focusin", (e) => {
      if (!this._isMounted() || isHoverFocus()) return;
      // A panel in the page flow, like one folded into a navbar drawer, is not
      // an overlay.
      if (this._isInFlow?.()) return;
      const target = e.target as HTMLElement;
      const panels = anchoredPanels(this.el);
      if (panels.some((panel) => panel.contains(target))) return;
      if (this.trigger?.contains(target)) return;
      // Pressing something that takes no focus, like a button in Safari, focuses
      // what is around the panel. The keyboard only gets there by leaving.
      if (!target.matches(":focus-visible") && panels.some((panel) => target.contains(panel))) return;
      this.hide();
    });
  },
};
