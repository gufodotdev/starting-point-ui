// Show/hide lifecycle: drives the state classes and events; the mechanism
// (_mount/_unmount/_isMounted) is supplied by the composed component.
//
// Classes .show (entering) -> .shown (settled) -> .hide (leaving). Animation
// lives on the transient classes, so authoring .shown skips the enter animation.
// Events per phase: beforeshow -> show -> shown / beforehide -> hide -> hidden.

import type { Mixin, OpenOptions, SpInstance } from "../define";
import { returnFocus, setClasses, waitForAnimations } from "../utils";

// Open overlays, last opened last. The state lives here because frameworks
// rewrite the class attribute when they render, dropping the classes below.
const layers = new Set<SpInstance>();

// The overlay Escape should close. A native close leaves an entry behind until
// its event fires, hence the mounted check.
export function topLayer(): SpInstance | undefined {
  return [...layers].reverse().find((layer) => layer._isMounted() && !layer._defersEscape?.());
}

// The browser closes a panel that is taken off the page and put back, as when
// its row moves, without telling anyone. That one is opened again, and so are
// the layers above it, as each goes on top. A dialog closed as well stays closed.
export function remount(moved: Set<HTMLElement>, focused: HTMLElement | null): void {
  let reopened = false;
  let refocus = false;
  for (const layer of layers) {
    const { el } = layer;
    if (!layer._isMounted()) {
      if (!moved.has(el) || !el.matches("[open], [popover]")) continue;
      // A modal that nobody can see would block the page. What is above it is
      // opened again all the same, as Chrome ignores Escape there otherwise.
      if (el.matches("[open]") && el.checkVisibility?.() === false) {
        reopened = true;
        layer._leaveTop?.();
        remountOnceSeen(el);
        continue;
      }
    } else if (!reopened) continue;
    else if (el.matches(":popover-open")) el.hidePopover();
    else if (el.matches(":modal")) (el as HTMLDialogElement).close();
    else continue;
    reopened = true;
    layer._mount();
    layer._remounted?.();
    refocus ||= el.contains(focused);
  }
  if (refocus) returnFocus(focused!, { preventScroll: true });
}

function remountOnceSeen(el: HTMLElement): void {
  const observer = new ResizeObserver(() => {
    if (!el.checkVisibility()) return;
    observer.disconnect();
    remount(new Set([el]), null);
  });
  observer.observe(el);
}

export const Togglable: Mixin = {
  // Markup shipped with .shown: settle the lifecycle without the enter animation.
  // A page restored from its HTML can also have been saved while a panel closed.
  ready(this: SpInstance) {
    const { classList } = this.el;
    if (classList.contains("shown")) {
      if (this._isMounted()) layers.add(this);
      else if (!layers.has(this)) this.show({ animate: false });
    } else if (!classList.contains("hide")) return;
    if (layers.has(this) || !this.el.isConnected) return;
    setClasses(this.el, { shown: false, hide: false });
    this._unmount();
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
    _classChanged(this: SpInstance): void {
      if (!this.el.classList.contains("shown") || this._isMounted()) return;
      if (this._opened) setClasses(this.el, { shown: false });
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
      setClasses(this.el, { hide: false, show: animate, shown: !animate });
      this._token = null;
      this.emit("show");

      if (!animate) {
        this.emit("shown");
        return;
      }

      this._afterTransition(() => {
        setClasses(this.el, { show: false, shown: true });
        this.emit("shown");
      });
    },

    hide(this: SpInstance): void {
      if (!layers.has(this)) return;
      if (!this.emit("beforehide")) return;

      layers.delete(this);
      setClasses(this.el, { show: false, shown: false, hide: true });
      this.emit("hide");

      this._afterTransition(() => {
        setClasses(this.el, { hide: false });
        this._unmount();
        this.emit("hidden");
      });
    },

    // For an overlay closed without hide(): there is no exit left to animate.
    _settleHidden(this: SpInstance): void {
      const wasOpen = layers.delete(this);
      if (!wasOpen && !this.el.classList.contains("hide")) return;
      this._token = null;
      setClasses(this.el, { show: false, shown: false, hide: false });
      if (wasOpen) this.emit("hide");
      this.emit("hidden");
    },

    toggle(this: SpInstance, opts?: OpenOptions): void {
      if (this._isShown()) this.hide();
      else this.show(opts);
    },

    // getAnimations covers transitions + keyframes and resolves immediately when
    // there's none. The token cancels the callback if an interrupting toggle wins,
    // so states that change independently each need a key of their own.
    _afterTransition(this: SpInstance, fn: () => void, key = "_token"): void {
      const token = {};
      this[key] = token;
      requestAnimationFrame(() => {
        if (this[key] !== token) return;
        waitForAnimations(this._panel ? [this.el, this._panel] : [this.el]).then(() => {
          if (this[key] === token) fn();
        });
      });
    },
  },
};
