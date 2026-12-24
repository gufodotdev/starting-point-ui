// Show/hide lifecycle: drives the state classes and events; the mechanism
// (_mount/_unmount/_isMounted) is supplied by the composed component.
//
// Classes .show (entering) -> .shown (settled) -> .hide (leaving). Animation
// lives on the transient classes, so authoring .shown skips the enter animation.
// Events per phase: beforeshow -> show -> shown / beforehide -> hide -> hidden.

import type { Mixin, OpenOptions, SpInstance } from "../define";
import { waitForAnimations } from "../utils";

// Open overlays, last opened last. The state lives here because frameworks
// rewrite the class attribute when they render, dropping the classes below.
const layers = new Set<SpInstance>();

// The overlay Escape should close. A native close leaves an entry behind until
// its event fires, hence the mounted check.
export function topLayer(): SpInstance | undefined {
  return [...layers].reverse().find((layer) => layer._isMounted() && !layer._defersEscape?.());
}

export const Togglable: Mixin = {
  // Markup shipped with .shown: settle the lifecycle without the enter animation.
  ready(this: SpInstance) {
    if (!this.el.classList.contains("shown")) return;
    if (this._isMounted()) layers.add(this);
    else this.show({ animate: false });
  },

  destroy(this: SpInstance) {
    if (!this._restarting) layers.delete(this);
  },

  methods: {
    _isShown(this: SpInstance): boolean {
      return layers.has(this) && this._isMounted() && !this.el.classList.contains("show");
    },

    // htmx gives an element its own classes only after inserting it. One that
    // has been open stays closed, as frameworks rewrite the authored class.
    _shownLater(this: SpInstance): void {
      if (this._isMounted()) return;
      if (this._opened) this.el.classList.remove("shown");
      else this.show({ animate: false });
    },

    show(this: SpInstance, { animate = true, trigger = null }: OpenOptions = {}): void {
      // showPopover and showModal throw on an element that left the page.
      if (!this.el.isConnected) return;
      if (layers.has(this) && this._isMounted()) return;
      if (!this.emit("beforeshow")) return;

      this._opened = true;
      if (trigger) this.trigger = trigger;
      this._markExpanded?.();
      this._mount();
      layers.delete(this);
      layers.add(this);
      this.el.classList.remove("hide");

      if (!animate) {
        this.el.classList.add("shown");
        this.emit("show");
        this.emit("shown");
        return;
      }

      this.el.classList.add("show");
      this.emit("show");
      this._afterTransition(() => {
        this.el.classList.replace("show", "shown");
        this.emit("shown");
      });
    },

    hide(this: SpInstance): void {
      if (!layers.has(this)) return;
      if (!this.emit("beforehide")) return;

      layers.delete(this);
      this.el.classList.remove("shown", "show");
      this.el.classList.add("hide");
      this.emit("hide");

      this._afterTransition(() => {
        this.el.classList.remove("hide");
        this._unmount();
        this.emit("hidden");
      });
    },

    // For an overlay closed without hide(): there is no exit left to animate.
    _settleHidden(this: SpInstance): void {
      const wasOpen = layers.delete(this);
      if (!wasOpen && !this.el.classList.contains("hide")) return;
      this._token = null;
      this.el.classList.remove("show", "shown", "hide");
      if (wasOpen) this.emit("hide");
      this.emit("hidden");
    },

    toggle(this: SpInstance, opts?: OpenOptions): void {
      if (this._isShown()) this.hide();
      else this.show(opts);
    },

    // getAnimations covers transitions + keyframes and resolves immediately when
    // there's none. The token cancels the callback if an interrupting toggle wins.
    _afterTransition(this: SpInstance, fn: () => void): void {
      const token = {};
      this._token = token;
      requestAnimationFrame(() => {
        if (this._token !== token) return;
        waitForAnimations(this._panel ? [this.el, this._panel] : [this.el]).then(() => {
          if (this._token === token) fn();
        });
      });
    },
  },
};
