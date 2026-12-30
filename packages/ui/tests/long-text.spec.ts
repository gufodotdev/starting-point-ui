import { test, expect, mount } from "./fixtures";

// No spaces, and no hyphens as browsers break lines at those.
const LONG = `https://example.com/${"pathwithoutaspace".repeat(14)}`;

for (const [name, html] of [
  ["trace link", `<a class="trace-line" href="#x"><span class="trace-title">${LONG} <span class="sr-only">(opens in a new tab)</span></span></a>`],
  [
    "marker separator with a button",
    `<div class="marker marker-separator"><div class="marker-content inline-flex items-center gap-2">Replaced the cookie session with signed tokens everywhere <button class="btn btn-xs">Restore</button></div></div>`,
  ],
  ["wrapped code block", `<div class="code-block code-block-wrap"><pre class="code-block-content"><code>${LONG}</code></pre></div>`],
  ["attachment", `<div class="attachment"><div class="attachment-content"><span class="attachment-title">${LONG}</span></div></div>`],
  [
    "attachment group in a sent message",
    `<div class="message message-end"><div class="message-content"><div class="attachment-group"><div class="attachment"><div class="attachment-content"><span class="attachment-title">${LONG}</span></div></div></div></div></div>`,
  ],
  [
    "questionnaire",
    `<form class="questionnaire"><fieldset class="questionnaire-item active">
      <legend class="questionnaire-title">${LONG}</legend>
      <p class="questionnaire-description">${LONG}</p>
      <div class="questionnaire-choices"><label class="questionnaire-choice"><input type="radio" class="radio" name="a" />${LONG}</label></div>
    </fieldset></form>`,
  ],
]) {
  test(`${name} stays inside its container`, async ({ page }) => {
    await page.goto("/styled.html");
    await mount(page, `<div id="box" style="width: 300px">${html}</div>`);
    const over = await page.evaluate(() => {
      const box = document.querySelector("#box")!;
      const inner = [box, ...box.querySelectorAll(".code-block-content, fieldset, label")];
      const start = Math.min(...[...box.querySelectorAll("*")].map((el) => el.getBoundingClientRect().left));
      return Math.max(document.documentElement.scrollWidth - innerWidth, box.getBoundingClientRect().left - start, ...inner.map((el) => el.scrollWidth - el.clientWidth));
    });
    expect(over).toBeLessThanOrEqual(0);
  });
}
