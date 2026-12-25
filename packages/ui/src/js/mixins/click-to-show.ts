// Click / Enter / Space on the trigger toggles the panel and syncs
// aria-expanded / aria-controls. Needs Togglable or Expandable.

import type { Mixin, SpInstance } from "../define";
import { ensureId, focusClicked, resolveTrigger } from "../utils";

export const ClickToShow: Mixin = {
  props: { toggle: String },

  init(this: SpInstance) {
    if (this.config.mode === "context") return;
    const trigger = resolveTrigger(this);
    if (!trigger) return;

    const open = this._isMounted();
    if (open || !trigger.hasAttribute("aria-expanded")) {
      trigger.setAttribute("aria-expanded", String(open));
    }
    trigger.setAttribute("aria-controls", ensureId(this.el));

    // A trigger that is (or wraps) a text control owns its open behavior:
    // clicking a combobox field must never toggle-close it, and its keys type.
    if (trigger.matches("input, textarea") || trigger.querySelector("input, textarea")) return;

    this.on(trigger, "click", (e) => {
      // The browser default is never wanted on a toggle trigger: an untyped
      // <button> in a form would submit it, a link would navigate.
      e.preventDefault();
      // Safari would draw a ring on the trigger when a modal gives focus back.
      if (!this._isModal?.()) focusClicked(trigger, e);
      // The pointer has already opened a hover panel, so toggling would close it.
      if (this._opensOnHover) this.show({ trigger });
      else this.toggle({ trigger });
    });
    this.on(trigger, "keydown", (e) => {
      // A menu-item trigger's keys are the parent menu's to handle; it opens
      // the submenu itself (and focuses the first item) on Enter/Space.
      if (trigger.matches('[role^="menuitem"]')) return;
      const key = (e as KeyboardEvent).key;
      if (key === "Enter" || key === " ") {
        e.preventDefault();
        this.toggle({ trigger });
      }
    });

    // Called once the opening can't be cancelled, but before focus moves: a
    // panel around the trigger closes unless this one is known to be open.
    this._markExpanded = () => trigger.setAttribute("aria-expanded", "true");

    // Guard against nested collapsibles: their lifecycle events bubble through
    // this panel, so only react to our own. Both lifecycle dialects are wired
    // (overlays show/hide, disclosure expands/collapses).
    for (const type of ["sp-hide", "sp-collapse"]) {
      this.on(this.el, type, (e) => {
        if (e.target === this.el) trigger.setAttribute("aria-expanded", "false");
      });
    }
  },

  destroy(this: SpInstance) {
    // The panel that replaces this one can have started already.
    const panel = document.getElementById(this.trigger?.getAttribute("aria-controls") ?? "");
    if (panel && panel !== this.el) return;
    this.trigger?.removeAttribute("aria-expanded");
    this.trigger?.removeAttribute("aria-controls");
  },
};
