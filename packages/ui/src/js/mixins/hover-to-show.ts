// pointerenter / keyboard focus on the trigger shows the panel. Wired only when
// mode:hover; pair with HoverOutHide.

import type { Mixin, SpInstance } from "../define";
import { resolveTrigger } from "../utils";

export const HoverToShow: Mixin = {
  props: {
    toggle: String,
    mode: { type: String, default: "click" },
  },

  init(this: SpInstance) {
    if (this.config.mode !== "hover") return;
    const trigger = resolveTrigger(this);
    if (!trigger) return;
    this._opensOnHover = true;

    const show = () => {
      clearTimeout(this._hoverT as ReturnType<typeof setTimeout>);
      this._hoverT = setTimeout(() => this.show({ trigger }), 60);
    };
    // A tap clicks as well, which ClickToShow opens on.
    this.on(trigger, "pointerenter", (e) => {
      if ((e as PointerEvent).pointerType !== "touch") show();
    });
    this.on(trigger, "focusin", (e) => {
      // Not after a click, or when the closing panel returns focus.
      if (!(e.target as Element).matches(":focus-visible")) return;
      if (this.el.contains((e as FocusEvent).relatedTarget as Node | null)) return;
      // A menu-item trigger gets focus during plain arrow navigation; its
      // submenu opens with ArrowRight/Enter instead (APG menu pattern).
      if (trigger.matches('[role^="menuitem"]')) return;
      show();
    });
  },

  // Shared with HoverOutHide, so this clears a pending hide too.
  destroy(this: SpInstance) {
    clearTimeout(this._hoverT as ReturnType<typeof setTimeout>);
  },
};
