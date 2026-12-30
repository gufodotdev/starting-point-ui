// Message scroller: a conversation viewport that follows new messages at the
// live edge, keeps the reader's place when history loads in, and pins newly
// appended turns to the top; state changes fire sp-change.

import { define } from "./define";
import type { SpInstance } from "./define";
import { isOn } from "./utils";

const EPSILON = 0.5;
const AUTOSCROLL_CLEAR_MS = 180;
const LEAVE_MS = 250;
const EXPAND_MS = 1000;
const INTENT_KEYS = new Set([
  "ArrowDown",
  "ArrowUp",
  "End",
  "Home",
  "PageDown",
  "PageUp",
  " ",
]);

const DOWN_KEYS = new Set(["ArrowDown", "End", "PageDown", " "]);

// Rows that are or hold a message, or every row when none is marked as one.
const messages = (rows: HTMLElement[]) => {
  const marked = rows.filter((row) => row.matches(".message-scroller-item") || row.querySelector(".message-scroller-item"));
  return marked.length ? marked : rows;
};

type ScrollToOptions = {
  align?: "start" | "center" | "end" | "nearest";
  behavior?: ScrollBehavior;
  scrollMargin?: number;
};

export const MessageScroller = define({
  name: "message-scroller",
  selector: ".message-scroller",

  props: {
    autoScroll: Boolean,
    position: String,
    edgeThreshold: { type: Number, default: 8 },
    margin: { type: Number, default: 0 },
    peek: { type: Number, default: 64 },
    preservePrepend: { type: Boolean, default: true },
  },

  init(this: SpInstance) {
    const [viewport, content] = this._parts();
    if (!viewport || !content) return;
    this._viewport = viewport;
    this._content = content;

    if (!viewport.hasAttribute("role")) viewport.setAttribute("role", "region");
    if (!viewport.hasAttribute("aria-label")) {
      viewport.setAttribute("aria-label", "Messages");
    }
    if (!viewport.hasAttribute("tabindex")) viewport.tabIndex = 0;
    if (!content.hasAttribute("role")) content.setAttribute("role", "log");
    if (!content.hasAttribute("aria-relevant")) {
      content.setAttribute("aria-relevant", "additions");
    }

    // A copy, like a page cache snapshot, still holds the spacer of the first.
    content.querySelector(":scope > [data-sp-clone]")?.remove();
    const spacer = document.createElement("div");
    spacer.setAttribute("data-sp-clone", "");
    spacer.setAttribute("aria-hidden", "true");
    spacer.hidden = true;
    content.append(spacer);
    this._spacer = spacer;

    this._mode = this.config.autoScroll ? "following" : "free";
    this._lastTop = 0;
    this._leaving = { until: 0, top: 0, mode: this._mode, turn: null };
    this._opened = null;
    this._movedAt = -Infinity;
    this._autoscrolling = false;
    this._spacerHeight = 0;
    this._known = [];
    this._turn = null;
    this._spacerItem = null;
    this._pin = { target: 0, offset: 0, height: 0 };
    this._prependRestore = [];
    this._pendingMessage = null;
    this._positionApplied = false;
    this._handledAnchors = new WeakSet();
    this._visible = new Set();
    this._snapshot = "";

    this.on(this.el, "click", (e) => {
      const button = (this._buttons() as HTMLElement[]).find((b) => e.composedPath().includes(b));
      if (!button) return;
      // The button hides once it's done, which would drop the focus.
      if (button.contains(document.activeElement)) viewport.focus({ preventScroll: true });
      if (button.classList.contains("message-scroller-button-start")) this.scrollToStart({ behavior: "smooth" });
      else this.scrollToEnd({ behavior: "smooth" });
    });

    this.on(viewport, "scroll", () => this._syncAfterScroll());
    let touchY = 0;
    this.on(viewport, "wheel", (e) => this._intent((e as WheelEvent).deltaY >= 0));
    this.on(viewport, "touchstart", (e) => (touchY = (e as TouchEvent).touches[0].clientY));
    this.on(viewport, "touchmove", (e) => this._intent((e as TouchEvent).touches[0].clientY <= touchY));
    this.on(viewport, "pointerdown", (e) => {
      if (e.target === viewport) this._movedAt = performance.now();
    });
    this.on(viewport, "keydown", (e) => {
      const { key, shiftKey, defaultPrevented } = e as KeyboardEvent;
      if (key === "Tab") this._movedAt = performance.now();
      if (!defaultPrevented && INTENT_KEYS.has(key)) this._intent(DOWN_KEYS.has(key) && !shiftKey);
    });

    // What the reader opens stays where it is, instead of moving up as the
    // scroller follows the end. Closed again, the scroller goes on as before.
    const stillOpened = () =>
      this._opened && this._mode === "free" && Math.abs(viewport.scrollTop - this._opened.top) <= EPSILON ? this._opened : null;
    this.on(content, "sp-expand", (e) => {
      const panel = e.target as HTMLElement;
      if (!(e as CustomEvent).detail?.trigger || panel.scrollHeight <= this._spacerHeight) return;
      const opened = stillOpened() ?? { panels: new Set(), top: viewport.scrollTop, mode: this._mode, turn: this._turn };
      opened.panels.add(panel);
      this._intent(false, EXPAND_MS);
      this._opened = opened;
    });
    this.on(content, "sp-collapsed", (e) => {
      const opened = stillOpened();
      if (!opened?.panels.delete(e.target) || opened.panels.size) return;
      this._opened = null;
      this._resume(opened);
    });

    const resizeObserver = new ResizeObserver(() => {
      cancelAnimationFrame(this._resizeFrame as number);
      if (!this._positionApplied || (this._mode === "following" && this.config.autoScroll)) {
        this._handleResize();
        return;
      }
      this._resizeFrame = requestAnimationFrame(() => this._handleResize());
    });
    resizeObserver.observe(viewport);
    resizeObserver.observe(content);
    this._resizeObserver = resizeObserver;

    // Frameworks append new messages after the spacer, which belongs last.
    // Moving it back observes the change again.
    const mutationObserver = new MutationObserver(() => {
      if (content.lastElementChild !== spacer) content.append(spacer);
      else this._handleContentChange();
    });
    mutationObserver.observe(content, { childList: true });
    this._mutationObserver = mutationObserver;

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const id = (entry.target as HTMLElement).id;
          if (!id) continue;
          if (entry.isIntersecting) (this._visible as Set<string>).add(id);
          else (this._visible as Set<string>).delete(id);
        }
        this._scheduleCommit();
      },
      {
        root: viewport,
        rootMargin: `${-((this.config.margin as number) + (this.config.peek as number))}px 0px 0px 0px`,
        threshold: [0, 0.01, 0.5, 1],
      },
    );
    this._io = io;

    this._handleContentChange();
  },

  destroy(this: SpInstance) {
    (this._resizeObserver as ResizeObserver | undefined)?.disconnect();
    (this._mutationObserver as MutationObserver | undefined)?.disconnect();
    (this._io as IntersectionObserver | undefined)?.disconnect();
    cancelAnimationFrame(this._commitFrame as number);
    cancelAnimationFrame(this._resizeFrame as number);
    clearTimeout(this._autoscrollTimer as number);
    clearTimeout(this._leaveTimer as number);
    (this._spacer as HTMLElement | undefined)?.remove();
  },

  methods: {
    _parts(this: SpInstance): Array<HTMLElement | null> {
      return [
        this.el.querySelector<HTMLElement>(".message-scroller-viewport"),
        this.el.querySelector<HTMLElement>(".message-scroller-content"),
      ];
    },

    _buttons(this: SpInstance): HTMLElement[] {
      return [...this.el.querySelectorAll<HTMLElement>(".message-scroller-button")].filter(
        (button) => button.closest(".message-scroller") === this.el,
      );
    },

    // A button can arrive later than the messages.
    _contentChanged(this: SpInstance): void {
      const edges = this.el.getAttribute("data-sp-scrollable") ?? "";
      for (const button of this._buttons() as HTMLElement[]) {
        button.classList.toggle("active", edges.includes(button.classList.contains("message-scroller-button-start") ? "start" : "end"));
      }
    },

    _items(this: SpInstance): HTMLElement[] {
      const content = this._content as HTMLElement | undefined;
      if (!content) return [];
      return [...content.children].filter(
        (child): child is HTMLElement =>
          child instanceof HTMLElement && child !== this._spacer,
      );
    },

    _observeItems(this: SpInstance): void {
      const io = this._io as IntersectionObserver;
      io.disconnect();
      (this._visible as Set<string>).clear();
      const items: HTMLElement[] = this._items();
      items.forEach((item) => io.observe(item));
    },

    // Content height measured to the last item, so the spacer never counts
    // toward the scrollable range.
    _realHeight(this: SpInstance): number {
      const viewport = this._viewport as HTMLElement;
      const styles = getComputedStyle(viewport);
      const padStart = parseFloat(styles.paddingBlockStart) || 0;
      const padEnd = parseFloat(styles.paddingBlockEnd) || 0;
      let height = padStart + padEnd;
      const items: HTMLElement[] = this._items();
      for (const item of items) {
        const place = this._place(item);
        height = Math.max(height, place.top + place.height + padEnd);
      }
      return height;
    },

    // An item's place in the scrolled content. Rects scale with a dialog that
    // zooms in, scroll positions don't.
    _place(this: SpInstance, item: HTMLElement): { top: number; height: number } {
      const viewport = this._viewport as HTMLElement;
      const box = viewport.getBoundingClientRect();
      const rect = item.getBoundingClientRect();
      const content = this._content as HTMLElement;
      const scale = content.getBoundingClientRect().height / content.offsetHeight || 1;
      return {
        top: (rect.top - box.top) / scale + viewport.scrollTop,
        height: rect.height / scale,
      };
    },

    _scrollable(this: SpInstance): { start: boolean; end: boolean } {
      const viewport = this._viewport as HTMLElement;
      const threshold = this.config.edgeThreshold as number;
      return {
        start: viewport.scrollTop > threshold,
        end:
          this._realHeight() - viewport.scrollTop - viewport.clientHeight >
          threshold,
      };
    },

    _currentAnchorId(this: SpInstance): string | null {
      const viewport = this._viewport as HTMLElement;
      const limit =
        viewport.getBoundingClientRect().top +
        (this.config.margin as number) +
        (this.config.peek as number) +
        EPSILON;
      let current: string | null = null;
      for (const item of this._items()) {
        if (!isOn(item, "data-sp-anchor") || !item.id) continue;
        if (item.getBoundingClientRect().top <= limit) current = item.id;
      }
      return current;
    },

    _syncMode(this: SpInstance, scrollable: { end: boolean }): void {
      const viewport = this._viewport as HTMLElement;
      const { until, top } = this._leaving as { until: number; top: number };
      const leaving = performance.now() < until && Math.abs(viewport.scrollTop - top) <= EPSILON;
      const goingUp = viewport.scrollTop < (this._lastTop as number) - EPSILON;
      this._lastTop = viewport.scrollTop;
      if (
        this.config.autoScroll &&
        !scrollable.end &&
        !leaving &&
        this._mode !== "settling" &&
        this._mode !== "anchored"
      ) {
        this._mode = "following";
      } else if (
        this._mode === "following" &&
        scrollable.end &&
        goingUp &&
        !this._autoscrolling
      ) {
        this._mode = "free";
      }
    },

    _commit(this: SpInstance): void {
      const viewport = this._viewport as HTMLElement;
      const scrollable = this._scrollable();
      this._syncMode(scrollable);
      const committed =
        this._mode === "following" ? { ...scrollable, end: false } : scrollable;
      const value = [committed.start && "start", committed.end && "end"]
        .filter(Boolean)
        .join(" ");
      for (const target of [this.el, viewport]) {
        if (value) target.setAttribute("data-sp-scrollable", value);
        else target.removeAttribute("data-sp-scrollable");
        target.toggleAttribute(
          "data-sp-autoscrolling",
          this._autoscrolling as boolean,
        );
      }
      this._contentChanged();
      const currentAnchorId = this._currentAnchorId();
      const visible = this._visible as Set<string>;
      const allItems: HTMLElement[] = this._items();
      const visibleMessageIds = allItems
        .map((item) => item.id)
        .filter((id) => id && visible.has(id));
      const snapshot = JSON.stringify([
        committed,
        currentAnchorId,
        visibleMessageIds,
      ]);
      if (snapshot !== this._snapshot) {
        this._snapshot = snapshot;
        this.emit("change", {
          scrollable: committed,
          currentAnchorId,
          visibleMessageIds,
        });
      }
    },

    _scheduleCommit(this: SpInstance): void {
      cancelAnimationFrame(this._commitFrame as number);
      this._commitFrame = requestAnimationFrame(() => this._commit());
    },

    // The reader takes over, unless they scroll down while following, or on a pinned
    // turn with nothing below: no scroll event may come after it to resume the following.
    _intent(this: SpInstance, down: boolean, pause = LEAVE_MS): void {
      if (down && (this._mode === "following" || (this._mode === "anchored" && !this._scrollable().end))) return;
      // Safari scrolls a frame after the event, while the end is still in view.
      const top = (this._viewport as HTMLElement).scrollTop;
      const last = this._leaving;
      const { mode, turn } = performance.now() < last.until && Math.abs(top - last.top) <= EPSILON ? last : { mode: this._mode, turn: this._turn };
      this._leaving = { until: down ? 0 : performance.now() + pause, top, mode, turn };
      this._opened = null;
      clearTimeout(this._leaveTimer as number);
      if (!down) this._leaveTimer = window.setTimeout(() => this._stay(), pause);
      if (
        this._mode === "following" ||
        this._mode === "anchored" ||
        this._mode === "settling"
      ) {
        this._turn = null;
        this._mode = "free";
      }
    },

    // Goes on as before when nothing moved, like after a wheel over a code block
    // that scrolls itself.
    _stay(this: SpInstance): void {
      const moved = Math.abs((this._viewport as HTMLElement).scrollTop - this._leaving.top) > EPSILON;
      if (this._mode !== "free" || this._opened || moved) this._commit();
      else this._resume(this._leaving);
    },

    _resume(this: SpInstance, { mode, turn }: { mode: string; turn: HTMLElement | null }): void {
      this._mode = mode;
      this._turn = turn;
      this._handleResize();
    },

    _setAutoscrolling(this: SpInstance, active: boolean): void {
      clearTimeout(this._autoscrollTimer as number);
      if (this._autoscrolling !== active) {
        this._autoscrolling = active;
        this._commit();
      }
      if (active) {
        this._autoscrollTimer = window.setTimeout(() => {
          this._autoscrolling = false;
          this._commit();
        }, AUTOSCROLL_CLEAR_MS);
      }
    },

    _setSpacer(this: SpInstance, height: number): void {
      const spacer = this._spacer as HTMLElement;
      const next = Math.max(0, Math.ceil(height));
      if (this._spacerHeight === next) return;
      this._spacerHeight = next;
      spacer.hidden = next === 0;
      spacer.style.height = `${next}px`;
      const content = this._content as HTMLElement;
      const styles = getComputedStyle(content);
      const gap =
        parseFloat(styles.rowGap === "normal" ? styles.gap : styles.rowGap) || 0;
      spacer.style.marginTop = next > 0 ? `${-gap}px` : "";
    },

    _scrollTo(
      this: SpInstance,
      top: number,
      behavior: ScrollBehavior,
      autoscrolling = false,
    ): void {
      const viewport = this._viewport as HTMLElement;
      const target = Math.max(0, top);
      if (Math.abs(viewport.scrollTop - target) <= EPSILON) {
        viewport.scrollTop = target;
        this._commit();
        return;
      }
      if (autoscrolling && behavior === "smooth") this._setAutoscrolling(true);
      viewport.scrollTo({ top: target, behavior });
      this._scheduleCommit();
    },

    _maxScroll(this: SpInstance): number {
      const viewport = this._viewport as HTMLElement;
      return Math.max(0, viewport.scrollHeight - viewport.clientHeight);
    },

    scrollToStart(this: SpInstance, options: ScrollToOptions = {}): boolean {
      if (!this._viewport) return false;
      this._setSpacer(0);
      this._turn = null;
      this._mode = "free";
      this._scrollTo(0, options.behavior ?? "auto");
      return true;
    },

    scrollToEnd(this: SpInstance, options: ScrollToOptions = {}): boolean {
      if (!this._viewport) return false;
      this._setSpacer(0);
      this._turn = null;
      this._mode = this.config.autoScroll ? "following" : "free";
      this._scrollTo(this._maxScroll(), options.behavior ?? "auto", true);
      return true;
    },

    _followEnd(this: SpInstance): void {
      this.scrollToEnd(this._autoscrolling ? { behavior: "smooth" } : {});
    },

    _alignTarget(
      this: SpInstance,
      element: HTMLElement,
      align: string,
      margin: number,
    ): number {
      const viewport = this._viewport as HTMLElement;
      const styles = getComputedStyle(viewport);
      const padStart = parseFloat(styles.paddingBlockStart) || 0;
      const padEnd = parseFloat(styles.paddingBlockEnd) || 0;
      const { top, height } = this._place(element);
      if (align === "center") {
        const space = Math.max(0, viewport.clientHeight - padStart - padEnd);
        return top - padStart - (space - height) / 2 - margin;
      }
      if (align === "end") {
        return top - viewport.clientHeight + height + padEnd + margin;
      }
      if (align === "nearest") {
        const bottom = top + height;
        const viewStart = viewport.scrollTop + padStart;
        const viewEnd = viewport.scrollTop + viewport.clientHeight - padEnd;
        if (top >= viewStart && bottom <= viewEnd) return viewport.scrollTop;
        if (top < viewStart) return top - padStart - margin;
        return bottom - viewport.clientHeight + padEnd + margin;
      }
      return top - padStart - margin;
    },

    _scrollToElement(
      this: SpInstance,
      element: HTMLElement,
      options: ScrollToOptions = {},
      keepPreviousPeek = false,
    ): boolean {
      const viewport = this._viewport as HTMLElement;
      const content = this._content as HTMLElement;
      if (!viewport || !content || !content.contains(element)) return false;
      const margin =
        (options.scrollMargin ?? (this.config.margin as number)) +
        (keepPreviousPeek ? (this.config.peek as number) : 0);
      const target = this._alignTarget(
        element,
        options.align ?? "start",
        margin,
      );
      this._setSpacer(target + viewport.clientHeight - this._realHeight());
      this._spacerItem = element;
      this._rememberPlaces([element]);
      this._mode = keepPreviousPeek ? "anchored" : "settling";
      this._turn = keepPreviousPeek ? element : null;
      if (viewport.clientHeight) this._positionApplied = true;
      this._scrollTo(target, options.behavior ?? "auto");
      this._pin = this._measurePin();
      return true;
    },

    scrollToMessage(
      this: SpInstance,
      id: string,
      options: ScrollToOptions = {},
    ): boolean {
      const content = this._content as HTMLElement | undefined;
      if (!content) return false;
      const items: HTMLElement[] = this._items();
      const element = items.find((item) => item.id === id);
      if (element) {
        this._positionApplied = true;
        return this._scrollToElement(element, options);
      }
      if (!this._known.length) {
        this._pendingMessage = { id, options };
        this._positionApplied = true;
        return true;
      }
      return false;
    },

    _flushPendingMessage(this: SpInstance): boolean {
      const pending = this._pendingMessage as {
        id: string;
        options: ScrollToOptions;
      } | null;
      if (!pending) return false;
      const items: HTMLElement[] = this._items();
      const element = items.find((item) => item.id === pending.id);
      if (!element || !this._scrollToElement(element, pending.options)) {
        return false;
      }
      this._pendingMessage = null;
      return true;
    },

    _rememberPlaces(this: SpInstance, elements: HTMLElement[]): void {
      const top = (this._viewport as HTMLElement).getBoundingClientRect().top;
      this._prependRestore = elements.map((element) => ({ element, viewportTop: element.getBoundingClientRect().top - top }));
    },

    // Every message in view, as the first can be a placeholder that is replaced
    // along with the messages it loads.
    _refreshPrependRestore(this: SpInstance): void {
      const box = (this._viewport as HTMLElement).getBoundingClientRect();
      const visible: HTMLElement[] = [];
      for (const item of messages(this._items())) {
        const rect = item.getBoundingClientRect();
        if (rect.top >= box.bottom) break;
        if (rect.bottom > box.top) visible.push(item);
      }
      this._rememberPlaces(visible);
    },

    _restoreAfterPrepend(this: SpInstance): boolean {
      const places = this._prependRestore as Array<{ element: HTMLElement; viewportTop: number }>;
      const restore = places.find(({ element }) => element.isConnected);
      const viewport = this._viewport as HTMLElement;
      if (!restore) return false;
      const delta =
        restore.element.getBoundingClientRect().top -
        viewport.getBoundingClientRect().top -
        restore.viewportTop;
      if (Math.abs(delta) <= EPSILON) return false;
      viewport.scrollTop += delta;
      restore.viewportTop =
        restore.element.getBoundingClientRect().top -
        viewport.getBoundingClientRect().top;
      this._scheduleCommit();
      return true;
    },

    _applyInitialPosition(this: SpInstance): boolean {
      const position = (this.config.position as string) || "end";
      const all: HTMLElement[] = this._items();
      if (this._positionApplied || all.length === 0) return false;
      // Hidden, in a closed dialog or tab: there is nothing to scroll yet.
      if (!(this._viewport as HTMLElement).clientHeight) return false;
      if (this._mode === "anchored" && this._turn?.isConnected) return false;
      let applied: boolean;
      if (position === "last-anchor") {
        const anchors = all.filter((item) =>
          isOn(item, "data-sp-anchor"),
        );
        const last = anchors[anchors.length - 1];
        if (!last) {
          applied = this.scrollToEnd();
        } else {
          const viewport = this._viewport as HTMLElement;
          const below =
            this._realHeight() - this._alignTarget(last, "start", 0);
          applied =
            below <= viewport.clientHeight
              ? this.scrollToEnd()
              : this._scrollToElement(last, { align: "start" }, true);
        }
      } else if (position === "start") {
        applied = this.scrollToStart();
      } else {
        applied = this.scrollToEnd();
      }
      if (applied) this._positionApplied = true;
      return applied;
    },

    _handleContentChange(this: SpInstance): void {
      const items: HTMLElement[] = this._items();
      const known = this._known as HTMLElement[];
      const handled = this._handledAnchors as WeakSet<HTMLElement>;
      this._known = items;
      this._observeItems();
      if (!items.length) this._positionApplied = false;

      const settle = (): void => {
        if (this._flushPendingMessage()) return;
        if (!known.length) {
          if (this._applyInitialPosition()) return;
          if (items.length > 0 && this.config.autoScroll) {
            this.scrollToEnd();
            return;
          }
          this._commit();
          return;
        }
        const before = messages(known);
        const kept = before.findIndex((item) => item.isConnected);
        if (this.config.preservePrepend && kept >= 0 && messages(items).indexOf(before[kept]) > kept) {
          this._dropSpacerOf(items);
          this._restoreAfterPrepend();
          return;
        }
        const ids = new Set(known.map((item) => item.id).filter(Boolean));
        const fresh = items.filter(
          (item) => isOn(item, "data-sp-anchor") && !handled.has(item) && !ids.has(item.id),
        );
        if (fresh.length > 0) {
          if (
            this.config.autoScroll &&
            this._mode === "following" &&
            fresh.length > 1
          ) {
            this._followEnd();
            return;
          }
          // Another conversation opens like the first one did. A single turn in
          // place of an empty state is a new one.
          const replaced = kept < 0 && !items.some((item) => ids.has(item.id));
          if (replaced && (fresh.length > 1 || (ids.size && known.some((item) => handled.has(item))))) {
            this._setSpacer(0);
            this._turn = null;
            this._mode = this.config.autoScroll ? "following" : "free";
            this._positionApplied = false;
            if (!this._applyInitialPosition()) this._commit();
            return;
          }
          this._scrollToElement(fresh[0], { align: "start" }, true);
          return;
        }
        this._dropSpacerOf(items);
        if (this._mode === "following" && this.config.autoScroll) {
          this._followEnd();
          return;
        }
        this._commit();
      };
      settle();
      this._refreshPrependRestore();
      for (const item of items) {
        if (isOn(item, "data-sp-anchor")) handled.add(item);
      }
    },

    // A removed turn takes the room below it along, one that rendered again keeps it.
    _dropSpacerOf(this: SpInstance, items: HTMLElement[]): void {
      const item = this._spacerItem as HTMLElement | null;
      if (!item || item.isConnected) return;
      const again = items.find(({ id }) => id && id === item.id) ?? null;
      const pinned = this._turn === item;
      const hadSpacer = (this._spacerHeight as number) > 0;
      this._spacerItem = again;
      if (pinned) this._turn = again;
      for (const held of [this._opened, this._leaving]) if (held?.turn === item) held.turn = again;
      if (again) return;
      this._setSpacer(0);
      if (pinned) this._mode = hadSpacer && this.config.autoScroll ? "following" : "free";
    },

    _handleResize(this: SpInstance): void {
      if (this._applyInitialPosition()) return;
      if (this._mode === "following" && this.config.autoScroll) {
        this._followEnd();
        return;
      }
      const turn = this._turn as HTMLElement | null;
      if (this._mode === "anchored" && turn?.isConnected) {
        const hadSpacer = (this._spacerHeight as number) > 0;
        this._scrollToElement(turn, { align: "start" }, true);
        if (
          hadSpacer &&
          this._spacerHeight === 0 &&
          this.config.autoScroll
        ) {
          this.scrollToEnd();
        }
        return;
      }
      this._commit();
    },

    // Where the pinned turn wants the viewport, and how far off it is.
    _measurePin(this: SpInstance): { target: number; offset: number; height: number } {
      const turn = this._turn as HTMLElement | null;
      if (!turn) return { target: 0, offset: 0, height: 0 };
      const viewport = this._viewport as HTMLElement;
      const margin = (this.config.margin as number) + (this.config.peek as number);
      const top = Math.max(0, this._alignTarget(turn, "start", margin));
      const target = Math.min(top, this._maxScroll());
      return { target, offset: viewport.scrollTop - target, height: viewport.scrollHeight };
    },

    _syncAfterScroll(this: SpInstance): void {
      // A dragged scrollbar shows only as a scroll away from the pinned turn.
      // When the turn moved or the height is another one, the layout changed and
      // the resize pins it, unless the reader is on the scrollbar or tabs along.
      const last = this._pin as { target: number; offset: number; height: number };
      const pin = (this._pin = this._measurePin());
      const still = Math.abs(pin.target - last.target) <= 1 && (pin.height === last.height || performance.now() - this._movedAt < LEAVE_MS);
      const away = Math.abs(pin.offset) > Math.abs(last.offset) + 1;
      if (this._mode === "anchored" && still && away) this._intent(pin.offset > 0);
      this._scheduleCommit();
      this._refreshPrependRestore();
    },
  },
});
