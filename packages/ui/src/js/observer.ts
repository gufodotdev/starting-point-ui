// Watches the DOM and creates one instance per element matching a registered
// component's selector — on load and as elements are added — disposing them when
// the element leaves the DOM.

import type { ComponentFactory, SpInstance } from "./define";
import { remount } from "./mixins/togglable";
import { classWrites, findToggle, oldClasses } from "./utils";
import type { ClassWrite } from "./utils";

const instances = new WeakMap<HTMLElement, Map<ComponentFactory, SpInstance>>();
let components: ComponentFactory[] = [];

// Instances that listen on a trigger elsewhere in the page, and whether one of
// them has a new trigger to move to once it closes or settles.
const linked = new Set<SpInstance>();
let waiting = false;

export const stats = { created: 0, disposed: 0 };

// Create the factory's instance on el and record it, unless one already exists.
function ensure(el: HTMLElement, factory: ComponentFactory): SpInstance {
  const map = instances.get(el) ?? new Map();
  let instance = map.get(factory);
  if (!instance) {
    instance = factory(el);
    stats.created++;
    map.set(factory, instance);
    instances.set(el, map);
    if (instance._toggle !== undefined) linked.add(instance);
  }
  return instance;
}

// An element that fails to start is reported without stopping the others.
function tryEnsure(el: HTMLElement, factory: ComponentFactory): void {
  try {
    ensure(el, factory);
  } catch (error) {
    reportError(error);
  }
}

function initEl(el: HTMLElement): void {
  // Taken out again in the same batch, by the app or a component around it.
  if (!el.isConnected) return;
  for (const create of components) {
    if (el.matches?.(create.selector)) tryEnsure(el, create);
  }
}

function disposeEl(el: HTMLElement): void {
  const map = instances.get(el);
  if (!map) return;
  map.forEach(dispose);
  instances.delete(el);
}

function dispose(instance: SpInstance): void {
  instance.dispose();
  linked.delete(instance);
  stats.disposed++;
}

// Frameworks often keep an element and swap its class, like a skeleton that
// becomes a chart, so matching is rechecked when a selector's attribute changes.
function rematch(el: HTMLElement): void {
  const map = instances.get(el);
  for (const create of components) {
    const instance = map?.get(create);
    if (el.matches(create.selector)) {
      if (!instance) tryEnsure(el, create);
    } else if (instance) {
      dispose(instance);
      map!.delete(create);
    }
  }
}

// Whether elements that a component looks up when it starts have come or gone.
function isOutdated({ _parts, _found }: SpInstance): boolean {
  if (!_parts) return false;
  const parts: Array<Element | null> = _parts();
  return parts.length !== _found.length || parts.some((part, i) => part !== _found[i]);
}

// Content often loads after the element it belongs in, or is rendered again.
function updateParents(touched: Set<Node>): void {
  for (const node of touched) {
    if (node.parentElement) touched.add(node.parentElement);
    instances.get(node as HTMLElement)?.forEach((instance) => {
      try {
        if (!instance._toggle && isOutdated(instance)) instance._restart();
        else instance._contentChanged?.();
      } catch (error) {
        reportError(error);
      }
    });
  }
}

// Frameworks and server responses replace a trigger with a new element, insert
// it after its panel, or set data-sp-toggle late. The panel starts over with it.
function relink(retargeted: Set<Node>): void {
  waiting = false;
  for (const instance of linked) {
    const { el } = instance;
    const outdated = isOutdated(instance);
    if (instance._toggle?.isConnected && !retargeted.has(el) && !outdated) continue;
    const selector = el.getAttribute("data-sp-toggle");
    const trigger = selector && findToggle(selector);
    if (!trigger || (trigger === instance._toggle && !outdated)) continue;
    instance._toggle = null;
    // An open modal keeps its trigger out of reach, and an open context menu
    // stays where it was opened, so both can wait for the class change on close.
    const modal = instance._isModal?.() && instance._isMounted();
    if (modal || instance._anchor || el.matches(".show, .hide, .expanding, .collapsing")) {
      waiting = true;
      if (modal && instance._opener === instance.trigger) instance._opener = trigger;
      if (modal) instance.trigger = trigger;
      continue;
    }
    instance._restart();
  }
}

function eachMatch(node: Node, fn: (el: HTMLElement) => void): void {
  if (node.nodeType !== 1) return;
  const el = node as HTMLElement;
  fn(el);
  // In document order, so a dialog inside an open sheet opens after it.
  el.querySelectorAll<HTMLElement>(components.map((create) => create.selector).join()).forEach(fn);
}

export function start(componentList: ComponentFactory[], root: HTMLElement = document.body): void {
  components = componentList;
  eachMatch(root, initEl);
  const attributeFilter = [...new Set(["class", "data-sp-toggle", ...components.flatMap((c) => [...c.selector.matchAll(/\[([\w-]+)/g)].map((m) => m[1]))])];

  let focused: HTMLElement | null = null;
  document.addEventListener("focusin", (e) => {
    focused = e.target as HTMLElement;
  });

  // A moved node (framework reorder/portal) shows up as removal + addition of the
  // same node in one batch. Re-init is a no-op (WeakMap guard) so the instance
  // survives; only dispose nodes that actually left the DOM (!isConnected).
  new MutationObserver((records) => {
    const retargeted = new Set<Node>();
    const moved = new Set<HTMLElement>();
    const touched = new Set<Node>();
    const rewritten = new Map<HTMLElement, ClassWrite[]>();
    let changed = false;
    // Only for components, as the writes can be read once and tabs read their own.
    oldClasses(records).forEach((values, el) => {
      if (components.some((create) => el.matches(create.selector))) rewritten.set(el, classWrites(el, values));
    });
    // First, as the panel that replaces another sets up the same trigger.
    for (const { removedNodes } of records) {
      removedNodes.forEach((node) =>
        eachMatch(node, (el) => {
          if (el.isConnected) moved.add(el);
          else disposeEl(el);
        }),
      );
    }
    for (const rec of records) {
      if (rec.attributeName === "data-sp-toggle") retargeted.add(rec.target);
      if (rec.type === "attributes") {
        const el = rec.target as HTMLElement;
        if (!el.isConnected) continue;
        rematch(el);
        continue;
      }
      changed = true;
      touched.add(rec.target);
      rec.addedNodes.forEach((node) => eachMatch(node, initEl));
    }
    if (moved.size) remount(moved, focused);
    const settle: ((() => void) | undefined)[] = [];
    rewritten.forEach((writes, el) => {
      if (writes.some(({ own }) => !own)) instances.get(el)?.forEach((instance) => settle.push(instance._classChanged?.(writes)));
    });
    settle.forEach((close) => close?.());
    updateParents(touched);
    if (changed || waiting || retargeted.size) relink(retargeted);
  }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeOldValue: true, attributeFilter });
}

// Init-on-demand: if the element matches but the observer hasn't reached it yet
// (e.g. an inline script before start()), create the instance now. The observer's
// later scan is a no-op for it (WeakMap guard), so there's no double-init.
export function getInstance(el: HTMLElement, factory: ComponentFactory): SpInstance | null {
  const existing = instances.get(el)?.get(factory);
  if (existing) return existing;
  return el.matches?.(factory.selector) ? ensure(el, factory) : null;
}
