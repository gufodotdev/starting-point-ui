// Anchored, filterable option list; selection state lives in each item's
// hidden radio (single select) or checkbox (multi select) input.
//
// The data-sp-toggle target is the field the user types in: an .input-group
// (or bare <input>) for single-select autocomplete, or a .combobox-chips
// container for multi select, which renders one chip per checked option.

import { define } from "./define";
import type { SpInstance } from "./define";
import { announceEmpty, ensureId, findNextEnabled, findToggle, isComposing, isDisabled, resolveTrigger, watchInput } from "./utils";
import { Togglable } from "./mixins/togglable";
import { ClickOutsideHide } from "./mixins/click-outside-hide";
import { FocusOutsideHide } from "./mixins/focus-outside-hide";
import { Escapable } from "./mixins/escapable";
import { Popoverable } from "./mixins/popoverable";
import { Anchorable } from "./mixins/anchorable";

const ITEM = ".combobox-item";
const LISTED = `${ITEM}:not([data-sp-clone])`;

// Chips keep a reference to their option element for the remove button.
type ChipElement = HTMLSpanElement & { _spItem?: HTMLElement };

function itemLabel(item: HTMLElement): string {
  return (item.dataset.spLabel ?? item.textContent ?? "").trim();
}

// Only what the form needs, as ids and template attributes belong to the app.
function copyOf(item: HTMLElement, input: HTMLInputElement): HTMLElement {
  const { type, name, value, required, disabled, defaultChecked, checked } = input;
  const copy = document.createElement("div");
  copy.className = "combobox-item";
  copy.hidden = true;
  copy.dataset.spClone = "";
  copy.dataset.spLabel = itemLabel(item);
  const own = Object.assign(document.createElement("input"), { type, name, value, required, disabled, defaultChecked, checked });
  if (input.hasAttribute("form")) own.setAttribute("form", input.getAttribute("form")!);
  copy.append(own);
  return copy;
}

export const Combobox = define({
  name: "combobox",
  selector: ".combobox",
  mixins: [Togglable, ClickOutsideHide, FocusOutsideHide, Escapable, Popoverable, Anchorable],

  props: {
    toggle: String,
    offset: { type: Number, default: 4 },
    // Arrow navigation only visits items the current filter left visible.
    item: { type: String, default: `${ITEM}:not([hidden])` },
    matchWidth: { type: Boolean, default: true },
    // Highlight the first match while the user types; opt-in.
    autoHighlight: { type: Boolean, default: false },
    // Off when the options come from your own search, like a server's.
    filter: { type: Boolean, default: true },
  },

  init(this: SpInstance) {
    const trigger = resolveTrigger(this);
    const chips = trigger?.classList.contains("combobox-chips") ? trigger : null;
    const [anchorInput] = this._parts();
    this._chips = chips;
    this._anchorInput = anchorInput;
    this._required = !!chips && !!anchorInput?.required;
    this._picked ??= [];

    // WAI-ARIA combobox semantics on the field input.
    if (anchorInput) {
      anchorInput.setAttribute("role", "combobox");
      anchorInput.setAttribute("aria-autocomplete", "list");
      anchorInput.setAttribute("autocomplete", "off");
      anchorInput.setAttribute("aria-expanded", String(this._isMounted()));
      this._markExpanded = () => anchorInput.setAttribute("aria-expanded", "true");
      this.on(this.el, "sp-hide", (e) => {
        if (e.target === this.el) anchorInput.setAttribute("aria-expanded", "false");
      });
    }
    announceEmpty(this, anchorInput, ".combobox-empty");

    this._wireItems();
    this._observer = new MutationObserver(() => {
      this._wireItems();
      this._revealAdded();
      // Without a pick, before or after, the text is what the user typed.
      if (this._picked.length || this._checkedItems().length) settle();
      else this._sync();
      if (!this.config.filter && !this.el.querySelector(`${ITEM}.active`)) this._refresh(this._query ?? "");
    });
    this._observer.observe(this.el, { childList: true, subtree: true });

    // Pressing an item must not blur the input: on mobile the blur dismisses
    // the keyboard and the resulting layout shift moves the item away before
    // the click lands. iOS can emit the mousedown without a pointerdown.
    for (const type of ["pointerdown", "mousedown"]) {
      this.on(this.el, type, (e) => {
        if ((e.target as HTMLElement).closest(ITEM)) e.preventDefault();
      });
    }

    this.on(this.el, "click", (e) => {
      // select() re-clicks the hidden input; skip that synthetic pass.
      if (e.target instanceof HTMLInputElement) return;
      const item = (e.target as HTMLElement).closest<HTMLElement>(ITEM);
      if (!item) return;
      if (isDisabled(item)) {
        e.preventDefault();
        return;
      }
      this.select(item);
    });

    // Scrolling emits a synthetic pointermove with unchanged coordinates; only
    // real movement may move the highlight.
    this.on(this.el, "pointermove", (e) => {
      const { clientX, clientY, pointerType } = e as PointerEvent;
      if (pointerType === "touch") return;
      if (clientX === this._pointerX && clientY === this._pointerY) return;
      this._pointerX = clientX;
      this._pointerY = clientY;
      const item = (e.target as HTMLElement).closest<HTMLElement>(ITEM);
      if (!item || isDisabled(item) || item.classList.contains("active")) return;
      this._setActive(item, false);
    });

    if (anchorInput && trigger) {
      // Clicking anywhere on the field focuses the input and opens the list;
      // a click never toggle-closes while the user is interacting with it.
      this.on(trigger, "click", (e) => {
        if (anchorInput.matches(":disabled")) return;
        const target = e.target as HTMLElement;
        if (target.closest(".combobox-chip-remove")) return;
        anchorInput.focus();
        if (target.closest(".combobox-clear")) this.clear();
        else this.show({ trigger });
      });

      // Typing opens and filters; show() also revives a panel that is still
      // animating shut after a selection.
      this.on(anchorInput, "input", () => {
        this.show({ trigger });
        this._search(anchorInput.value);
      });

      this.on(anchorInput, "keydown", (e) => this._anchorKeydown(e as KeyboardEvent));

      // The chip remove buttons are re-rendered on every change, so the
      // listener delegates from the container.
      if (chips) {
        this.on(chips, "click", (e) => {
          if (anchorInput.matches(":disabled")) return;
          const remove = (e.target as HTMLElement).closest<HTMLElement>(".combobox-chip-remove");
          const item = remove ? (remove.closest<ChipElement>(".combobox-chip")?._spItem ?? null) : null;
          if (item) this._uncheck(item);
        });
      }
    }

    // Opening always starts from the full list; typing narrows it down.
    this.on(this.el, "sp-show", (e) => {
      if (e.target === this.el) this._search("");
    });

    this.on(this.el, "sp-hidden", (e) => {
      if (e.target !== this.el) return;
      this._search("");
      // The field text resettles to the actual selection; a chips input
      // just empties.
      if (anchorInput) anchorInput.value = chips ? "" : this._selectedLabel();
    });

    // The field text and chips follow the checked options, but an open list
    // leaves the text to the user.
    const settle = () => {
      this._sync();
      if (anchorInput && !chips && !this._isMounted()) anchorInput.value = this._selectedLabel();
    };
    const typing = !!anchorInput && document.activeElement === anchorInput && !this._isShown();
    this._typed = typing && ![anchorInput.defaultValue, this._selectedLabel()].includes(anchorInput.value);
    if (this._typed) this._sync();
    else settle();
    if (chips) {
      this._chipObserver = new MutationObserver(() => this._hideAuthoredChips());
      this._chipObserver.observe(chips, { childList: true });
    }

    const form = anchorInput?.form ?? this.el.closest("form");
    if (form) this.on(form, "reset", () => setTimeout(settle));
    this._assigned = settle;
    // Unpicking a copy takes it away, which waits until the event has passed.
    this.on(this.el, "change", (e) => {
      if (!(e.target as HTMLElement).closest(`${ITEM}[data-sp-clone]`)) settle();
    });
    // The Back button restores the options without an event.
    this.on(window, "pageshow", () => {
      const inputs = [...this.el.querySelectorAll<HTMLInputElement>(`${ITEM} input`)];
      if (inputs.some((input) => String(input.checked) !== input.closest(ITEM)!.getAttribute("aria-selected"))) settle();
    });
  },

  // Text typed before the script loaded opens the list like any other typing.
  ready(this: SpInstance) {
    if (!this._typed) return;
    this.show({ trigger: this.trigger });
    this._search(this._anchorInput.value);
  },

  destroy(this: SpInstance) {
    (this._observer as MutationObserver | undefined)?.disconnect();
    this._chipObserver?.disconnect();
    this._stopAnnouncing?.();
    if (this._required) (this._anchorInput as HTMLInputElement).required = true;
    if (this._missing) (this._anchorInput as HTMLInputElement).setCustomValidity("");
    (this._chips as HTMLElement | null)?.querySelectorAll(".combobox-chip[data-sp-clone]").forEach((chip) => chip.remove());
    for (const chip of (this._authoredChips as Set<HTMLElement> | undefined) ?? []) chip.hidden = false;
  },

  methods: {
    _parts(this: SpInstance): [HTMLInputElement | null] {
      const field = findToggle((this.config.toggle as string) ?? "");
      return [field?.matches("input") ? (field as HTMLInputElement) : (field?.querySelector<HTMLInputElement>("input:not([type='hidden'])") ?? null)];
    },

    _wireItems(this: SpInstance): void {
      const list = this.el.querySelector<HTMLElement>(".combobox-list");
      if (list) {
        if (!list.hasAttribute("role")) list.setAttribute("role", "listbox");
        (this._anchorInput as HTMLElement | null)?.setAttribute("aria-controls", ensureId(list));
      }
      this.el.querySelectorAll<HTMLElement>(ITEM).forEach((item) => {
        if (!item.hasAttribute("role")) item.setAttribute("role", "option");
        // Options are highlighted via aria-activedescendant, never focused; the
        // state-holding input stays out of the tab order too.
        item.tabIndex = -1;
        const input = item.querySelector<HTMLInputElement>("input");
        if (input) {
          input.tabIndex = -1;
          watchInput(this, input, "checked");
          // aria-selected follows the input's checked state; authors only set checked.
          item.setAttribute("aria-selected", String(input.checked));
        }
      });
    },

    // Options that load while the list is open end its empty state.
    _revealAdded(this: SpInstance): void {
      const visible = this.el.querySelectorAll<HTMLElement>(`${ITEM}:not([hidden])`);
      if (visible.length) this.el.querySelector(".combobox-empty")?.classList.remove("visible");
      for (const item of visible) {
        const group = item.closest<HTMLElement>(".combobox-group");
        if (group) group.hidden = false;
      }
    },

    // A search can replace the options. The picked ones it leaves out stay in the
    // panel as hidden copies, so the form still sends them. A list that the app
    // changes while closed isn't a search, and has its own picks.
    _keepPicked(this: SpInstance): void {
      const inputOf = (item: HTMLElement) => item.querySelector("input");
      const listed = [...this.el.querySelectorAll<HTMLElement>(LISTED)];
      const inputs = listed.map(inputOf);
      for (const item of this._picked as HTMLElement[]) {
        const input = inputOf(item);
        if (!input || listed.includes(item)) continue;
        const copied = this.el.contains(item);
        const same = inputs.find((other) => other?.name === input.name && other.value === input.value);
        const replaced = input.type === "radio" && inputs.some((other) => other?.checked);
        const search = copied || this._isMounted() || !this.config.filter;
        if (!input.checked || same || replaced || !search) {
          if (input.checked && same && !replaced && search) same.checked = true;
          if (copied) item.remove();
        } else if (!copied) {
          const list = this.el.querySelector(".combobox-list");
          if (list) list.before(copyOf(item, input));
          else this.el.append(copyOf(item, input));
        }
      }
      this._picked = this._checkedItems();
    },

    filter(this: SpInstance, query: string): void {
      const normalized = query.trim().toLowerCase();

      this.el.querySelectorAll<HTMLElement>(LISTED).forEach((item) => {
        item.hidden = !!normalized && !itemLabel(item).toLowerCase().includes(normalized);
      });

      // A group (label + its options) disappears when the filter empties it.
      this.el.querySelectorAll<HTMLElement>(".combobox-group").forEach((group) => {
        group.hidden = !group.querySelector(`${ITEM}:not([hidden])`);
      });

      this._refresh(query);
    },

    _search(this: SpInstance, query: string): void {
      this._query = query;
      if (this.config.filter) this.filter(query);
      else this._refresh(query);
    },

    // The empty message and the highlight follow the visible options.
    _refresh(this: SpInstance, query: string): void {
      this.el
        .querySelector<HTMLElement>(".combobox-empty")
        ?.classList.toggle("visible", !this.el.querySelector(`${ITEM}:not([hidden])`));

      // With autoHighlight, a query pre-highlights its first match so Enter
      // selects it right away; otherwise the user arrows down first.
      const visible = [...this.el.querySelectorAll<HTMLElement>(this.config.item as string)];
      const target =
        query.trim() && this.config.autoHighlight
          ? (visible.find((item) => !isDisabled(item)) ?? null)
          : null;
      if (target) this._setActive(target);
      else this._clearActive();
    },

    select(this: SpInstance, item: HTMLElement): void {
      const input = item.querySelector<HTMLInputElement>("input");
      if (!input) return;

      const multiple = input.type === "checkbox";
      // React throws on a radio in the group that it didn't render.
      if (!multiple) this.el.querySelectorAll(`${ITEM}[data-sp-clone]`).forEach((copy) => copy.remove());
      // Multi select toggles; single select settles (clearing is the clear
      // button's job) and the shared radio name unchecks the previous pick.
      // click() keeps the change event native so every listener hears it,
      // including React's click-based onChange.
      if (multiple || !input.checked) input.click();
      this._sync();

      const anchorInput = this._anchorInput as HTMLInputElement | null;
      if (this._chips) {
        if (anchorInput) {
          anchorInput.value = "";
          anchorInput.focus();
        }
        this._search("");
      } else if (anchorInput) {
        anchorInput.value = this._selectedLabel();
        anchorInput.focus();
        this.hide();
      }
    },

    // Unchecks every option and empties the field.
    clear(this: SpInstance): void {
      this._picked = this._checkedItems();
      this.el.querySelectorAll<HTMLInputElement>(`${ITEM} input:checked`).forEach((input) => {
        // click() unchecks a checkbox natively; radios can't un-click, so
        // they fall back to assignment plus a dispatched change.
        if (input.type === "checkbox") input.click();
        else {
          input.checked = false;
          input.dispatchEvent(new Event("change", { bubbles: true }));
        }
      });
      const anchorInput = this._anchorInput as HTMLInputElement | null;
      if (anchorInput) anchorInput.value = "";
      this._sync();
      this._search("");
    },

    _anchorKeydown(this: SpInstance, e: KeyboardEvent): void {
      if (isComposing(e)) return;
      const key = e.key;

      if (key === "ArrowDown" || key === "ArrowUp") {
        e.preventDefault();
        if (!this._isMounted()) this.show({ trigger: this.trigger });
        const items = [...this.el.querySelectorAll<HTMLElement>(this.config.item as string)];
        const current = this._activeIndex(items);
        const forward = key === "ArrowDown";
        const next =
          current < 0
            ? (forward ? items : [...items].reverse()).find((item) => !isDisabled(item))
            : findNextEnabled(items, current, forward ? 1 : -1);
        if (next) this._setActive(next);
        return;
      }

      if (key === "Enter") {
        const item = this.el.querySelector<HTMLElement>(`${ITEM}.active`);
        if (!this._isMounted() || !item) return;
        e.preventDefault();
        if (!isDisabled(item)) this.select(item);
        return;
      }

      // Backspace in an empty chips field removes the newest chip.
      if (key === "Backspace" && this._chips) {
        const input = this._anchorInput as HTMLInputElement;
        if (input.value !== "") return;
        const checked = this.el.querySelectorAll<HTMLInputElement>(`${ITEM} input:checked`);
        const last = checked[checked.length - 1]?.closest<HTMLElement>(ITEM);
        if (last) this._uncheck(last);
      }
    },

    _uncheck(this: SpInstance, item: HTMLElement): void {
      const input = item.querySelector<HTMLInputElement>("input");
      if (!input) return;
      if (input.type === "checkbox" && input.checked) input.click();
      else {
        input.checked = false;
        input.dispatchEvent(new Event("change", { bubbles: true }));
      }
      this._sync();
      (this._anchorInput as HTMLInputElement | null)?.focus();
    },

    _sync(this: SpInstance): void {
      this._keepPicked();
      this._syncSelected();
      this._renderChips();
      this._syncClear();
      this._syncRequired();
    },

    // The browser can only point at the field, as the options sit in a closed
    // list. A chips field is always empty, so its chips count as the value.
    _syncRequired(this: SpInstance): void {
      const field = this._anchorInput as HTMLInputElement | null;
      if (!field) return;
      if (this._required) field.required = this._checkedItems().length === 0;
      const missing = [...this.el.querySelectorAll<HTMLInputElement>(`${ITEM} input`)].find((input) => input.validity.valueMissing);
      if (!missing && !this._missing) return;
      this._missing = !!missing;
      field.setCustomValidity(missing?.validationMessage ?? "");
    },

    _syncSelected(this: SpInstance): void {
      this.el.querySelectorAll<HTMLElement>(ITEM).forEach((item) => {
        const input = item.querySelector<HTMLInputElement>("input");
        if (input) item.setAttribute("aria-selected", String(input.checked));
      });
    },

    _selectedLabel(this: SpInstance): string {
      const input = this.el.querySelector<HTMLInputElement>(`${ITEM} input:checked`);
      const item = input?.closest<HTMLElement>(ITEM);
      return item ? itemLabel(item) : "";
    },

    _checkedItems(this: SpInstance): HTMLElement[] {
      return [...this.el.querySelectorAll<HTMLInputElement>(`${ITEM} input:checked`)]
        .map((input) => input.closest<HTMLElement>(ITEM))
        .filter((item): item is HTMLElement => item !== null);
    },

    // Chips rendered by the server or a framework stay for whatever rendered
    // them, hidden behind the generated ones, which follow the selection.
    _hideAuthoredChips(this: SpInstance): void {
      const chips = this._chips as HTMLElement;
      this._authoredChips ??= new Set<HTMLElement>();
      for (const chip of chips.querySelectorAll<HTMLElement>(".combobox-chip:not([data-sp-clone]):not([hidden])")) {
        chip.hidden = true;
        this._authoredChips.add(chip);
      }
    },

    // One chip per checked option, rendered before the chips input; the chip
    // keeps a reference to its option so the remove button can uncheck it.
    _renderChips(this: SpInstance): void {
      const chips = this._chips as HTMLElement | null;
      if (!chips) return;
      chips.querySelectorAll(".combobox-chip[data-sp-clone]").forEach((chip) => chip.remove());
      this._hideAuthoredChips();
      const input = chips.querySelector<HTMLElement>("input");

      for (const item of this._checkedItems()) {
        const chip = document.createElement("span");
        chip.className = "combobox-chip";
        chip.setAttribute("data-sp-clone", "");
        chip.append(itemLabel(item));
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "combobox-chip-remove";
        remove.setAttribute("aria-label", `Remove ${itemLabel(item)}`);
        (chip as ChipElement)._spItem = item;
        chip.append(remove);
        if (input) chips.insertBefore(chip, input);
        else chips.append(chip);
      }
    },

    _syncClear(this: SpInstance): void {
      const clear = findToggle((this.config.toggle as string) ?? "")?.querySelector<HTMLElement>(".combobox-clear");
      if (clear) clear.hidden = this._checkedItems().length === 0;
    },

    // Virtual highlight: focus stays in the field while
    // aria-activedescendant and .active track the active option.
    _activeIndex(this: SpInstance, items: HTMLElement[]): number {
      return items.findIndex((item) => item.classList.contains("active"));
    },

    // A pointer-set highlight must not scroll the list under the cursor.
    _setActive(this: SpInstance, item: HTMLElement, scroll = true): void {
      this.el
        .querySelectorAll(`${ITEM}.active`)
        .forEach((prev) => prev.classList.remove("active"));
      item.classList.add("active");
      (this._anchorInput as HTMLElement | null)?.setAttribute(
        "aria-activedescendant",
        ensureId(item),
      );
      if (scroll) item.scrollIntoView({ block: "nearest" });
    },

    _clearActive(this: SpInstance): void {
      this.el
        .querySelectorAll(`${ITEM}.active`)
        .forEach((prev) => prev.classList.remove("active"));
      (this._anchorInput as HTMLElement | null)?.removeAttribute("aria-activedescendant");
    },
  },
});
