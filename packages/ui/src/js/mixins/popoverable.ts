// Non-modal mechanism: top-layer membership via the native Popover API (manual
// mode). Provides the _mount/_unmount/_isMounted seam; _mount also positions.

import type { Mixin, SpInstance } from "../define";
import { restoreFocus } from "../utils";

export const Popoverable: Mixin = {
  init(this: SpInstance) {
    (this.el as HTMLElement & { popover: string }).popover = "manual";
  },

  methods: {
    _isMounted(this: SpInstance): boolean {
      return this.el.matches(":popover-open");
    },
    _mount(this: SpInstance): void {
      // Reopening mid-hide finds the popover still open; showPopover would throw.
      if (!this._isMounted()) {
        (this.el as HTMLElement & { showPopover(): void }).showPopover();
      }
      this._position?.();
    },
    _unmount(this: SpInstance): void {
      if (this.el.contains(document.activeElement)) restoreFocus(this.el, this.trigger);
      (this.el as HTMLElement & { hidePopover(): void }).hidePopover();
    },
  },
};
