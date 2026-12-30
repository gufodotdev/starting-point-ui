// Starting Point UI Utilities — generic DOM helpers shared across components.

import type { SpInstance } from "./define";

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
  "[contenteditable]:not([contenteditable='false'])",
  "audio[controls]",
  "video[controls]",
  "details > summary",
  "iframe",
].join(", ");

export function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return [
    ...container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
  ].filter((el) => el.offsetParent !== null && el.tabIndex >= 0);
}

export async function waitForAnimations(
  elements: HTMLElement[],
): Promise<void> {
  const animations = elements.flatMap((el) => el.getAnimations());
  if (animations.length === 0) return;
  // Aborted animations reject with AbortError — we don't care, just stop waiting.
  await Promise.all(animations.map((a) => a.finished.catch(() => {})));
}

let idCounter = 0;

// The element's id, generating a fresh one only if it has none.
export function ensureId(el: HTMLElement, prefix = "sp"): string {
  while (!el.id) {
    const id = `${prefix}-${++idCounter}`;
    if (!document.getElementById(id)) el.id = id;
  }
  return el.id;
}

// Whether the viewport is below a theme breakpoint variable, with a fallback
// when it is unset.
export function belowBreakpoint(variable: string, fallback = 768): boolean {
  const value = getComputedStyle(document.documentElement).getPropertyValue(variable).trim();
  if (!value) return window.innerWidth < fallback;
  return window.matchMedia(`(width < ${value})`).matches;
}

// The panel plus every open panel anchored to a trigger inside it, recursively
// (ClickToShow wires triggers to their panels via aria-controls). Dismiss
// mixins use this so a nested panel counts as inside its ancestors.
export function anchoredPanels(root: HTMLElement): HTMLElement[] {
  const panels = [root];
  for (let i = 0; i < panels.length; i++) {
    for (const trigger of panels[i].querySelectorAll('[aria-controls][aria-expanded="true"]')) {
      const panel = document.getElementById(trigger.getAttribute("aria-controls") as string);
      if (panel && !panels.includes(panel)) panels.push(panel);
    }
  }
  return panels;
}

// Reads out a list's empty message while its field has focus. Screen readers
// skip text that appears along with its element, so a copy goes into a region
// that is there first. Safari's needs the delay to notice.
export function announceEmpty(self: SpInstance, field: HTMLElement | null, selector: string): void {
  if (!field) return;
  let region: HTMLElement | undefined;
  let timer: ReturnType<typeof setTimeout>;
  const update = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const empty = self._isMounted() ? self.el.querySelector(`${selector}.visible`) : null;
      const text = empty?.textContent?.trim() ?? "";
      if (region && region.textContent !== text) region.textContent = text;
    }, 200);
  };
  const observer = new MutationObserver(update);
  self._stopAnnouncing = () => {
    clearTimeout(timer);
    observer.disconnect();
    // Later, as Chrome blurs a field in the middle of removing it, and code that
    // clears the page node by node would find this one gone.
    const old = region;
    queueMicrotask(() => old?.remove());
  };
  const start = () => {
    self._stopAnnouncing();
    region = document.createElement("div");
    region.className = "sr-only";
    region.setAttribute("role", "status");
    region.setAttribute("data-sp-clone", "");
    // An open dialog or drawer silences the page around it. First, as classes
    // like space-y-2 leave the last child out.
    (field.closest("dialog, [popover]") ?? document.body).prepend(region);
    observer.observe(self.el, { attributeFilter: ["class"], characterData: true, childList: true, subtree: true });
    update();
  };
  self.on(field, "focus", start);
  self.on(field, "blur", self._stopAnnouncing);
  if (field === document.activeElement) start();
}

// Point `attr` at the first element matching `selector` (by id), unless it
// already names one on the page. Used to wire aria-labelledby/describedby to a title.
export function linkAria(host: HTMLElement, selector: string, attr: string): void {
  if (host.getAttribute(attr)?.split(/\s+/).some((id) => document.getElementById(id))) return;
  const target = host.querySelector<HTMLElement>(selector);
  if (target?.closest("dialog") === host) host.setAttribute(attr, ensureId(target));
}

// The element a data-sp-toggle points at. Ids are looked up as ids first, since
// ones like "9f2c" or React's ":r1:" are not valid in a selector.
export function findToggle(selector: string): HTMLElement | null {
  const byId = selector.startsWith("#") ? document.getElementById(selector.slice(1)) : null;
  try {
    return byId ?? document.querySelector<HTMLElement>(selector);
  } catch {
    return null;
  }
}

// Resolve a component's trigger element from its `toggle` config selector, once,
// caching it on the instance. Shared by the trigger mixins (click + hover) so
// each resolves the same element regardless of compose order.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function resolveTrigger(instance: any): HTMLElement | null {
  if (instance.trigger === undefined) {
    const sel = instance.config.toggle as string | undefined;
    instance.trigger = sel ? findToggle(sel) : null;
    // What the listeners sit on, while trigger follows what opened the panel.
    instance._toggle = instance.trigger;
  }
  return instance.trigger ?? null;
}

let returningFocus = false;

// Puts focus back where it was before a panel opened. That must not open what
// opens on focus.
export function returnFocus(el: HTMLElement, options?: FocusOptions): void {
  returningFocus = true;
  el.focus(options);
  returningFocus = false;
}

export function isReturningFocus(): boolean {
  return returningFocus;
}

// Gives focus back to what opened a closing panel. A menu item is gone by then if
// its menu closed as well, so the menu's own trigger takes it, through any parent menus.
export function restoreFocus(panel: HTMLElement, opener: HTMLElement | null | undefined): void {
  // Chrome keeps the focus in a closed dialog until the next frame.
  const lost = () => document.activeElement === document.body || panel.contains(document.activeElement);
  // Panels can open each other in a circle.
  const tried = new Set<HTMLElement>();
  while (opener && !tried.has(opener) && lost()) {
    tried.add(opener);
    returnFocus(opener, { preventScroll: true });
    const id = opener.closest("[popover]")?.id;
    opener = id ? document.querySelector<HTMLElement>(`[aria-controls="${CSS.escape(id)}"]`) : null;
  }
}

let hoveringFocus = false;

// Focus that follows the pointer. It opens and closes nothing by itself, since
// hovering has its own delays for that.
export function hoverFocus(el: HTMLElement): void {
  hoveringFocus = true;
  returnFocus(el, { preventScroll: true });
  hoveringFocus = false;
}

export function isHoverFocus(): boolean {
  return hoveringFocus;
}

// Safari doesn't focus a clicked button. Focus goes to what is around it, or
// stays in a text field on iOS, which keeps its keyboard.
export function focusClicked(el: HTMLElement, e: Event): void {
  const focused = document.activeElement;
  if (!(e as MouseEvent).detail || el === focused || !focused?.contains(el)) return;
  returnFocus(el, { preventScroll: true });
}

// Frameworks write a false option as "false".
export function isOn(el: Element, attr: string): boolean {
  return (el.getAttribute(attr) ?? "false") !== "false";
}

export function isDisabled(el: HTMLElement): boolean {
  return (
    el.hasAttribute("disabled") || el.getAttribute("aria-disabled") === "true"
  );
}

type Watched = "value" | "checked";

const watchers = new WeakMap<HTMLInputElement, Map<string, SpInstance>>();
const changed = new Set<SpInstance>();
// The browser's own properties, once the ones on the prototype are wrapped.
const natives = new Map<Watched, PropertyDescriptor>();

// Sets a value for an input event to report. React puts its own value property on
// inputs and ignores events for a value that was written through it.
export function setInputValue(input: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  const { set } =
    input instanceof HTMLTextAreaElement
      ? Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!
      : (natives.get("value") ?? Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!);
  set!.call(input, value);
}

function reportChanged(): void {
  const instances = [...changed];
  changed.clear();
  for (const instance of instances) {
    if (!instance.el.isConnected) continue;
    try {
      instance._assigned();
    } catch (error) {
      reportError(error);
    }
  }
}

function wrap(owner: HTMLInputElement, property: Watched): PropertyDescriptor {
  const descriptor = Object.getOwnPropertyDescriptor(owner, property) as Required<PropertyDescriptor>;
  Object.defineProperty(owner, property, {
    ...descriptor,
    set(this: HTMLInputElement, value) {
      const watching = watchers.get(this);
      const before = watching && this[property];
      descriptor.set.call(this, value);
      if (!watching || this[property] === before) return;
      if (!changed.size) queueMicrotask(reportChanged);
      for (const instance of watching.values()) changed.add(instance);
    },
  });
  return descriptor;
}

// Calls _assigned once a script has set the input's value or checked state, as
// frameworks do to fill a form, since that fires no event. The property is
// wrapped on the prototype, as React skips an input that has one of its own. One
// that React already put there is wrapped itself, since it writes past the prototype.
export function watchInput(self: SpInstance, input: HTMLInputElement, property: Watched): void {
  const watching = watchers.get(input);
  if (watching) {
    watching.set(self.name, self);
    return;
  }
  watchers.set(input, new Map([[self.name, self]]));
  if (Object.getOwnPropertyDescriptor(input, property)) wrap(input, property);
  else if (!natives.has(property)) natives.set(property, wrap(HTMLInputElement.prototype, property));
}

// Whether the browser put back an earlier value, as on the Back button. It does
// so without an event, before pageshow.
export function isRestored(input: HTMLInputElement): boolean {
  return input.value !== input.defaultValue;
}

// Whether the key belongs to an input method still composing a word. Safari
// ends the composition before the key that confirms it, leaving only the code.
export function isComposing(e: KeyboardEvent): boolean {
  return e.isComposing || e.keyCode === 229;
}

// What a component wrote to a class attribute since its observer last looked, and
// whether the app's own last write had the state class.
const written = new WeakMap<Element, Array<[string, string]>>();
const wanted = new WeakMap<Element, boolean>();

// Sets state classes in a single write, remembered to tell it from the app's.
export function setClasses(el: Element, classes: Record<string, boolean>): void {
  const names = new Set(el.classList);
  for (const [name, on] of Object.entries(classes)) {
    if (on) names.add(name);
    else names.delete(name);
  }
  const value = [...names].join(" ");
  if (value === [...el.classList].join(" ")) return;
  written.set(el, [...(written.get(el) ?? []), [el.className, value]]);
  el.className = value;
}

// What each element's class was before every write to it.
export function oldClasses(records: MutationRecord[]): Map<HTMLElement, string[]> {
  const values = new Map<HTMLElement, string[]>();
  for (const { attributeName, target, oldValue } of records) {
    if (attributeName !== "class") continue;
    const el = target as HTMLElement;
    if (!values.has(el)) values.set(el, []);
    values.get(el)!.push(oldValue ?? "");
  }
  return values;
}

export type ClassWrite = { before: string; after: string; own: boolean };

// The writes to an element's class, and which of them a component made. Matched
// from the last one, as writes made off the page are never reported.
export function classWrites(el: Element, values: string[]): ClassWrite[] {
  const left = written.get(el) ?? [];
  written.delete(el);
  return values
    .map((before, i) => ({ before, after: values[i + 1] ?? el.className }))
    .reverse()
    .map(({ before, after }) => {
      const last = left.at(-1);
      const own = last?.[0] === before && last[1] === after;
      if (own) left.pop();
      return { before, after, own };
    })
    .reverse();
}

export function otherClasses(value: string, ...names: string[]): string {
  return value.split(/\s+/).filter((name) => name && !names.includes(name)).join(" ");
}

const has = (value: string, names: string[]) => value.split(/\s+/).some((name) => names.includes(name));

export function rememberState(el: Element, ...names: string[]): void {
  if (!wanted.has(el)) wanted.set(el, has(el.className, names));
}

// The state that the app asks for with a class, if it does. A framework writes
// the whole attribute when any class in it changes, without the state classes a
// component set since. A write that changed the state class is only a new state
// when no other class changed with it, or when the app's previous write had the
// other state. A component that has since moved on from that state wins.
export function wantedState(el: Element, writes: ClassWrite[], ...names: string[]): boolean | undefined {
  let state: boolean | undefined;
  for (const { before, after, own } of writes) {
    const now = has(after, names);
    if (own) {
      if (now !== state) state = undefined;
      continue;
    }
    const others = otherClasses(before, ...names) !== otherClasses(after, ...names);
    if (now !== has(before, names) && (now !== wanted.get(el) || !others)) state = now;
    wanted.set(el, now);
  }
  return state;
}

export function findNextEnabled(
  items: HTMLElement[],
  startIndex: number,
  direction: 1 | -1,
): HTMLElement | null {
  const len = items.length;
  for (let i = 1; i <= len; i++) {
    const index = (startIndex + i * direction + len) % len;
    if (!isDisabled(items[index])) {
      return items[index];
    }
  }
  return null;
}

// Mirrors the authored .active class onto aria-current="page" for nav items,
// and keeps it in sync as the class moves between items. `derive` sets any other
// ARIA, again for parts that are added later.
export function announceCurrent(
  root: HTMLElement,
  selector: string,
  derive?: () => void,
): MutationObserver {
  const sync = () => {
    derive?.();
    for (const item of root.querySelectorAll<HTMLElement>(selector)) {
      if (item.classList.contains("active")) {
        item.setAttribute("aria-current", "page");
      } else if (item.getAttribute("aria-current") === "page") {
        item.removeAttribute("aria-current");
      }
    }
  };
  sync();
  const observer = new MutationObserver(sync);
  observer.observe(root, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["class"],
  });
  return observer;
}
