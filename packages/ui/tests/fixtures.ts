import { test as base, expect, type Page } from "@playwright/test";

export { expect, type Page };

export const test = base.extend<{
  tab: (options?: { shift?: boolean }) => Promise<void>;
  failOnPageErrors: void;
}>({
  // Safari only tabs to buttons and links with Option held.
  tab: async ({ page, browserName }, use) => {
    const key = browserName === "webkit" ? "Alt+Tab" : "Tab";
    await use(({ shift = false } = {}) => page.keyboard.press(shift ? `Shift+${key}` : key));
  },
  failOnPageErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await use();
      expect(errors, "uncaught errors on the page").toEqual([]);
    },
    { auto: true },
  ],
});

// Injects markup into the blank page and waits for the observer to start it.
export async function mount(page: Page, html: string) {
  await page.evaluate(async (markup) => {
    document.body.innerHTML = markup;
    await new Promise((r) => requestAnimationFrame(() => r(null)));
  }, html);
}
