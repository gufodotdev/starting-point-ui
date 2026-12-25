// Table of contents: marks the link to the section being read. Each toc-link
// points at a heading by its hash. The current one is the lowest heading scrolled
// past the scroller's scroll-padding-top plus its own scroll-margin-top, so it
// switches where anchor jumps land, whatever order the links are in. Once the
// page can't scroll further, or can't scroll at all, sections too short to reach
// that line still get their turn: the link just followed wins if it's in view,
// else the last one. Scrolling back up forgets the followed link.
// Fires sp-change when the current link moves.

import { define } from "./define";
import type { SpInstance } from "./define";
import { ensureId } from "./utils";

type Entry = { link: HTMLAnchorElement; target: HTMLElement };

// The nearest ancestor that scrolls vertically, or the document's scroller.
function scrollParent(el: HTMLElement): HTMLElement {
  for (let node = el.parentElement; node && node !== document.body; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if (/auto|scroll|overlay/.test(overflowY) && node.scrollHeight > node.clientHeight) return node;
  }
  return document.scrollingElement as HTMLElement;
}

// The heading a hash points at, matched like the browser does: as written, then
// decoded. A bare "%" can't be decoded.
function hashTarget(hash: string): HTMLElement | null {
  const id = hash.slice(1);
  try {
    return document.getElementById(id) ?? document.getElementById(decodeURIComponent(id));
  } catch {
    return null;
  }
}

export const Toc = define({
  name: "toc",
  selector: ".toc",

  init(this: SpInstance) {
    if (this.el.matches("nav") && !this.el.hasAttribute("aria-label") && !this.el.hasAttribute("aria-labelledby")) {
      const title = this.el.querySelector<HTMLElement>(".toc-title");
      if (title) this.el.setAttribute("aria-labelledby", ensureId(title));
      else this.el.setAttribute("aria-label", "Table of contents");
    }

    this._schedule = () => {
      cancelAnimationFrame(this._frame as number);
      this._frame = requestAnimationFrame(() => this._spy());
    };

    // A jump to a link (click, hash change, or a hash on load) holds that link
    // until scrolling settles, so a smooth scroll doesn't walk the highlight
    // through every section on the way. Any input of the user's own lets go.
    this._release = () => {
      clearTimeout(this._holdTimer as number);
      this._holdTimer = setTimeout(() => {
        this._held = "";
        this._schedule();
      }, 150);
    };
    this._hold = (hash: string) => {
      this._followed = hash;
      this._held = hash;
      if (document.readyState === "complete") this._release();
      this._schedule();
    };
    this._interrupt = () => {
      if (!this._held) return;
      this._held = "";
      this._schedule();
    };

    // Scroll doesn't bubble, so capture catches the page and any scrolling
    // container the sections live in.
    this._onScroll = () => {
      if (this._held && document.readyState === "complete") this._release();
      this._schedule();
    };
    document.addEventListener("scroll", this._onScroll, { capture: true, passive: true });
    for (const type of ["wheel", "touchstart", "pointerdown", "keydown"]) {
      document.addEventListener(type, this._interrupt, { capture: true, passive: true });
    }
    this.on(window, "load", () => this._held && this._release());
    this.on(window, "resize", this._schedule);
    this.on(window, "hashchange", () => this._hold(location.hash));
    this.on(this.el, "click", (e) => {
      const link = (e.target as HTMLElement).closest<HTMLAnchorElement>("a.toc-link");
      if (link) this._hold(link.hash);
    });
    if (location.hash) this._hold(location.hash);

    this._resize = new ResizeObserver(this._schedule);
    this._resize.observe(document.body);

    // Frameworks that re-render the list in place (morphing, innerHTML swaps,
    // client re-renders) bring back the server's first active link.
    this._mutations = new MutationObserver(this._schedule);
    this._mutations.observe(this.el, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "href"] });

    this._spy(true);
  },

  destroy(this: SpInstance) {
    document.removeEventListener("scroll", this._onScroll, { capture: true });
    for (const type of ["wheel", "touchstart", "pointerdown", "keydown"]) {
      document.removeEventListener(type, this._interrupt, { capture: true });
    }
    clearTimeout(this._holdTimer as number);
    cancelAnimationFrame(this._frame as number);
    (this._resize as ResizeObserver | undefined)?.disconnect();
    (this._mutations as MutationObserver | undefined)?.disconnect();
  },

  methods: {
    _entries(this: SpInstance): Entry[] {
      const entries: Entry[] = [];
      for (const link of this.el.querySelectorAll<HTMLAnchorElement>("a.toc-link")) {
        const hash = link.hash;
        if (!hash || link.pathname !== location.pathname) continue;
        const target = hashTarget(hash);
        // A heading that isn't displayed, as in a closed tab, has no position.
        if (target?.getClientRects().length) entries.push({ link, target });
      }
      return entries;
    },

    _spy(this: SpInstance, initial = false): void {
      const entries: Entry[] = this._entries();
      if (!entries.length) return;

      const scroller = scrollParent(entries[0].target);
      const isPage = scroller === document.scrollingElement;
      const top = isPage ? 0 : scroller.getBoundingClientRect().top;
      const bottom = isPage ? window.innerHeight : scroller.getBoundingClientRect().bottom;

      if (scroller.scrollTop < (this._lastTop ?? 0) - 1) this._followed = "";
      this._lastTop = scroller.scrollTop;

      const padding = parseFloat(getComputedStyle(scroller).scrollPaddingTop) || 0;
      const positioned = entries
        .map((entry) => ({ entry, offset: entry.target.getBoundingClientRect().top - top }))
        .sort((a, b) => a.offset - b.offset);

      let current = positioned[0].entry;
      for (const { entry, offset } of positioned) {
        const margin = parseFloat(getComputedStyle(entry.target).scrollMarginTop) || 0;
        if (offset <= padding + margin + 1) current = entry;
      }

      const scrollable = scroller.scrollHeight > scroller.clientHeight;
      const atEnd = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1;
      if (atEnd && (scroller.scrollTop > 0 || !scrollable)) {
        const linked = entries.find(({ link }) => link.hash === this._followed);
        const linkedTop = linked?.target.getBoundingClientRect().top ?? -Infinity;
        const inView = linked && linkedTop >= top && linkedTop < bottom;
        if (inView) current = linked;
        else if (scrollable) current = positioned[positioned.length - 1].entry;
      }

      const held = this._held && entries.find(({ link }) => link.hash === this._held);
      if (held) current = held;

      this._mark(current.link, initial);
    },

    _mark(this: SpInstance, link: HTMLAnchorElement, initial: boolean): void {
      const stray = this.el.querySelectorAll(".toc-link.active, .toc-link[aria-current]").length > 1;
      if (link === this._current && link.classList.contains("active") && !stray) return;
      for (const other of this.el.querySelectorAll<HTMLElement>(".toc-link")) {
        if (other === link) continue;
        other.classList.remove("active");
        other.removeAttribute("aria-current");
      }
      link.classList.add("active");
      link.setAttribute("aria-current", "true");
      const moved = link.hash !== (this._current as HTMLAnchorElement | undefined)?.hash;
      this._current = link;
      this._reveal(link);
      if (!initial && moved) this.emit("change", { link });
    },

    // Keeps the current link in view when the table of contents scrolls on
    // its own, without moving what the reader is scrolling.
    _reveal(this: SpInstance, link: HTMLAnchorElement): void {
      const box = scrollParent(link);
      if (box.contains(hashTarget(link.hash))) return;
      const linkRect = link.getBoundingClientRect();
      const boxRect = box.getBoundingClientRect();
      if (linkRect.top < boxRect.top) box.scrollTop -= boxRect.top - linkRect.top;
      else if (linkRect.bottom > boxRect.bottom) box.scrollTop += linkRect.bottom - boxRect.bottom;
    },
  },
});
