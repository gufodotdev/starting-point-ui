// Hides when the pointer leaves both the trigger and panel, with a bridge so
// crossing the gap between them doesn't hide it. Wired only when mode:hover.

import type { Mixin, SpInstance } from "../define";
import { anchoredPanels, isHoverFocus, resolveTrigger } from "../utils";

export const HoverOutHide: Mixin = {
  props: {
    toggle: String,
    mode: { type: String, default: "click" },
  },

  init(this: SpInstance) {
    this._pointerLeft = null;
    this._remounted = null;
    if (this.config.mode !== "hover") return;
    const trigger = resolveTrigger(this);
    if (!trigger) return;

    // Hover or keyboard focus on the trigger, or any focus in the panel chain,
    // keeps it open; a keyboard-opened panel has the pointer elsewhere.
    const stillActive = () =>
      trigger.matches(":hover") ||
      trigger.matches(":focus-visible") ||
      !!trigger.querySelector(":focus-visible") ||
      anchoredPanels(this.el).some(
        (panel) => panel.matches(":hover") || panel.contains(document.activeElement),
      );
    const scheduleHide = () => {
      clearTimeout(this._hoverT as ReturnType<typeof setTimeout>);
      this._hoverT = setTimeout(() => {
        if (!stillActive()) this.hide();
      }, 120);
    };

    const leave = (e: Event) => {
      if ((e as PointerEvent).pointerType !== "touch") scheduleHide();
    };
    this._pointerLeft = leave;

    this.on(trigger, "pointerleave", leave);
    this.on(trigger, "focusout", scheduleHide);
    // the bridge: entering the panel cancels a pending hide; leaving schedules it
    this.on(this.el, "pointerenter", () => clearTimeout(this._hoverT as ReturnType<typeof setTimeout>));
    this.on(this.el, "pointerleave", leave);
    // A panel opened with the keyboard never had the pointer in it.
    this.on(this.el, "focusout", () => {
      if (isHoverFocus()) scheduleHide();
    });
    // Restarted or moved while open: the trigger may no longer be under the pointer.
    this._remounted = scheduleHide;
    if (this._restarting && this._isMounted()) scheduleHide();
  },
};
