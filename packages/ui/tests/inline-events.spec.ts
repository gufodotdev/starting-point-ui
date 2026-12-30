import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test, expect, type Page } from "@playwright/test";

// data-sp-on-<event> expressions run when the matching sp-<event> bubbles
// through the element. Real components drive the happy paths; manual
// dispatches drive the delegation edge cases.

test.beforeEach(async ({ page }) => {
  await page.goto("/index.html");
});

async function mount(page: Page, html: string) {
  await page.evaluate(async (markup) => {
    document.body.innerHTML = markup;
    await new Promise((r) => requestAnimationFrame(() => r(null)));
  }, html);
}

const log = (page: Page) =>
  page.evaluate(() => (window as never as { _log?: unknown[] })._log ?? []);

const dispatch = (page: Page, selector: string, type: string) =>
  page.evaluate(
    ([sel, name]) => {
      document.querySelector(sel)?.dispatchEvent(
        new CustomEvent(name, { bubbles: true, cancelable: true, detail: { value: "x" } }),
      );
    },
    [selector, type],
  );

const DIALOG = `
  <button id="trigger" class="btn">Open</button>
  <dialog class="dialog" data-sp-toggle="#trigger"
    data-sp-on-shown="(window._log ??= []).push('shown')"
    data-sp-on-hidden="(window._log ??= []).push('hidden')">
    <h2 class="dialog-title">Title</h2>
    <button id="dismiss" data-sp-dismiss>Close</button>
  </dialog>`;

const COMMAND = `
  <div id="wrapper">
    <div class="command" id="cmd"
      data-sp-on-select="(window._log ??= []).push(event.detail.value, el.id)">
      <div class="input-group"><input class="input" /></div>
      <div class="command-list">
        <button class="command-item" id="calendar">Calendar</button>
      </div>
    </div>
  </div>`;

test("runs when a component fires the event", async ({ page }) => {
  await mount(page, DIALOG);
  await page.click("#trigger");
  await expect.poll(() => log(page)).toEqual(["shown"]);
});

test("runs for an input OTP's complete event", async ({ page }) => {
  await mount(
    page,
    `<label class="input-otp" data-sp-on-complete="(window._log ??= []).push(event.detail.value)">
      <span></span><span></span>
      <input id="code" maxlength="2" aria-label="Code" />
    </label>`,
  );
  await page.focus("#code");
  await page.keyboard.type("12");
  await expect.poll(() => log(page)).toEqual(["12"]);
});

test("runs for a resizable's resize events", async ({ page }) => {
  await mount(
    page,
    `<div id="group" data-sp-on-resize="(window._log ??= []).push('resize')"
      data-sp-on-resized="(window._log ??= []).push('resized')"></div>`,
  );
  await dispatch(page, "#group", "sp-resize");
  await dispatch(page, "#group", "sp-resized");
  await expect.poll(() => log(page)).toEqual(["resize", "resized"]);
});

test("multiple attributes on one element each fire for their event", async ({ page }) => {
  await mount(page, DIALOG);
  await page.click("#trigger");
  await expect.poll(() => log(page)).toEqual(["shown"]);
  await page.click("#dismiss");
  await expect.poll(() => log(page)).toEqual(["shown", "hidden"]);
});

test("exposes event and el to the expression", async ({ page }) => {
  await mount(page, COMMAND);
  await page.click("#calendar");
  expect(await log(page)).toEqual(["Calendar", "cmd"]);
});

test("an ancestor catches events bubbling from components inside it", async ({ page }) => {
  await mount(
    page,
    COMMAND.replace(
      '<div id="wrapper">',
      `<div id="wrapper" data-sp-on-select="(window._log ??= []).push('outer:' + event.detail.value)">`,
    ),
  );
  await page.click("#calendar");
  expect(await log(page)).toEqual(["Calendar", "cmd", "outer:Calendar"]);
});

test("preventDefault cancels a cancelable lifecycle event", async ({ page }) => {
  await mount(
    page,
    DIALOG.replace(
      'data-sp-on-shown',
      `data-sp-on-beforehide="event.preventDefault(); (window._log ??= []).push('blocked')"
       data-sp-on-shown`,
    ),
  );
  await page.click("#trigger");
  await expect.poll(() => log(page)).toEqual(["shown"]);
  await page.click("#dismiss");
  await expect.poll(() => log(page)).toEqual(["shown", "blocked"]);
  await expect(page.locator("dialog.dialog")).toHaveClass(/shown/);
});

test("stopPropagation in an inner handler stops outer handlers", async ({ page }) => {
  await mount(
    page,
    `<div id="outer" data-sp-on-select="(window._log ??= []).push('outer')">
      <div id="inner" data-sp-on-select="(window._log ??= []).push('inner'); event.stopPropagation()">
        <button id="source">Fire</button>
      </div>
    </div>`,
  );
  await dispatch(page, "#source", "sp-select");
  expect(await log(page)).toEqual(["inner"]);
});

test("a throwing handler does not stop handlers above it", async ({ page }) => {
  await mount(
    page,
    `<div id="outer" data-sp-on-select="(window._log ??= []).push('outer')">
      <div id="inner" data-sp-on-select="null.boom">
        <button id="source">Fire</button>
      </div>
    </div>`,
  );
  await dispatch(page, "#source", "sp-select");
  expect(await log(page)).toEqual(["outer"]);
});

test("an unparsable expression is inert and does not affect others", async ({ page }) => {
  await mount(
    page,
    `<div id="outer" data-sp-on-select="(window._log ??= []).push('outer')">
      <div id="inner" data-sp-on-select="this is ( not js">
        <button id="source">Fire</button>
      </div>
    </div>`,
  );
  await dispatch(page, "#source", "sp-select");
  expect(await log(page)).toEqual(["outer"]);
});

test("only the matching event runs the expression", async ({ page }) => {
  await mount(
    page,
    `<div id="el" data-sp-on-hidden="(window._log ??= []).push('nope')">
      <button id="source">Fire</button>
    </div>`,
  );
  await dispatch(page, "#source", "sp-shown");
  await dispatch(page, "#source", "sp-select");
  expect(await log(page)).toEqual([]);
});

test("multi-line statement bodies with locals and control flow work", async ({ page }) => {
  await mount(
    page,
    `<div id="el" data-sp-on-select="
        const count = (Number(el.dataset.count) || 0) + 1;
        el.dataset.count = count;
        if (count > 2) {
          (window._log ??= []).push('capped at ' + count);
          return;
        }
        (window._log ??= []).push(count);
      ">
      <button id="source">Fire</button>
    </div>`,
  );
  for (let i = 0; i < 4; i++) await dispatch(page, "#source", "sp-select");
  expect(await log(page)).toEqual([1, 2, "capped at 3", "capped at 4"]);
});

test("markup added after load works without any wiring", async ({ page }) => {
  await mount(page, `<div id="host"></div>`);
  await page.evaluate(() => {
    const el = document.createElement("div");
    el.setAttribute("data-sp-on-select", "(window._log ??= []).push('late')");
    el.innerHTML = `<button id="source">Fire</button>`;
    document.querySelector("#host")?.append(el);
  });
  await dispatch(page, "#source", "sp-select");
  expect(await log(page)).toEqual(["late"]);
});

test("knows every event that the components emit", async () => {
  const dir = path.join(import.meta.dirname, "../src/js");
  const files = readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith(".ts"));
  const source = files.map((file) => readFileSync(path.join(dir, file), "utf8")).join("\n");
  const emitted = [...source.matchAll(/\bemit\(([^,)]*)/g)].flatMap(([, name]) => name.match(/(?<=")[a-z]+(?=")/g) ?? []);
  const list = readFileSync(path.join(dir, "inline-events.ts"), "utf8").match(/EVENTS = \[([^\]]*)/)![1];
  expect(new Set(list.match(/[a-z]+/g))).toEqual(new Set(emitted));
});
