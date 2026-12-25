// Makes the page behind an open drawer inert, like showModal() does for a
// dialog. Popovers and dialogs stay usable, as the drawer can open them from
// anywhere on the page.

import type { Mixin, SpInstance } from "../define";

const OVERLAYS = "[popover], dialog";
const GUARDED = ["pointerdown", "click"];

// Open drawers, last opened last.
const drawers = new Set<HTMLElement>();

function outside(root: Element): Element[] {
  return [...root.children].flatMap((child) => {
    if (child.matches(`[inert], ${OVERLAYS}`)) return [];
    return child.querySelector(OVERLAYS) ? outside(child) : [child];
  });
}

function update(): void {
  for (const el of document.querySelectorAll("[data-sp-inert]")) {
    el.removeAttribute("inert");
    el.removeAttribute("data-sp-inert");
  }
  if (!drawers.size) return;
  for (const el of outside(document.body)) {
    el.setAttribute("inert", "");
    el.setAttribute("data-sp-inert", "");
  }
}

export const InertOutside: Mixin = {
  init(this: SpInstance) {
    // A page cache snapshot taken with a drawer open is still inert.
    update();
    this._remounted = update;

    this.on(this.el, "sp-show", (e) => {
      if (e.target !== this.el) return;
      drawers.add(this.el);
      update();
    });
    this.on(this.el, "sp-hidden", (e) => {
      if (e.target !== this.el) return;
      drawers.delete(this.el);
      update();
    });
    // A morph back to the server's markup closes the drawer without hide().
    this.on(this.el, "toggle", () => {
      if (this._isMounted()) return;
      this._unmount();
      this._settleHidden();
    });

    // Containers of a popover can't be inert, and a slow tap ends after the
    // drawer has closed, so the click of a press beside it is dropped as well.
    // Clicks from the keyboard or a script have no detail.
    let beside = false;
    this._guard = (e: MouseEvent) => {
      const target = e.target as Element;
      if (e.type === "pointerdown") {
        beside = drawers.has(this.el) && !target.closest(OVERLAYS) && !this.trigger?.contains(target);
      } else if (beside && e.detail) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    for (const type of GUARDED) document.addEventListener(type, this._guard, { capture: true });
  },

  destroy(this: SpInstance) {
    for (const type of GUARDED) document.removeEventListener(type, this._guard, { capture: true });
    drawers.delete(this.el);
    update();
  },

  methods: {
    _isModal(): boolean {
      return true;
    },
  },
};
