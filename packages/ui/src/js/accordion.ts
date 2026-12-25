// Coordinates a group of plain collapsibles: wrap any collapsibles in .accordion
// and opening one closes the others, unless multiple is set. The collapsibles
// keep their own toggle and lifecycle; the accordion adds the single-open rule
// and the accordion ARIA roles (the triggers' aria-expanded/controls already
// come from the collapsible).

import { define } from "./define";
import type { SpInstance } from "./define";
import { getInstance } from "./observer";
import { Collapsible } from "./collapsible";
import { ensureId, findToggle } from "./utils";

const PANEL = ".accordion-panel";

export const Accordion = define({
  name: "accordion",
  selector: ".accordion",

  props: {
    multiple: Boolean,
  },

  init(this: SpInstance) {
    this._labelPanels();
    this._observer = new MutationObserver(() => this._labelPanels());
    this._observer.observe(this.el, { childList: true, subtree: true });

    // On the way down, so that the app hears of the closing before the opening.
    this.on(
      this.el,
      "sp-expand",
      (e) => {
        if (this.config.multiple) return;
        const target = e.target as HTMLElement;
        const panels = this._panels() as HTMLElement[];
        if (!panels.includes(target)) return;
        for (const panel of panels) {
          if (panel !== target) getInstance(panel, Collapsible)?.collapse();
        }
      },
      { capture: true },
    );
  },

  destroy(this: SpInstance) {
    (this._observer as MutationObserver).disconnect();
  },

  methods: {
    // Nested accordions own their own panels.
    _panels(this: SpInstance): HTMLElement[] {
      return [...this.el.querySelectorAll<HTMLElement>(PANEL)].filter(
        (el) => el.closest(".accordion") === this.el,
      );
    },

    _labelPanels(this: SpInstance): void {
      for (const panel of this._panels() as HTMLElement[]) {
        // Ensure the panel's collapsible is live so the trigger gets its
        // aria-expanded / aria-controls before we add the region semantics.
        getInstance(panel, Collapsible);
        // The trigger is the one the collapsible points at (data-sp-toggle); label
        // the panel as a region named by it, per the APG accordion pattern.
        const toggle = panel.getAttribute("data-sp-toggle");
        const trigger = toggle && findToggle(toggle);
        if (!trigger) continue;
        if (!panel.hasAttribute("role")) panel.setAttribute("role", "region");
        if (!panel.hasAttribute("aria-labelledby")) {
          panel.setAttribute("aria-labelledby", ensureId(trigger));
        }
      }
    },
  },
});
