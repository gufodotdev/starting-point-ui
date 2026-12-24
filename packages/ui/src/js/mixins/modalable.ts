// Modal mechanism via a native <dialog> (showModal). Also owns the modal's
// native dismissal: Escape and backdrop click. With `static`, a backdrop click
// is refused (sp-hideprevented) but Escape still closes.

import type { Mixin, SpInstance } from "../define";

export const Modalable: Mixin = {
  props: { static: Boolean },

  init(this: SpInstance) {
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
      if (!this._isMounted()) this._settleHidden();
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

  methods: {
    _isMounted(this: SpInstance): boolean {
      return (this.el as HTMLDialogElement).open;
    },
    _mount(this: SpInstance): void {
      (this.el as HTMLDialogElement).showModal();
    },
    _unmount(this: SpInstance): void {
      const dialog = this.el as HTMLDialogElement;
      if (dialog.open) dialog.close();
    },
  },
};
