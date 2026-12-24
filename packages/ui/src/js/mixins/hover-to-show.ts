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

    const show = () => {
      clearTimeout(this._hoverT as ReturnType<typeof setTimeout>);
      this._hoverT = setTimeout(() => this.show({ trigger }), 60);
    };
    this.on(trigger, "pointerenter", show);
    this.on(trigger, "focusin", (e) => {
      // Not after a click, or when the closing panel returns focus.
      if (!(e.target as Element).matches(":focus-visible")) return;
      if (this.el.contains((e as FocusEvent).relatedTarget as Node | null)) return;
      // A menu-item trigger gets focus during plain arrow navigation; its
      // submenu opens with ArrowRight/Enter instead (APG menu pattern).
      if (trigger.matches('[role^="menuitem"]')) return;
      show();
    });

    // On touch, a tap also fires a click that would toggle us shut; flag it so
    // ClickToShow swallows that click.
    this.on(trigger, "pointerdown", (e) => {
      this._preventClick = (e as PointerEvent).pointerType === "touch" ? true : null;
    });
  },

  // Shared with HoverOutHide, so this clears a pending hide too.
  destroy(this: SpInstance) {
    clearTimeout(this._hoverT as ReturnType<typeof setTimeout>);
  },
};
