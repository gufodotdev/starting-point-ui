// A calendar in a popover behind a trigger, bound to the native date inputs
// inside the root. The picker builds the popover and calendar itself and leaves
// the inputs where they were authored; the trigger shows the selection
// formatted for the locale.

import { define } from "./define";
import type { SpInstance } from "./define";
import { getInstance } from "./observer";
import { ensureId, isRestored, watchInput } from "./utils";
import { Calendar, parseIso } from "./calendar";
import { Popover } from "./popover";

const built = new WeakSet<Element>();

const POPOVER_OPTIONS = ["placement", "offset", "align-offset"];

export const DatePicker = define({
  name: "datePicker",
  selector: ".date-picker",

  props: { locale: String },

  init(this: SpInstance) {
    const [trigger, ...inputs] = this._parts() as [HTMLElement | null, ...HTMLInputElement[]];
    if (!trigger || !inputs.length) return;
    this.trigger = trigger;
    // A picker that left the page and came back still holds the popover it built.
    // In a copied one, or a page put back from its HTML, it belongs to another.
    const found = this.el.querySelector<HTMLElement>(":scope > .date-picker-popover");
    const copied = !!found && !built.has(found);
    if (copied) {
      found.remove();
      trigger.removeAttribute("aria-expanded");
      if ([...document.querySelectorAll(`[id="${CSS.escape(trigger.id)}"]`)].some((el) => el !== trigger)) trigger.removeAttribute("id");
    }
    const popover: HTMLElement = copied || !found ? this._build() : found;
    popover.setAttribute("data-sp-toggle", `#${ensureId(trigger)}`);
    const calendar = popover.querySelector<HTMLElement>(".calendar") as HTMLElement;

    this._popover = getInstance(popover, Popover);
    this._calendar = getInstance(calendar, Calendar);
    if (this._restarting) this._calendar._restart();
    this._locale = (this.config.locale as string) || document.documentElement.lang || undefined;

    this.on(calendar, "sp-change", (e) => {
      if (e.target !== calendar) return;
      trigger.removeAttribute("aria-invalid");
      this._syncLabel();
      if (this._calendar._mode === "single") this._popover.hide();
    });
    this._assigned = () => this._syncLabel();
    for (const input of inputs) watchInput(this, input, "value");
    this.on(this.el, "change", (e) => {
      if ((e.target as HTMLElement).matches("input")) this._syncLabel();
    });
    const form = inputs[0].form;
    if (form) this.on(form, "reset", () => setTimeout(() => this._syncLabel()));
    this.on(window, "pageshow", () => {
      if (inputs.some(isRestored)) this._syncLabel();
    });
    // A closed popover is display:none, so the browser can't focus a required
    // input inside it and silently blocks the submit. Open first, and let the
    // trigger carry the invalid state the hidden input can't show.
    for (const input of inputs) {
      this.on(input, "invalid", () => {
        this._reporting = true;
        trigger.setAttribute("aria-invalid", "true");
        this.show();
      });
    }
    // The inputs stay visually hidden in the root, so only the browser's
    // validation reaches them. That focus sits outside the popover and must
    // not close it.
    for (const input of inputs) {
      input.tabIndex = -1;
      this.on(input, "focus", () => {
        this._focusing = true;
        setTimeout(() => (this._focusing = false));
      });
    }
    this.on(popover, "sp-beforehide", (e) => {
      if (e.target === popover && this._focusing) e.preventDefault();
    });
    this.on(popover, "sp-shown", (e) => {
      if (e.target !== popover) return;
      // Keep the input focused when the browser is reporting it invalid, so its
      // validation message stays visible.
      if (this._reporting) this._reporting = false;
      else this._calendar.focus();
    });

    // A label the server already rendered paints as is, unless it is blank, a
    // copy, or the browser restored another date.
    if (copied || !this._label()?.textContent?.trim() || inputs.some(isRestored)) this._syncLabel();
  },

  methods: {
    _parts(this: SpInstance): Array<HTMLElement | null> {
      return [this.el.querySelector<HTMLElement>(":scope > button"), ...this.el.querySelectorAll<HTMLElement>(':scope > input[type="date"]')];
    },

    _label(this: SpInstance): HTMLElement | null {
      return this.el.querySelector<HTMLElement>(":scope > button .date-picker-value");
    },

    _build(this: SpInstance): HTMLElement {
      const popover = document.createElement("div");
      popover.className = "popover date-picker-popover";
      if (!this.el.hasAttribute("data-sp-placement")) popover.setAttribute("data-sp-placement", "bottom-start");
      const calendar = document.createElement("div");
      calendar.className = "calendar";
      for (const { name, value } of [...this.el.attributes]) {
        if (!name.startsWith("data-sp-")) continue;
        const option = name.slice("data-sp-".length);
        (POPOVER_OPTIONS.includes(option) ? popover : calendar).setAttribute(name, value);
      }
      popover.appendChild(calendar);
      this.el.appendChild(popover);
      built.add(popover);
      return popover;
    },

    _syncLabel(this: SpInstance): void {
      const label = this._label();
      const mode = this._calendar._mode as string;
      const value = this._calendar.value();
      let text = "";
      const fmt = (iso: string, opts: Intl.DateTimeFormatOptions) =>
        new Intl.DateTimeFormat(this._locale as string | undefined, opts).format(parseIso(iso) as Date);
      if (mode === "single") {
        text = parseIso(value as string) ? fmt(value as string, { dateStyle: "long" }) : "";
      } else if (mode === "range") {
        const { from, to } = value as { from: string; to: string };
        const short: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric" };
        if (parseIso(from) && parseIso(to)) text = `${fmt(from, short)} - ${fmt(to, short)}`;
        else if (parseIso(from)) text = fmt(from, short);
      } else {
        const values = value as string[];
        text = values.length === 1 ? fmt(values[0], { dateStyle: "long" }) : values.length ? `${values.length} dates` : "";
      }
      if (label) label.textContent = text;
    },

    value(this: SpInstance): unknown {
      return this._calendar.value();
    },
    select(this: SpInstance, value: string | string[] | { from: string; to?: string }): void {
      this._calendar.select(value);
    },
    clear(this: SpInstance): void {
      this._calendar.clear();
    },
    show(this: SpInstance): void {
      this._popover.show({ trigger: this.trigger });
    },
    hide(this: SpInstance): void {
      this._popover.hide();
    },
    toggle(this: SpInstance): void {
      this._popover.toggle({ trigger: this.trigger });
    },
  },
});
