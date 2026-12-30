// Copy button of a code block. Copies the code that is showing, without line
// numbers, diff markers and removed lines, or the text in data-sp-value. Fires sp-copy.

import { define } from "./define";
import type { SpInstance } from "./define";

const COPIED_MS = 2000;

export const CodeBlock = define({
  name: "codeBlock",
  selector: ".code-block",

  init(this: SpInstance) {
    this.on(this.el, "click", (e) => {
      if ((e.target as Element).closest(".code-block-copy")) this.copy();
    });
  },

  destroy(this: SpInstance) {
    this._settle?.();
  },

  methods: {
    // Options are read when needed, as frameworks can write them after the start.
    text(this: SpInstance): string {
      const value = this.el.getAttribute("data-sp-value");
      if (value !== null) return value;
      const blocks = [...this.el.querySelectorAll<HTMLElement>(".code-block-content")];
      const block = blocks.find((el) => el.getClientRects().length) ?? blocks[0];
      if (!block) return "";
      const lines = [...block.querySelectorAll(".code-block-line")];
      if (!lines.length) return (block.textContent ?? "").replace(/\n$/, "");
      return lines
        .filter((line) => !line.matches(".code-block-line-removed"))
        .map((line) => (line.textContent ?? "").replace(/\n$/, ""))
        .join("\n");
    },

    async copy(this: SpInstance): Promise<void> {
      const value = this.text();
      if (!value) return;
      try {
        await navigator.clipboard.writeText(value);
      } catch {
        return;
      }
      if (!this.el.isConnected) return;
      this._confirm();
      this.emit("copy", { value });
    },

    _confirm(this: SpInstance): void {
      this._settle?.();
      const buttons = [...this.el.querySelectorAll(".code-block-copy")];
      buttons.forEach((button) => button.classList.add("copied"));

      const status = document.createElement("span");
      status.className = "sr-only";
      status.setAttribute("role", "status");
      status.setAttribute("data-sp-clone", "");
      this.el.append(status);
      // Screen readers skip text that arrives together with its region.
      const announce = setTimeout(() => (status.textContent = this.el.getAttribute("data-sp-copied-label") ?? "Copied"), 200);

      const reset = setTimeout(() => this._settle(), COPIED_MS);
      this._settle = () => {
        clearTimeout(announce);
        clearTimeout(reset);
        buttons.forEach((button) => button.classList.remove("copied"));
        status.remove();
        this._settle = undefined;
      };
    },
  },
});
