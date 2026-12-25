// Anchored label shown on hover and keyboard focus, until the trigger is used.

import { define } from "./define";
import type { SpInstance } from "./define";
import { ensureId, resolveTrigger } from "./utils";
import { Togglable } from "./mixins/togglable";
import { HoverToShow } from "./mixins/hover-to-show";
import { HoverOutHide } from "./mixins/hover-out-hide";
import { Escapable } from "./mixins/escapable";
import { Popoverable } from "./mixins/popoverable";
import { Anchorable } from "./mixins/anchorable";

export const Tooltip = define({
  name: "tooltip",
  selector: ".tooltip",
  mixins: [Togglable, HoverToShow, HoverOutHide, Escapable, Popoverable, Anchorable],

  props: {
    mode: { type: String, default: "hover" }, // override: activate the hover mixins
    placement: { type: String, default: "top" },
    // Panel-to-trigger distance lands at 10px with the arrow half included
    // (measured against the reference).
    offset: { type: Number, default: 5 },
  },

  init(this: SpInstance) {
    this.el.setAttribute("role", "tooltip");

    if (!this.el.querySelector("[data-sp-arrow]")) {
      const arrow = document.createElement("div");
      arrow.className = "tooltip-arrow";
      arrow.setAttribute("data-sp-arrow", "");
      this.el.appendChild(arrow);
    }

    const trigger = resolveTrigger(this);
    if (!trigger) return;
    this.on(trigger, "click", (e) => {
      // A click in a text field starts using it, and the hint stays for that.
      if (this.config.mode !== "hover" || (e.target as Element).closest("input, textarea, [contenteditable]")) return;
      clearTimeout(this._hoverT as ReturnType<typeof setTimeout>);
      this.hide();
    });
    if (this.el.getAttribute("aria-hidden") === "true") return;

    // Append to any existing aria-describedby rather than replacing it.
    const id = ensureId(this.el);
    const ids = (trigger.getAttribute("aria-describedby") ?? "").split(/\s+/).filter(Boolean);
    if (!ids.includes(id)) {
      trigger.setAttribute("aria-describedby", [...ids, id].join(" "));
    }
  },

  destroy(this: SpInstance) {
    if (!this.trigger || !this.el.id) return;
    // The tooltip that replaces this one can have started already.
    const tooltip = document.getElementById(this.el.id);
    if (tooltip && tooltip !== this.el) return;
    const ids = (this.trigger.getAttribute("aria-describedby") ?? "")
      .split(/\s+/)
      .filter((id: string) => id && id !== this.el.id);
    if (ids.length) this.trigger.setAttribute("aria-describedby", ids.join(" "));
    else this.trigger.removeAttribute("aria-describedby");
  },
});
