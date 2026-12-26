// App-shell panel: a backdrop drawer below the sidebar breakpoint, a
// collapsible in-flow column above it.

import { define } from "./define";
import type { OpenOptions, SpInstance } from "./define";
import { getInstance } from "./observer";
import type { ClassWrite } from "./utils";
import { announceCurrent, belowBreakpoint, ensureId, rememberState, returnFocus, setClasses, wantedState } from "./utils";
import { Tooltip } from "./tooltip";
import { Togglable } from "./mixins/togglable";
import { ClickToShow } from "./mixins/click-to-show";
import { ClickOutsideHide } from "./mixins/click-outside-hide";
import { Escapable } from "./mixins/escapable";
import { InertOutside } from "./mixins/inert-outside";

// Links that leave the reader where they are.
const STAYS = '[aria-expanded], [role="button"], [role="tab"], [target="_blank"], [download], [href="#"], [href^="javascript:"]';

export const Sidebar = define({
  name: "sidebar",
  selector: ".sidebar",
  mixins: [Togglable, ClickToShow, ClickOutsideHide, Escapable, InertOutside],

  init(this: SpInstance) {
    // Authored on the panel so the collapse mode's first paint is correct
    // pre-JS; default here only fills it in for CSS that reads the attribute.
    if (!this.el.hasAttribute("data-sp-collapse")) {
      this.el.setAttribute("data-sp-collapse", "offcanvas");
    }

    // The open drawer is a modal dialog: announce it as one and manage focus,
    // mirroring the dialog/sheet. These apply only on mobile (the desktop column
    // never fires the show/hide lifecycle).
    this.on(this.el, "sp-shown", (e) => {
      if (e.target !== this.el) return;
      (this.el.querySelector<HTMLElement>("a, button, [tabindex]") ?? this.el).focus();
    });
    this.on(this.el, "sp-hidden", (e) => {
      if (e.target !== this.el) return;
      // The page may have gone to where a followed link points.
      if (this.trigger) returnFocus(this.trigger, { preventScroll: true });
    });

    // Resizing up to desktop discards an open drawer.
    this.on(window, "resize", () => {
      if (!this._isMobile() && this._isMounted()) this._hideDrawer();
      this._syncAria();
    });

    this.on(this.el, "click", (e) => {
      const link = (e.target as Element).closest(`a[href]:not(${STAYS})`);
      // An open dialog in here would lose its place on the page.
      if (link && !this.el.querySelector("dialog[open]")) this.hide();
    });

    for (const tip of this.el.querySelectorAll(":scope > .tooltip[data-sp-clone]")) tip.remove();
    this._tooltips = new Map<HTMLElement, HTMLElement>();
    this._contentChanged();

    if (this.el.contains(this.trigger ?? null)) this.trigger?.setAttribute("data-sp-sidebar-trigger", "");

    this._collapsed = this.el.classList.contains("collapsed");
    rememberState(this.el, "collapsed");
    this._current = announceCurrent(
      this.el,
      ".sidebar-menu-button, .sidebar-menu-sub-button",
    );
    this._syncAria();
  },

  destroy(this: SpInstance) {
    this._current?.disconnect();
  },

  methods: {
    _isMobile(this: SpInstance): boolean {
      return belowBreakpoint("--breakpoint-sidebar");
    },

    // "Expanded" is the drawer on mobile, the un-collapsed column on desktop.
    _syncAria(this: SpInstance): void {
      const expanded = this._isMobile()
        ? this._isShown()
        : !this._collapsed;
      this.trigger?.setAttribute("aria-expanded", String(expanded));
    },

    // Each axis speaks its own dialect: show/hide drive the mobile drawer
    // (an overlay), expand/collapse drive the desktop column (disclosure).
    // toggle follows the viewport, like the trigger does.
    show(this: SpInstance, opts?: OpenOptions): void {
      if (!this._isMobile()) return;
      (Togglable.methods!.show as (this: SpInstance, opts?: OpenOptions) => void).call(this, opts);
    },

    hide(this: SpInstance): void {
      if (this._isMounted()) this._hideDrawer();
    },

    expand(this: SpInstance): void {
      this._setCollapsed(false);
    },

    collapse(this: SpInstance): void {
      this._setCollapsed(true);
    },

    toggle(this: SpInstance, opts?: OpenOptions): void {
      if (this._isMobile()) {
        if (this._isShown()) this.hide();
        else this.show(opts);
      }
      else if (this._collapsed) this.expand();
      else this.collapse();
    },

    _hideDrawer(this: SpInstance): void {
      Togglable.methods!.hide!.call(this);
    },

    _classChanged(this: SpInstance, writes: ClassWrite[]): void {
      Togglable.methods!._classChanged!.call(this);
      this._setCollapsed(wantedState(this.el, writes, "collapsed") ?? this._collapsed, true);
    },

    _setCollapsed(this: SpInstance, collapsed: boolean, byApp = false): void {
      if (this._collapsed === collapsed) return setClasses(this.el, { collapsed });
      if (!byApp && !this.emit(collapsed ? "beforecollapse" : "beforeexpand")) return;
      this._collapsed = collapsed;

      // Transition is armed only on the transient class, so a user toggle
      // animates but an authored .collapsed settles instantly (dialog model).
      const transient = collapsed ? "collapsing" : "expanding";
      setClasses(this.el, { collapsing: false, expanding: false, [transient]: true, collapsed });
      this._syncAria();
      if (!byApp) this.emit(collapsed ? "collapse" : "expand");
      this._afterTransition(() => {
        setClasses(this.el, { [transient]: false });
        if (!byApp) this.emit(collapsed ? "collapsed" : "expanded");
      }, "_collapseToken");
    },

    // A tooltip per nav button (header/footer brand rows excluded), also for
    // buttons that arrive later. It shows the button's label only while that
    // label is hidden: while the rail is collapsed, or always for icon-only
    // buttons with an sr-only label.
    _contentChanged(this: SpInstance): void {
      if (this.el.getAttribute("data-sp-collapse") !== "icon") return;
      const tooltips: Map<HTMLElement, HTMLElement> = this._tooltips;
      tooltips.forEach((tip, button) => {
        if (this.el.contains(button)) return;
        tip.remove();
        tooltips.delete(button);
      });
      for (const button of this.el.querySelectorAll<HTMLElement>(".sidebar-menu .sidebar-menu-button")) {
        if (tooltips.get(button)?.isConnected) continue;
        const span = () => button.querySelector<HTMLElement>(":scope > span");
        const label = span()?.textContent?.trim();
        if (!label) continue;

        const tip = document.createElement("div");
        tip.className = "tooltip";
        tip.setAttribute("data-sp-clone", "");
        tip.textContent = label;
        // Decorative: the button is already its own accessible name.
        tip.setAttribute("aria-hidden", "true");
        tip.setAttribute("data-sp-toggle", `#${ensureId(button)}`);
        tip.setAttribute("data-sp-placement", "inline-end");
        this.el.appendChild(tip);
        tooltips.set(button, tip);

        getInstance(tip, Tooltip);
        tip.addEventListener("sp-beforeshow", (e) => {
          const now = span();
          const labelHidden = this.el.classList.contains("collapsed") || !now || now.offsetWidth <= 1;
          if (this._isMobile() || !labelHidden) e.preventDefault();
          else if (now) tip.firstChild!.textContent = now.textContent!.trim();
        });
      }
    },

    _isMounted(this: SpInstance): boolean {
      return this.el.matches(":popover-open");
    },
    _mount(this: SpInstance): void {
      const el = this.el as HTMLElement & {
        showPopover(): void;
      };
      el.setAttribute("popover", "manual");
      if (!el.matches(":popover-open")) el.showPopover();
      el.setAttribute("data-sp-open", "");
      el.setAttribute("role", "dialog");
      el.setAttribute("aria-modal", "true");
    },
    _unmount(this: SpInstance): void {
      const el = this.el as HTMLElement & {
        hidePopover(): void;
      };
      el.removeAttribute("data-sp-open");
      if (el.matches(":popover-open")) el.hidePopover();
      el.removeAttribute("popover");
      el.removeAttribute("role");
      el.removeAttribute("aria-modal");
    },
  },
});
