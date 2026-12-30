// Expand/collapse lifecycle: the in-flow disclosure dialect of Togglable
// (overlays show/hide, disclosure expands/collapses). Drives the state classes
// and events; the mechanism (_mount/_unmount/_isMounted) is supplied by the
// composed component.
//
// Classes .expanding (entering) -> .expanded (settled) -> .collapsing (leaving).
// Animation lives on the transient classes, so authoring .expanded skips the
// enter animation. Events per phase: beforeexpand -> expand -> expanded /
// beforecollapse -> collapse -> collapsed.

import type { Mixin, OpenOptions, SpInstance } from "../define";
import type { ClassWrite } from "../utils";
import { rememberState, returnFocus, setClasses, wantedState } from "../utils";
import { Togglable } from "./togglable";

const STATE = ["expanded", "expanding"];

export const Expandable: Mixin = {
  // Markup shipped with .expanded: settle the lifecycle without the enter animation.
  ready(this: SpInstance) {
    const authored = STATE.some((name) => this.el.classList.contains(name));
    rememberState(this.el, ...STATE);
    this._expanded = authored && this._isMounted();
    if (authored) this.expand({ animate: false });
    setClasses(this.el, { expanded: this._expanded });
  },

  methods: {
    // Expanded by the component itself, whatever a framework makes of the class.
    _isExpanded(this: SpInstance): boolean {
      return this._expanded && !this.el.classList.contains("expanding");
    },

    // Closes once all panels that the app closed along with this one have their
    // class back, as Safari scrolls when one is measured while another is flat.
    _classChanged(this: SpInstance, writes: ClassWrite[]): (() => void) | undefined {
      const wanted = wantedState(this.el, writes, ...STATE);
      if (wanted) this.expand({ animate: false }, true);
      this._keepClass();
      return wanted === false ? () => this._collapse(true) : undefined;
    },

    _keepClass(this: SpInstance): void {
      if (!this.el.classList.contains("expanding")) setClasses(this.el, { expanded: this._expanded });
    },

    // The app isn't told of a state that it set itself. One that asks a server
    // first would answer each event with the next change.
    expand(this: SpInstance, { animate = true, trigger = null }: OpenOptions = {}, byApp = false): void {
      if (this._expanded) return this._keepClass();
      if (!byApp && !this.emit("beforeexpand")) return;

      this._expanded = true;
      if (trigger) this.trigger = trigger;
      this._markExpanded?.();
      this._measure();
      this._mount();
      setClasses(this.el, { collapsing: false, expanding: animate, expanded: !animate });
      this._token = null;
      if (byApp) return;
      this.emit("expand", { trigger });

      if (!animate) {
        this.emit("expanded");
        return;
      }

      this._afterTransition(() => {
        setClasses(this.el, { expanding: false, expanded: true });
        this.emit("expanded");
      });
    },

    collapse(this: SpInstance): void {
      this._collapse();
    },

    _collapse(this: SpInstance, byApp = false): void {
      if (!this._expanded) return this._keepClass();
      if (!byApp && !this.emit("beforecollapse")) return;

      this._expanded = false;
      if (this.trigger && this.el.contains(document.activeElement)) returnFocus(this.trigger, { preventScroll: true });
      this._measure();
      setClasses(this.el, { expanded: false, expanding: false, collapsing: true });
      if (byApp) this._markExpanded?.(false);
      else this.emit("collapse");

      this._afterTransition(() => {
        setClasses(this.el, { collapsing: false });
        this._unmount();
        if (!byApp) this.emit("collapsed");
      });
    },

    toggle(this: SpInstance, opts?: OpenOptions): void {
      if (this._isExpanded()) this.collapse();
      else this.expand(opts);
    },

    _afterTransition: Togglable.methods!._afterTransition!,
  },
};
