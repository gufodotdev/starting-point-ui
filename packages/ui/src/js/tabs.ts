// Tab list switching content panels in place. Each tab points at its panel with
// data-sp-toggle, so the panels can live anywhere on the page; the tab-list is
// the component and drives selection, arrow-key nav, and the roving tabindex.

import { define } from "./define";
import type { SpInstance } from "./define";
import { classWrites, ensureId, findToggle, isDisabled, oldClasses, otherClasses, rememberState, setClasses, wantedState } from "./utils";
import { Navigable } from "./mixins/navigable";

const TAB = ".tab";
const CLASS = { attributeFilter: ["class"], attributeOldValue: true };

export const Tabs = define({
  name: "tabs",
  selector: ".tab-list",
  mixins: [Navigable],

  props: {
    item: { type: String, default: TAB },
    orientation: { type: String, default: "horizontal" },
  },

  init(this: SpInstance) {
    // WAI-ARIA tabs semantics on the list itself, applied unless authored.
    if (!this.el.hasAttribute("role")) this.el.setAttribute("role", "tablist");
    if (this.config.orientation === "vertical") {
      this.el.setAttribute("aria-orientation", "vertical");
    }

    this._observer = new MutationObserver((records) => {
      // A panel is only put right when its class was rewritten, as another list
      // can show the same panels.
      const matters = ({ type, target, oldValue }: MutationRecord) =>
        this.el.contains(target) ||
        (type === "attributes" && otherClasses(oldValue ?? "", "active") !== otherClasses((target as Element).className, "active"));
      const own = records.some(matters);
      if (own || this._panelsChanged()) this._wire(records, own);
    });
    this._observer.observe(document.documentElement, { childList: true, subtree: true });
    this._observer.observe(this.el, { childList: true, subtree: true, ...CLASS });
    this._wire([], true);

    this.on(this.el, "click", (e) => {
      const tab = (e.target as HTMLElement).closest<HTMLElement>(TAB);
      if (tab) this.select(tab);
    });
  },

  destroy(this: SpInstance) {
    (this._observer as MutationObserver | undefined)?.disconnect();
  },

  methods: {
    _wire(this: SpInstance, records: MutationRecord[], own: boolean): void {
      const tabs: HTMLElement[] = this._tabs();
      const values = oldClasses(records);
      this._panels = tabs.map((tab) => this._panel(tab));
      let picked: HTMLElement | undefined;
      tabs.forEach((tab, i) => {
        rememberState(tab, "active");
        if (wantedState(tab, classWrites(tab, values.get(tab) ?? []), "active") && tab !== this._selected) picked ??= tab;
        if (!tab.hasAttribute("role")) tab.setAttribute("role", "tab");
        const panel: HTMLElement | null = this._panels[i];
        if (!panel) return;
        if (!panel.hasAttribute("role")) panel.setAttribute("role", "tabpanel");
        this._observer.observe(panel, CLASS);
        tab.setAttribute("aria-controls", ensureId(panel));
        panel.setAttribute("aria-labelledby", ensureId(tab));
        // Tab from the tablist lands on the panel even when its content
        // holds nothing focusable.
        if (!panel.hasAttribute("tabindex")) panel.tabIndex = 0;
      });

      const selected =
        picked ??
        tabs.find((tab) => tab === this._selected) ??
        tabs.find((tab) => tab.classList.contains("active")) ??
        tabs.find((tab) => !isDisabled(tab));
      // With shared panels, new ones are left to the list that showed the last one.
      if (selected && (own || !this._shown || this._shown.classList.contains("active"))) this._sync(selected);
    },

    // A panel can load after its tab, or be rendered again.
    _panelsChanged(this: SpInstance): boolean {
      return this._tabs().some((tab: HTMLElement, i: number) => this._panel(tab) !== this._panels[i]);
    },

    // Nested tab-lists own their own tabs.
    _tabs(this: SpInstance): HTMLElement[] {
      return [...this.el.querySelectorAll<HTMLElement>(TAB)].filter(
        (tab) => tab.closest(".tab-list") === this.el,
      );
    },

    // The panel a tab controls, resolved from its data-sp-toggle selector.
    _panel(this: SpInstance, tab: HTMLElement): HTMLElement | null {
      const sel = tab.getAttribute("data-sp-toggle");
      return sel ? findToggle(sel) : null;
    },

    select(this: SpInstance, tab: HTMLElement): void {
      if (!this._tabs().includes(tab)) return;
      if (isDisabled(tab) || tab === this._selected) return;
      if (!this.emit("beforechange", { tab })) return;
      this._sync(tab);
      this.emit("change", { tab });
    },

    // Reflect the selection into classes, aria-selected, and the roving tabindex.
    _sync(this: SpInstance, selected: HTMLElement): void {
      this._selected = selected;
      const shown = this._panel(selected);
      this._shown = shown;
      const tabs: HTMLElement[] = this._tabs();
      tabs.forEach((tab) => {
        const active = tab === selected;
        setClasses(tab, { active });
        tab.setAttribute("aria-selected", String(active));
        tab.tabIndex = active ? 0 : -1;
        const panel = this._panel(tab);
        panel?.classList.toggle("active", panel === shown);
      });
    },

    // Navigable: there is no overlay, the tablist is always interactive.
    _isMounted(): boolean {
      return true;
    },

    // Automatic activation: moving focus selects.
    _setActive(this: SpInstance, tab: HTMLElement): void {
      tab.focus();
      this.select(tab);
    },
  },
});
