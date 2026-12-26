// Modal mechanism via a native <dialog> (showModal). Also owns the modal's
// native dismissal: Escape and backdrop click. With `static`, a backdrop click
// is refused (sp-hideprevented) but Escape still closes.

import type { Mixin, SpInstance } from "../define";
import { hostToasts } from "../toast";
import { linkAria, returnFocus } from "../utils";

// Open modals, last opened last.
const modals = new Set<HTMLElement>();

function track(el: HTMLElement, open: boolean): void {
  modals.delete(el);
  if (open) modals.add(el);
  hostToasts([...modals].pop() ?? null);
}

export const Modalable: Mixin = {
  props: { static: Boolean },

  init(this: SpInstance) {
    this._contentChanged();

    // Route the native cancel (Escape) through hide() so the exit animates. A
    // file input inside fires one too when its picker is dismissed.
    this.on(this.el, "cancel", (e) => {
      if (e.target !== this.el) return;
      e.preventDefault();
      this.hide();
    });

    // method="dialog", el.close(), or a browser that no longer lets the page
    // refuse Escape.
    this.on(this.el, "close", () => {
      if (this._isMounted()) return;
      this._settleHidden();
      this._restoreFocus();
    });

    this.on(this.el, "sp-hide", (e) => {
      if (e.target === this.el) track(this.el, false);
    });

    // target === el means the backdrop, not the content. The press is tracked
    // too, as selecting text and releasing over the backdrop also clicks it.
    let pressedInside = false;
    this.on(this.el, "pointerdown", (e) => {
      pressedInside = e.target !== this.el;
    });
    this.on(this.el, "click", (e) => {
      if (e.target !== this.el || pressedInside) return;
      if (this.config.static) this.emit("hideprevented");
      else this.hide();
    });
  },

  destroy(this: SpInstance) {
    track(this.el, false);
  },

  methods: {
    // Also for a title that loads later or is rendered again.
    _contentChanged(this: SpInstance): void {
      linkAria(this.el, `.${this.name}-title`, "aria-labelledby");
      linkAria(this.el, `.${this.name}-description`, "aria-describedby");
    },

    _isModal(): boolean {
      return true;
    },
    _isMounted(this: SpInstance): boolean {
      return this.el.matches("[open]:modal");
    },
    _mount(this: SpInstance): void {
      const focused = document.activeElement;
      this._opener ??= focused === document.body ? this.trigger : focused;
      const dialog = this.el as HTMLDialogElement;
      // Still set on one that was moved or restored, which showModal refuses.
      if (!this._isMounted()) dialog.open = false;
      dialog.showModal();
      track(dialog, true);
    },
    // Still open, but the browser took it off the top layer.
    _leaveTop(this: SpInstance): void {
      track(this.el, false);
    },
    _unmount(this: SpInstance): void {
      const dialog = this.el as HTMLDialogElement;
      if (dialog.open) dialog.close();
      this._restoreFocus();
    },

    // The browser returns focus to the opener, but a menu item is gone by now.
    // The menu's own trigger takes it then, through any parent menus.
    _restoreFocus(this: SpInstance): void {
      // Chrome keeps the closed dialog's focus until the next frame.
      const lost = () => document.activeElement === document.body || this.el.contains(document.activeElement);
      let opener = this._opener as HTMLElement | null | undefined;
      while (opener && lost()) {
        returnFocus(opener, { preventScroll: true });
        const id = opener.closest("[popover]")?.id;
        opener = id ? document.querySelector<HTMLElement>(`[aria-controls="${CSS.escape(id)}"]`) : null;
      }
      this._opener = null;
    },
  },
};
