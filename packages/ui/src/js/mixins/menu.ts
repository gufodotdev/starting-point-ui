// Menu behavior shared by the dropdown and context menu: WAI-ARIA menu
// semantics, checkable items backed by hidden inputs, submenu keys, and
// closing on choice. `prefix` is the class family, `self` the component
// factory (looked up lazily because it is defined after its mixins).

import type { ComponentFactory, Mixin, SpInstance } from "../define";
import { getInstance } from "../observer";
import { anchoredPanels, ensureId, hoverFocus, isDisabled, resolveTrigger, returnFocus, watchInput } from "../utils";

// Where the pointer last was, on any part of the page. Content scrolling under a
// still pointer emits a pointermove as well, which must not move the highlight.
const pointer = { x: -1, y: -1 };
let tracking = false;

function trackPointer(): void {
  if (tracking) return;
  tracking = true;
  document.addEventListener("pointermove", (e) => {
    pointer.x = e.clientX;
    pointer.y = e.clientY;
  });
}

export function Menu(prefix: string, self: () => ComponentFactory): Mixin {
  return {
    init(this: SpInstance) {
      // WAI-ARIA menu button semantics, applied unless the author set their own.
      const trigger = resolveTrigger(this);
      trigger?.setAttribute("aria-haspopup", "menu");
      if (!this.el.hasAttribute("role")) this.el.setAttribute("role", "menu");
      if (trigger && !this.el.hasAttribute("aria-label") && !this.el.hasAttribute("aria-labelledby")) {
        this.el.setAttribute("aria-labelledby", ensureId(trigger));
      }
      this._wireItems();
      this._itemObserver = new MutationObserver(() => {
        this._wireItems();
        // The item under the pointer was replaced, taking the focus with it.
        if (this._hovered && this._hovered === this._focused?.item && !this._hovered.isConnected && document.activeElement === document.body) this._releaseHover();
        else this._keepFocus();
      });
      this.on(this.el, "focusin", (e) => {
        const items = this._ownItems();
        const index = items.indexOf(e.target as HTMLElement);
        this._focused = index < 0 ? null : { item: items[index], index };
      });
      this._itemObserver.observe(this.el, { childList: true, subtree: true });
      this.on(this.el, "change", () => this._syncChecked());
      this._assigned = () => this._syncChecked();
      // The Back button restores the inputs without an event.
      this.on(window, "pageshow", () => this._syncChecked());

      // Enter/Space activate the focused item; one synthesized click covers both
      // link items (no native Space activation) and button items (no doubling).
      // Submenu triggers open with Enter/Space/ArrowRight (focusing the first
      // sub item), and ArrowLeft in a submenu closes it back to its trigger.
      // In RTL the arrows invert: submenus open toward the reading direction.
      this.on(this.el, "keydown", (e) => {
        const key = (e as KeyboardEvent).key;
        const rtl = getComputedStyle(this.el).direction === "rtl";
        const openKey = rtl ? "ArrowLeft" : "ArrowRight";
        const closeKey = rtl ? "ArrowRight" : "ArrowLeft";
        if (key === closeKey && this.trigger?.matches('[role^="menuitem"]')) {
          e.preventDefault();
          this.hide();
          this.trigger.focus();
          return;
        }
        const item = (e.target as HTMLElement).closest<HTMLElement>(this.config.item as string);
        if (!item) return;
        if (key === openKey && item.hasAttribute("aria-haspopup")) {
          e.preventDefault();
          if (!isDisabled(item)) this._openSub(item);
          return;
        }
        if (key !== "Enter" && key !== " ") return;
        e.preventDefault();
        if (isDisabled(item)) return;
        if (item.hasAttribute("aria-haspopup")) {
          this._openSub(item);
          return;
        }
        item.click();
      });

      // The pointer moves the same highlight as the keyboard.
      trackPointer();
      this.on(this.el, "pointermove", (e) => {
        const { clientX, clientY, pointerType } = e as PointerEvent;
        if (pointerType === "touch") return;
        if (clientX === pointer.x && clientY === pointer.y) return;
        const item = (e.target as HTMLElement).closest<HTMLElement>(this.config.item as string);
        if (!item || isDisabled(item) || item === document.activeElement || !this._ownsFocus()) return;
        this._hovered = item;
        hoverFocus(item);
      });
      this.on(this.el, "pointerleave", (e) => {
        // The menus this one was opened from were left before, on the way in.
        for (let menu = this._parentMenu(); menu && !menu._inUse; menu = menu._parentMenu()) menu._pointerLeft?.(e);
        if (!this._inUse && this._hovered && this._hovered === document.activeElement) this._releaseHover();
      });

      // Closing this menu closes any submenus opened from it.
      this.on(this.el, "sp-hide", (e) => {
        if (e.target !== this.el) return;
        this._inUse = false;
        this._hovered = null;
        this._focused = null;
        this._hideSubs();
      });

      // Opening a submenu closes the one next to it, which stays open on its own
      // while it holds focus.
      this.on(this.el, "sp-show", (e) => {
        const parent = this.trigger?.closest(`.${prefix}`) as HTMLElement | null;
        if (e.target === this.el && parent) getInstance(parent, self())?._hideSubs(this);
      });

      // Choosing an item closes the menu; disabled items do nothing. A checkable
      // item forwards the click into its input (radios uncheck same-name peers
      // natively), and a nested menu's trigger is left to its own toggle so
      // opening a submenu doesn't close this menu.
      this.on(this.el, "click", (e) => {
        const item = (e.target as HTMLElement).closest<HTMLElement>(this.config.item as string);
        if (!item) return;
        if (isDisabled(item)) {
          e.preventDefault();
          return;
        }
        if (item.hasAttribute("aria-haspopup")) return;
        const input = item.querySelector<HTMLInputElement>(
          'input[type="checkbox"], input[type="radio"]',
        );
        if (input) {
          // Toggle through click() so the change event is native and reaches
          // every listener, including React's click-based onChange.
          if (e.target !== input) input.click();
          // Keeps a hover submenu open once the pointer leaves it.
          this._inUse = true;
          // Toggles are settings, not commands: the menu stays open so the
          // user can flip several or change their mind.
          return;
        }
        this.hide();
        this._hideParentMenus();
      });
    },

    destroy(this: SpInstance) {
      (this._itemObserver as MutationObserver | undefined)?.disconnect();
    },

    methods: {
      // A submenu opened by hover leaves Escape to the menu holding the focus.
      _defersEscape(this: SpInstance): boolean {
        const active = document.activeElement;
        return !!this.trigger?.closest(`.${prefix}`) && (!this.el.contains(active) || (active === this._hovered && !this._inUse));
      },

      // Checkable items hold their state in a hidden native input (combobox-
      // style), so change events, form data, and :checked queries all work; the
      // item carries the menu role and mirrors the input onto aria-checked.
      // Their roles resolve first so the generic menuitem fallback below leaves
      // them alone.
      _wireItems(this: SpInstance): void {
        this.el
          .querySelectorAll<HTMLElement>(`.${prefix}-item-checkbox, .${prefix}-item-radio`)
          .forEach((item) => {
            if (!item.hasAttribute("role")) {
              const radio = item.classList.contains(`${prefix}-item-radio`);
              item.setAttribute("role", radio ? "menuitemradio" : "menuitemcheckbox");
            }
            const input = item.querySelector<HTMLInputElement>("input");
            if (input) {
              input.tabIndex = -1;
              watchInput(this, input, "checked");
            }
            item.setAttribute("aria-checked", String(input?.checked ?? false));
          });
        this.el.querySelectorAll<HTMLElement>(this.config.item as string).forEach((item) => {
          if (!item.hasAttribute("role")) item.setAttribute("role", "menuitem");
          // Roving tabindex: arrows navigate the menu, Tab leaves and closes it.
          item.tabIndex = -1;
        });
        this.el.querySelectorAll<HTMLElement>(`.${prefix}-separator`).forEach((sep) => {
          if (!sep.hasAttribute("role")) sep.setAttribute("role", "separator");
        });
      },

      _parentMenu(this: SpInstance): SpInstance | null {
        const panel = (this.trigger?.closest(`.${prefix}`) ?? null) as HTMLElement | null;
        return panel ? getInstance(panel, self()) : null;
      },

      _rootMenu(this: SpInstance): SpInstance {
        return this._parentMenu()?._rootMenu() ?? this;
      },

      // Whether focus is on the trigger, a menu or an item. Hovering takes it from
      // nowhere else, so a form control in the menu or on the page keeps it.
      _ownsFocus(this: SpInstance): boolean {
        const active = document.activeElement as HTMLElement;
        if (active.matches("input, textarea")) return false;
        const root = this._rootMenu();
        if (active === root.trigger) return true;
        return anchoredPanels(root.el).some(
          (panel) => panel === active || (panel.contains(active) && active.matches(this.config.item as string)),
        );
      },

      _ownItems(this: SpInstance): HTMLElement[] {
        return [...this.el.querySelectorAll<HTMLElement>(this.config.item as string)].filter(
          (item) => item.closest(`.${prefix}`) === this.el && item.getClientRects().length,
        );
      },

      // An item that is replaced, removed or moved drops the focus, which leaves
      // the arrow keys with nothing to move from.
      _keepFocus(this: SpInstance): void {
        if (!this._focused || !this._isMounted()) return;
        const items: HTMLElement[] = this._ownItems();
        const at = items.indexOf(this._focused.item);
        if (at >= 0) this._focused.index = at;
        if (document.activeElement !== document.body) return;
        const { index } = this._focused;
        const next = [...items.slice(index), ...items.slice(0, index).reverse()].find((item) => !isDisabled(item));
        returnFocus(next ?? (this.config.mode === "context" ? this.el : (this.trigger ?? this.el)), { preventScroll: true });
      },

      _releaseHover(this: SpInstance): void {
        this._hovered = null;
        const root = this._rootMenu();
        hoverFocus(root.config.mode === "context" ? root.el : (root.trigger ?? root.el));
      },

      _hideSubs(this: SpInstance, except?: SpInstance): void {
        this.el
          .querySelectorAll<HTMLElement>('[aria-controls][aria-expanded="true"]')
          .forEach((trig) => {
            const panel = document.getElementById(trig.getAttribute("aria-controls") as string);
            if (!panel?.classList.contains(prefix) || panel === except?.el) return;
            // Its focus return would otherwise count as focus leaving `except`.
            if (anchoredPanels(panel).some((p) => p.contains(document.activeElement))) (except?.trigger ?? trig).focus();
            getInstance(panel, self())?.hide();
          });
      },

      // Opens the submenu anchored to `item` and moves focus into it. A no-op
      // show when it's already open still refocuses the first item.
      _openSub(this: SpInstance, item: HTMLElement): void {
        const panel = document.getElementById(item.getAttribute("aria-controls") ?? "");
        const sub = panel ? getInstance(panel, self()) : null;
        if (!sub) return;
        sub.show({ trigger: item });
        panel!
          .querySelector<HTMLElement>(`${this.config.item}:not([aria-disabled="true"])`)
          ?.focus();
      },

      // aria-checked mirrors the inputs; a radio pick unchecks its same-name
      // peers without firing events on them, so every mirror resyncs.
      _syncChecked(this: SpInstance): void {
        this.el
          .querySelectorAll<HTMLElement>(`.${prefix}-item-checkbox, .${prefix}-item-radio`)
          .forEach((item) => {
            const input = item.querySelector<HTMLInputElement>("input");
            if (input) item.setAttribute("aria-checked", String(input.checked));
          });
      },

      // Choosing an item dismisses the whole menu chain, not just this panel.
      _hideParentMenus(this: SpInstance): void {
        for (let menu = this._parentMenu(); menu; menu = menu._parentMenu()) menu.hide();
      },
    },
  };
}
