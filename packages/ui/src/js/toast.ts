// Imperative notifications stacked in per-position top-layer containers.

import { define } from "./define";
import type { SpInstance } from "./define";
import { waitForAnimations } from "./utils";

export interface ToastOptions {
  type?: ToastType;
  description?: string;
  duration?: number;
  action?: {
    label: string;
    onClick: () => void;
  };
  position?:
    | "top-left"
    | "top-right"
    | "top-center"
    | "bottom-left"
    | "bottom-right"
    | "bottom-center";
  dismissible?: boolean;
}

type ToastType = "default" | "success" | "error" | "warning" | "info" | "loading";

export interface ToastUpdateOptions {
  title: string;
  type?: ToastType;
  description?: string;
  duration?: number;
}

export interface ToastInstance {
  id: string;
  update: (opts: ToastUpdateOptions) => void;
  dismiss: () => Promise<void>;
}

const DEFAULT_DURATION = 4000;
// Matches the 0.75rem gap in toast.css.
const GAP = 12;
// Collapsed stacks show the front toast plus this many peeking behind it.
const VISIBLE = 3;
const CLOSE =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';
const TYPE_CLASSES = ["toast-success", "toast-error", "toast-warning", "toast-info", "toast-loading"];

interface ToastEntry {
  id: string;
  element: HTMLElement;
  height: number;
  timer: ReturnType<typeof setTimeout> | null;
  duration: number;
  position: string;
  options: ToastOptions;
}

interface ToastContainer {
  element: HTMLElement;
  toasts: ToastEntry[];
  returnFocus: HTMLElement | null;
  paused: boolean;
}

let toastCounter = 0;

const containers = new Map<string, ToastContainer>();
const byId = new Map<string, ToastEntry>();
// Loading toasts that the user closed. Their result still shows.
const closedLoading = new Map<string, ToastOptions>();

// Toasts are not component instances, so they dispatch their lifecycle events
// directly. Not cancelable: creation and dismissal are imperative calls. Inside a
// dialog they bubble from the page, or its listeners would take them for its own.
function emit(el: HTMLElement, type: string) {
  const event = new CustomEvent(`sp-${type}`, { bubbles: true });
  if (el.closest("dialog")) {
    el.dispatchEvent(new CustomEvent(event.type));
    Object.defineProperty(event, "target", { value: el });
    document.body.dispatchEvent(event);
  } else {
    el.dispatchEvent(event);
  }
}

// The topmost open modal dialog. Everything outside it is inert, so the toasts
// live inside it while it is open.
let host: HTMLElement | null = null;
let hostObserver: MutationObserver | undefined;

function place(position: string, container: HTMLElement) {
  const parent = host?.isConnected ? host : document.body;
  if (container.parentElement === parent && container.matches(":popover-open")) return;
  parent.append(container);
  // Moving it closed it, and may have skipped the events that resume the timers.
  container.showPopover();
  resumeTimers(position);
}

// Puts a container back when a dialog left or was re-rendered with it. One that
// went with the page, like Turbo or htmx boost swapping <body>, stays gone.
function recover(position: string): boolean {
  const element = containers.get(position)?.element;
  if (!element || !(element.isConnected || host?.isConnected || element.closest("dialog"))) return false;
  place(position, element);
  return true;
}

export function hostToasts(dialog: HTMLElement | null) {
  host = dialog;
  const recoverAll = () => [...containers.keys()].forEach(recover);
  recoverAll();
  hostObserver?.disconnect();
  if (!host) return;
  hostObserver = new MutationObserver(recoverAll);
  hostObserver.observe(host, { childList: true });
}

function startTimer(t: ToastEntry) {
  if (t.timer) clearTimeout(t.timer);
  const waits = t.duration <= 0 || containers.get(t.position)?.paused;
  t.timer = waits ? null : setTimeout(() => dismiss(t.id), t.duration);
}

function pauseTimers(position: string) {
  const container = containers.get(position);
  if (!container) return;
  container.paused = true;
  container.toasts.forEach(startTimer);
}

function resumeTimers(position: string) {
  const container = containers.get(position);
  if (!container) return;
  container.paused = false;
  container.toasts.filter((t) => !t.timer).forEach(startTimer);
}

function getContainer(position: string) {
  if (recover(position)) return containers.get(position)!;

  const container = document.createElement("ol");
  container.classList.add("toaster", `toaster-${position}`);
  container.setAttribute("data-sp-toast-container", "");
  container.setAttribute("aria-live", "polite");
  container.setAttribute("aria-atomic", "false");
  container.setAttribute("popover", "manual");
  place(position, container);

  // Interacting with the stack expands it (CSS :hover) and pauses every timer.
  for (const type of ["pointerenter", "focusin"]) {
    container.addEventListener(type, () => pauseTimers(position));
  }
  for (const type of ["pointerleave", "focusout"]) {
    container.addEventListener(type, () => resumeTimers(position));
  }
  container.addEventListener("focusin", (e) => {
    const from = e.relatedTarget;
    if (from instanceof Node && container.contains(from)) return;
    containers.get(position)!.returnFocus = from instanceof HTMLElement ? from : null;
  });

  const entry: ToastContainer = { element: container, toasts: [], returnFocus: null, paused: false };
  containers.set(position, entry);

  return entry;
}

function moveFocus(container: ToastContainer, index: number) {
  const rest = [...container.toasts.slice(index), ...container.toasts.slice(0, index).reverse()];
  const next = rest.map((t) => t.element.querySelector<HTMLElement>("button")).find(Boolean);
  const target = next ?? (container.returnFocus?.isConnected ? container.returnFocus : null);
  if (target) target.focus();
  else (document.activeElement as HTMLElement).blur();
}

// Recalculate the stacking variables for all toasts in a container. CSS
// renders the collapsed stack from --index and switches to the expanded
// --offset while the stack is hovered.
function updateOffsets(position: string) {
  const entry = containers.get(position);
  if (!entry) return;

  const lift = position.startsWith("top") ? 1 : -1;
  let offset = 0;

  // Toasts are ordered newest-first (index 0 = newest = closest to edge)
  entry.toasts.forEach((t, i) => {
    t.element.style.setProperty("--offset", `${lift * offset}px`);
    t.element.style.setProperty("--index", `${i}`);
    t.element.style.zIndex = `${entry.toasts.length - i}`;
    t.element.toggleAttribute("data-sp-stacked", i > 0);
    t.element.toggleAttribute("data-sp-stack-overflow", i >= VISIBLE);
    offset += t.height + GAP;
  });

  const front = entry.toasts[0];
  if (front) {
    entry.element.style.setProperty("--front-toast-height", `${front.height}px`);
  }
}

// A toast behind the front one is collapsed to the front's height and scaled
// down; measure the height it takes once the stack expands.
function naturalHeight(el: HTMLElement) {
  el.style.height = "auto";
  const height = el.offsetHeight;
  el.style.removeProperty("height");
  return height;
}

// Render title/description/icon into a toast element. Used by both create and update.
function renderContent(el: HTMLElement, title: string, type: ToastType, description?: string) {
  el.classList.remove(...TYPE_CLASSES);
  if (type !== "default") el.classList.add(`toast-${type}`);

  const content = el.querySelector<HTMLElement>(".toast-content")!;
  const titleEl = content.querySelector<HTMLElement>(".toast-title")!;

  let icon = el.querySelector<HTMLElement>(".toast-icon");
  if (type !== "default") {
    if (!icon) {
      icon = document.createElement("div");
      icon.className = "toast-icon";
      el.prepend(icon);
    }
  } else if (icon) {
    icon.remove();
  }

  titleEl.textContent = title;

  let descEl = content.querySelector<HTMLElement>(".toast-description");
  if (description) {
    if (!descEl) {
      descEl = document.createElement("div");
      descEl.className = "toast-description";
      content.appendChild(descEl);
    }
    descEl.textContent = description;
  } else if (descEl) {
    descEl.remove();
  }
}

function createToastElement(
  id: string,
  title: string,
  type: ToastType,
  options: ToastOptions,
): HTMLElement {
  const el = document.createElement("li");
  el.classList.add("toast");
  el.setAttribute("role", "status");
  el.setAttribute("data-sp-toast-id", id);

  const content = document.createElement("div");
  content.className = "toast-content";
  const titleEl = document.createElement("div");
  titleEl.className = "toast-title";
  content.appendChild(titleEl);
  el.appendChild(content);

  renderContent(el, title, type, options.description);

  if (options.action) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn btn-outline btn-sm toast-action";
    btn.setAttribute("data-sp-toast-action", "");
    btn.textContent = options.action.label;
    btn.addEventListener("click", () => {
      options.action!.onClick();
      dismiss(id);
    });
    el.appendChild(btn);
  }

  if (options.dismissible !== false) addCloseButton(el);

  return el;
}

function show(title: string, type: ToastType, options: ToastOptions, id = `sp-toast-${++toastCounter}`): ToastInstance {
  const position = options.position ?? "bottom-right";
  const duration = options.duration ?? DEFAULT_DURATION;

  const container = getContainer(position);
  const element = createToastElement(id, title, type, options);

  // Append in the base (closed) state so we can measure without flashing.
  container.element.appendChild(element);
  const height = naturalHeight(element);

  // Add to front of list (newest first = closest to edge)
  const entry: ToastEntry = { id, element, height, timer: null, duration, position, options };
  container.toasts.unshift(entry);
  byId.set(id, entry);

  updateOffsets(position);

  // Enter on the next frame so the transition runs from the base state.
  requestAnimationFrame(() => {
    element.classList.add("show");
    emit(element, "show");
    requestAnimationFrame(() => {
      waitForAnimations([element]).then(() => {
        if (!element.classList.contains("show")) return; // dismissed mid-enter
        element.classList.replace("show", "shown");
        emit(element, "shown");
      });
    });
  });

  startTimer(entry);

  return {
    id,
    update: (opts: ToastUpdateOptions) => update(id, opts),
    dismiss: () => dismiss(id),
  };
}

export async function dismiss(id?: string) {
  if (id === undefined) {
    closedLoading.clear();
    await Promise.all([...byId.keys()].map((each) => dismiss(each)));
    return;
  }

  closedLoading.delete(id);
  const entry = byId.get(id);
  if (!entry) return;

  const container = containers.get(entry.position);
  if (!container) return;

  if (entry.timer) clearTimeout(entry.timer);

  const idx = container.toasts.indexOf(entry);
  if (idx !== -1) container.toasts.splice(idx, 1);
  byId.delete(id);

  const active = document.activeElement;
  if (active && entry.element.contains(active) && active.matches(":focus-visible")) {
    moveFocus(container, idx);
  }

  if (container.toasts.length > 0) {
    updateOffsets(entry.position);
  }

  entry.element.classList.remove("show", "shown");
  entry.element.classList.add("hide");
  emit(entry.element, "hide");
  await waitForAnimations([entry.element]);

  emit(entry.element, "hidden");
  entry.element.remove();

  if (container.toasts.length === 0) {
    if (container.element.matches(":popover-open")) {
      container.element.hidePopover();
    }
    container.element.remove();
    if (containers.get(entry.position) === container) containers.delete(entry.position);
  }
}

function addCloseButton(el: HTMLElement) {
  const close = document.createElement("button");
  close.type = "button";
  close.className = "btn btn-ghost btn-sm btn-icon toast-close";
  close.setAttribute("aria-label", "Close");
  close.setAttribute("data-sp-toast-dismiss", "");
  close.innerHTML = CLOSE;
  el.appendChild(close);
}

export function update(id: string, options: ToastUpdateOptions) {
  const entry = byId.get(id);
  const type = options.type ?? "default";
  const closed = closedLoading.get(id);
  if (closed && type !== "loading") {
    closedLoading.delete(id);
    show(options.title, type, { ...closed, description: options.description, duration: options.duration }, id);
  }
  if (!entry) return;

  renderContent(entry.element, options.title, type, options.description);

  entry.height = naturalHeight(entry.element);
  updateOffsets(entry.position);

  entry.duration = options.duration ?? DEFAULT_DURATION;
  startTimer(entry);
}

export function toast(title: string, options: ToastOptions = {}): ToastInstance {
  const type = options.type ?? "default";
  if (type === "loading") {
    options = { ...options, duration: options.duration ?? 0 };
  }
  return show(title, type, options);
}

const sugar = (type: ToastType) => (title: string, options: ToastOptions = {}) =>
  toast(title, { ...options, type });

// Typed in place, as `typeof update` would point at itself in the type file.
toast.update = update as (id: string, options: ToastUpdateOptions) => void;
toast.dismiss = dismiss as (id?: string) => Promise<void>;
toast.promise = <T,>(
  promise: Promise<T>,
  messages: {
    loading: string;
    success: string | ((data: T) => string);
    error: string | ((error: unknown) => string);
  },
): ToastInstance => {
  const instance = toast(messages.loading, { type: "loading" });
  promise.then(
    (data) =>
      instance.update({
        title: typeof messages.success === "function" ? messages.success(data) : messages.success,
        type: "success",
      }),
    (error) =>
      instance.update({
        title: typeof messages.error === "function" ? messages.error(error) : messages.error,
        type: "error",
      }),
  );
  return instance;
};
toast.success = sugar("success");
toast.error = sugar("error");
toast.warning = sugar("warning");
toast.info = sugar("info");
toast.loading = sugar("loading");

// Cached [data-sp-toast] markup re-appears on Back/Forward restores; skip the
// triggers present at load, but process anything inserted afterwards.
let skipFlash =
  typeof performance !== "undefined" &&
  (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined)
    ?.type === "back_forward";

if (skipFlash && typeof document !== "undefined") {
  // Clears on a task after the observer's initial scan.
  const clear = () => setTimeout(() => (skipFlash = false), 0);
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", clear, { once: true });
  } else {
    clear();
  }
}

// Flash trigger: an element carrying a toast as a plain string or JSON config,
// fired on sight. Lets server-rendered redirects queue toasts. Removing the
// attribute rather than the element leaves the element to whatever rendered it.
export const ToastTrigger = define({
  name: "toast-trigger",
  selector: "[data-sp-toast]",

  init(this: SpInstance) {
    if (skipFlash) return;
    const value = this.el.getAttribute("data-sp-toast") ?? "";
    try {
      const { title = "", ...options } = JSON.parse(value);
      toast(title, options);
    } catch {
      toast(value);
    }
    this.el.removeAttribute("data-sp-toast");
  },
});

if (typeof document !== "undefined") {
  document.addEventListener("click", (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>("[data-sp-toast-dismiss]");
    const id = btn?.closest<HTMLElement>("[data-sp-toast-id]")?.getAttribute("data-sp-toast-id");
    const entry = id && byId.get(id);
    if (!entry) return;
    dismiss(id);
    if (entry.element.classList.contains("toast-loading")) closedLoading.set(id, entry.options);
  });
}
