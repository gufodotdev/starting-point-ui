import { test, expect, mount, type Page } from "./fixtures";

test.beforeEach(async ({ page }) => {
  await page.goto("/index.html");
  // The harness has no styles, so what the package hides is hidden here.
  await page.addStyleTag({
    content: ".questionnaire-item:not(.active), .questionnaire-item:not(.invalid) .questionnaire-error { display: none }",
  });
});

const choice = (type: string, name: string, value: string, attrs = "") =>
  `<label class="questionnaire-choice"><input type="${type}" name="${name}" value="${value}" ${attrs}> ${value}<span class="questionnaire-choice-shortcut"></span></label>`;

const item = (name: string, body: string, classes = "", attrs = "data-sp-required") => `
  <fieldset id="${name}" class="questionnaire-item ${classes}" ${attrs}>
    <legend class="questionnaire-title">Question ${name}</legend>
    <p class="questionnaire-description">About ${name}</p>
    <div class="questionnaire-choices">${body}</div>
    <p class="questionnaire-error">Choose an answer</p>
  </fieldset>`;

const task = (classes = "active") =>
  item("task", choice("radio", "task", "fix") + choice("radio", "task", "feature") + `<input id="other" name="task" aria-label="Other">`, classes);
const checks = item("checks", choice("checkbox", "checks", "types") + choice("checkbox", "checks", "lint"), "", "");
const when = item("when", choice("radio", "when", "now") + choice("radio", "when", "later"));

const form = (items = task() + checks + when, attrs = "novalidate") => `
  <form id="form" class="questionnaire" ${attrs}>
    <p class="questionnaire-progress">Question <span class="questionnaire-current">1</span> of <span class="questionnaire-total">3</span></p>
    ${items}
    <div class="questionnaire-actions">
      <button type="button" class="questionnaire-previous" hidden>Previous</button>
      <button type="button" class="questionnaire-skip" hidden>Skip</button>
      <button type="button" class="questionnaire-next">Next</button>
      <button type="submit" class="questionnaire-submit" hidden>Submit</button>
    </div>
  </form>`;

async function open(page: Page, html = form()) {
  await mount(page, html);
  await page.evaluate(() => {
    const log: string[] = [];
    const sent: unknown[] = [];
    Object.assign(window, { log, sent });
    const el = document.querySelector<HTMLFormElement>("form")!;
    el.addEventListener("sp-change", (e) => {
      const { item, index, count } = (e as CustomEvent).detail;
      log.push(`${item.id} ${index}/${count}`);
    });
    el.addEventListener("submit", (e) => {
      e.preventDefault();
      sent.push([...new FormData(el)]);
    });
  });
}

const button = (page: Page, name: string) => page.locator(`.questionnaire-${name}`);
const active = (page: Page, id: string) => expect(page.locator(".questionnaire-item.active")).toHaveId(id);
const sent = (page: Page) => page.evaluate(() => (window as any).sent);
const log = (page: Page) => page.evaluate(() => (window as any).log);
const pick = (page: Page, value: string) => page.locator(`[value="${value}"]`).click();

test("goes through the questions and submits the answers", async ({ page }) => {
  await open(page);
  await expect(button(page, "previous")).toBeHidden();
  await expect(button(page, "skip")).toBeHidden();
  await pick(page, "fix");
  await button(page, "next").click();
  await active(page, "checks");
  await expect(page.locator("#checks")).toBeFocused();
  await expect(page.locator(".questionnaire-progress")).toHaveText("Question 2 of 3");
  await expect(button(page, "skip")).toBeVisible();
  await pick(page, "types");
  await pick(page, "lint");
  await button(page, "next").click();
  await expect(button(page, "next")).toBeHidden();
  await expect(button(page, "submit")).toBeVisible();
  await pick(page, "later");
  await button(page, "submit").click();
  expect(await sent(page)).toEqual([[["task", "fix"], ["checks", "types"], ["checks", "lint"], ["when", "later"]]]);
  expect(await log(page)).toEqual(["checks 1/3", "when 2/3"]);
});

test("asks for an answer, and takes the error back once there is one", async ({ page }) => {
  await open(page);
  await button(page, "next").click();
  await active(page, "task");
  await expect(page.getByRole("alert")).toHaveText("Choose an answer");
  await expect(page.locator('[value="fix"]')).toBeFocused();
  await expect(page.locator('[value="fix"]')).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#task")).toHaveAccessibleDescription("About task Choose an answer");
  await pick(page, "feature");
  await expect(page.locator("#task")).not.toHaveClass(/invalid/);
  await expect(page.locator('[value="fix"]')).not.toHaveAttribute("aria-invalid");
  await expect(page.locator("#task")).toHaveAccessibleDescription("About task");
});

test("goes back to the first question without an answer before the app sees the form", async ({ page }) => {
  await open(page);
  await page.evaluate(() => (window as any).sp.questionnaire(document.querySelector("form")).to(2));
  await pick(page, "now");
  await button(page, "submit").click();
  await active(page, "task");
  await expect(page.locator("#task")).toHaveClass(/invalid/);
  expect(await sent(page)).toEqual([]);
});

test("checks a form that is submitted by code", async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    const el = document.querySelector("form")!;
    (window as any).sp.questionnaire(el).to(2);
    el.requestSubmit();
  });
  await active(page, "task");
  await expect(page.locator("#task")).toHaveClass(/invalid/);
  expect(await sent(page)).toEqual([]);
});

test("does not submit from the keyboard while the submit button is disabled", async ({ page }) => {
  await open(page, form(task()));
  await page.focus('[value="fix"]');
  await page.keyboard.press("Space");
  const disable = (disabled: boolean) =>
    page.evaluate((off) => (document.querySelector<HTMLButtonElement>(".questionnaire-submit")!.disabled = off), disabled);
  await disable(true);
  await page.keyboard.press("Enter");
  expect(await sent(page)).toEqual([]);
  await disable(false);
  await page.keyboard.press("Enter");
  expect(await sent(page)).toEqual([[["task", "fix"]]]);
});

test("lets a button with formnovalidate save an unfinished form", async ({ page }) => {
  await open(page, form().replace("</form>", '<button id="draft" formnovalidate>Save</button></form>'));
  await page.click("#draft");
  expect(await sent(page)).toEqual([[]]);
});

test.describe("a text field next to the choices", () => {
  test("replaces the picked one", async ({ page }) => {
    await open(page, form(task()));
    await pick(page, "fix");
    await page.fill("#other", "Something else");
    await expect(page.locator('[value="fix"]')).not.toBeChecked();
    await button(page, "submit").click();
    expect(await sent(page)).toEqual([[["task", "Something else"]]]);
  });

  test("is left out while it is empty or another answer is picked", async ({ page }) => {
    await open(page, form(task()));
    await page.fill("#other", "Something else");
    await pick(page, "fix");
    await button(page, "submit").click();
    await page.fill("#other", "");
    await button(page, "submit").click();
    expect(await sent(page)).toEqual([[["task", "fix"]], [["task", "fix"]]]);
  });

  test("adds to checkboxes", async ({ page }) => {
    await open(page, form(item("checks", choice("checkbox", "checks", "types") + `<input id="other" name="checks">`, "active")));
    await pick(page, "types");
    await page.fill("#other", "docs");
    await button(page, "submit").click();
    expect(await sent(page)).toEqual([[["checks", "types"], ["checks", "docs"]]]);
  });

  test("with a name of its own is a note, not an answer", async ({ page }) => {
    await open(page, form(item("task", choice("radio", "task", "fix") + `<input id="note" name="note">`, "active")));
    await page.fill("#note", "Soon");
    await button(page, "submit").click();
    await expect(page.locator("#task")).toHaveClass(/invalid/);
    await pick(page, "fix");
    await page.fill("#note", "Today");
    await button(page, "submit").click();
    expect(await sent(page)).toEqual([[["task", "fix"], ["note", "Today"]]]);
  });
});

test.describe("skip", () => {
  test("clears the answers and moves on", async ({ page }) => {
    await open(page);
    await pick(page, "fix");
    await button(page, "next").click();
    await pick(page, "types");
    await button(page, "skip").click();
    await active(page, "when");
    await expect(page.locator("#checks")).toHaveClass(/skipped/);
    await pick(page, "now");
    await button(page, "submit").click();
    expect(await sent(page)).toEqual([[["task", "fix"], ["when", "now"]]]);
  });

  test("tells the app about the cleared answers", async ({ page }) => {
    await open(page, form(item("extra", choice("checkbox", "extra", "types") + '<input id="note" name="note">', "active", "") + when));
    await pick(page, "types");
    await page.fill("#note", "Soon");
    await page.locator("#note").blur();
    await page.evaluate(() => {
      for (const type of ["input", "change"]) {
        document.querySelector("form")!.addEventListener(type, (e) => (window as any).log.push(`${type} ${(e.target as HTMLInputElement).name}`));
      }
    });
    await button(page, "skip").click();
    expect((await log(page)).filter((entry: string) => !entry.startsWith("when"))).toEqual(["input extra", "change extra", "input note", "change note"]);
    await expect(page.locator("#note")).toHaveValue("");
  });

  test("submits from the last question", async ({ page }) => {
    await open(page, form(checks.replace("item ", "item active ")));
    await button(page, "skip").click();
    expect(await sent(page)).toEqual([[]]);
  });

  test("is forgotten once there is an answer", async ({ page }) => {
    await open(page, form(checks.replace("item ", "item active ") + when));
    await button(page, "skip").click();
    await button(page, "previous").click();
    await pick(page, "types");
    await expect(page.locator("#checks")).not.toHaveClass(/skipped/);
    await pick(page, "types");
    await button(page, "next").click();
    await expect(page.locator("#checks")).toHaveClass(/invalid/);
  });
});

test.describe("keyboard", () => {
  test("Enter on an answer moves on, and submits the last one", async ({ page }) => {
    await open(page, form(task() + when));
    await page.focus('[value="fix"]');
    await page.keyboard.press("Enter");
    await active(page, "task");
    await page.keyboard.press("Space");
    await page.keyboard.press("Enter");
    await active(page, "when");
    await page.keyboard.press("ArrowDown");
    await expect(page.locator('[value="now"]')).toBeChecked();
    await page.keyboard.press("Enter");
    expect(await sent(page)).toEqual([[["task", "fix"], ["when", "now"]]]);
  });

  test("Enter on the question itself moves on once it has an answer", async ({ page }) => {
    await open(page);
    await page.locator("#task").focus();
    await page.keyboard.press("Enter");
    await active(page, "task");
    await expect(page.locator("#task")).not.toHaveClass(/invalid/);
    await page.evaluate(() => (document.querySelector<HTMLInputElement>('[value="fix"]')!.checked = true));
    await page.keyboard.press("Enter");
    await active(page, "checks");
  });

  test("Enter in an empty text field does not submit", async ({ page }) => {
    await open(page, form(task()));
    await page.focus("#other");
    await page.keyboard.press("Enter");
    expect(await sent(page)).toEqual([]);
    await page.keyboard.type("New idea");
    await page.keyboard.press("Enter");
    expect(await sent(page)).toEqual([[["task", "New idea"]]]);
  });

  test("Enter that picks a word from an input method stays on the question", async ({ page }) => {
    await open(page, form(task() + when));
    await page.fill("#other", "日本");
    const enter = (isComposing: boolean) =>
      page.evaluate((on) => {
        document.querySelector("#other")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", isComposing: on, bubbles: true, cancelable: true }));
      }, isComposing);
    await enter(true);
    await active(page, "task");
    await enter(false);
    await active(page, "when");
  });

  test("Enter in a note next to an answer moves on", async ({ page }) => {
    await open(page, form(item("task", choice("radio", "task", "fix") + '<input id="note" name="note">', "active") + when));
    await page.focus("#note");
    await page.keyboard.type("Soon");
    await page.keyboard.press("Enter");
    await active(page, "task");
    await pick(page, "fix");
    await page.focus("#note");
    await page.keyboard.press("Enter");
    await active(page, "when");
  });

  test("Enter opens a file field", async ({ page }) => {
    await open(page, form(item("file", '<input id="file" type="file" name="file">', "active")));
    await page.focus("#file");
    const prevented = await page.evaluate(() => !document.querySelector("#file")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })));
    expect(prevented).toBe(false);
  });

  test("Enter in a textarea is a new line, Ctrl+Enter moves on", async ({ page }) => {
    await open(page, form(item("why", '<textarea id="text" name="why"></textarea>', "active") + when));
    await page.focus("#text");
    await page.keyboard.type("a");
    await page.keyboard.press("Enter");
    await active(page, "why");
    await expect(page.locator("#text")).toHaveValue("a\n");
    await page.keyboard.press("Control+Enter");
    await active(page, "when");
  });

  test("up and down reach the text field and come back", async ({ page }) => {
    await open(page, form(task()));
    await page.focus('[value="feature"]');
    await page.keyboard.press("ArrowDown");
    await expect(page.locator("#other")).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await expect(page.locator('[value="feature"]')).toBeFocused();
    await expect(page.locator('[value="feature"]')).toBeChecked();
  });

  for (const dir of ["ltr", "rtl"]) {
    test(`left and right go between questions in ${dir}`, async ({ page }) => {
      const [forward, back] = dir === "rtl" ? ["ArrowLeft", "ArrowRight"] : ["ArrowRight", "ArrowLeft"];
      await open(page, `<div dir="${dir}">${form(checks.replace("item ", "item active ") + when)}</div>`);
      await page.focus('[value="types"]');
      await page.keyboard.press(forward);
      await active(page, "checks");
      await page.keyboard.press("Space");
      await page.keyboard.press(forward);
      await active(page, "when");
      await page.keyboard.press(back);
      await active(page, "checks");
    });
  }

  test("letters pick an answer, except while typing", async ({ page }) => {
    await open(page, form(task(), 'novalidate data-sp-shortcuts="letters"'));
    await expect(page.locator(".questionnaire-choice-shortcut")).toHaveText(["A", "B"]);
    await expect(page.locator('[value="feature"]')).toHaveAttribute("aria-keyshortcuts", "B");
    await page.focus("#task");
    await page.keyboard.press("b");
    await expect(page.locator('[value="feature"]')).toBeChecked();
    await page.focus("#other");
    await page.keyboard.type("ab");
    await expect(page.locator("#other")).toHaveValue("ab");
    await page.evaluate(() => document.querySelector("form")!.setAttribute("data-sp-shortcuts", "numbers"));
    await expect(page.locator(".questionnaire-choice-shortcut")).toHaveText(["1", "2"]);
    await page.evaluate(() => document.querySelector("form")!.removeAttribute("data-sp-shortcuts"));
    await expect(page.locator(".questionnaire-choice-shortcut").first()).toBeHidden();
    await expect(page.locator('[value="feature"]')).not.toHaveAttribute("aria-keyshortcuts");
  });
});

test("starts on the authored question and resets to it", async ({ page }) => {
  await open(page, form(task("") + when.replace("item ", "item active ")).replace('value="fix" ', 'value="fix" checked '));
  await active(page, "when");
  await expect(page.locator(".questionnaire-progress")).toHaveText("Question 2 of 2");
  await pick(page, "now");
  await button(page, "previous").click();
  await page.evaluate(() => document.querySelector("form")!.reset());
  await active(page, "when");
  await expect(page.locator('[value="now"]')).not.toBeChecked();
  await expect(page.locator('[value="fix"]')).toBeChecked();
});

test("leaves out a disabled question, also the one on screen", async ({ page }) => {
  await open(page);
  const disable = (id: string, disabled: boolean) =>
    page.evaluate(([name, off]) => ((document.getElementById(name as string) as HTMLFieldSetElement).disabled = off as boolean), [id, disabled]);
  await disable("checks", true);
  await expect(page.locator(".questionnaire-progress")).toHaveText("Question 1 of 2");
  await pick(page, "fix");
  await button(page, "next").click();
  await active(page, "when");
  await disable("checks", false);
  await expect(page.locator(".questionnaire-progress")).toHaveText("Question 3 of 3");
  await button(page, "previous").click();
  await active(page, "checks");
  await disable("checks", true);
  await active(page, "when");
  expect((await log(page)).at(-1)).toBe("when 1/2");
});

test("follows questions that are added and removed", async ({ page }) => {
  await open(page, form(task()));
  await expect(button(page, "submit")).toBeVisible();
  await page.evaluate((html) => document.querySelector("#task")!.insertAdjacentHTML("afterend", html), when);
  await expect(button(page, "next")).toBeVisible();
  await expect(button(page, "submit")).toBeHidden();
  await expect(page.locator(".questionnaire-progress")).toHaveText("Question 1 of 2");
  await page.evaluate(() => document.querySelector("#task")!.remove());
  await active(page, "when");

  await open(page, form(task("") + checks.replace("item ", "item active ") + when + item("last", "<input name=last>")));
  await page.evaluate(() => document.querySelector("#checks")!.remove());
  await active(page, "when");
});

test("an app can stop a move", async ({ page }) => {
  await open(page);
  await page.evaluate(() => document.querySelector("form")!.addEventListener("sp-beforechange", (e) => e.preventDefault(), { once: true }));
  await pick(page, "fix");
  await button(page, "next").click();
  await active(page, "task");
  await button(page, "next").click();
  await active(page, "checks");
});

test("a skip that an app stops keeps the answers", async ({ page }) => {
  await open(page);
  await pick(page, "fix");
  await button(page, "next").click();
  const box = page.locator(".questionnaire-item.active input").first();
  await box.check();
  await page.evaluate(() => document.querySelector("form")!.addEventListener("sp-beforechange", (e) => e.preventDefault(), { once: true }));
  await button(page, "skip").click();
  await active(page, "checks");
  await expect(box).toBeChecked();
  await expect(page.locator("#checks")).not.toHaveClass(/skipped/);
});

test("an error of the app's own ends when the answer changes or the user moves on", async ({ page }) => {
  await open(page);
  const refuse = () => page.evaluate(() => document.querySelector("#task")!.classList.add("invalid"));
  await pick(page, "fix");
  await refuse();
  await expect(page.locator('[value="fix"]')).toHaveAttribute("aria-invalid", "true");
  await pick(page, "feature");
  await expect(page.locator("#task")).not.toHaveClass(/invalid/);
  await refuse();
  await button(page, "next").click();
  await active(page, "checks");
  await expect(page.locator("#task")).not.toHaveClass(/invalid/);
});

test("an optional question needs no answer on a form without a skip button", async ({ page }) => {
  await open(page, form(checks.replace("item ", "item active ") + item("note", '<input name="note">', "", "")).replace(/<button[^>]*skip.*/, ""));
  await button(page, "next").click();
  await active(page, "note");
  await button(page, "submit").click();
  expect(await sent(page)).toEqual([[["note", ""]]]);
});

test("stays on its question when a framework writes the classes again", async ({ page }) => {
  await open(page);
  await pick(page, "fix");
  await button(page, "next").click();
  await page.evaluate(() => {
    document.querySelector("#task")!.className = "questionnaire-item active marked";
    document.querySelector("#checks")!.className = "questionnaire-item marked";
  });
  await active(page, "checks");
  await expect(page.locator("#task")).toHaveClass("questionnaire-item marked");
});

test("uses the browser's validation without novalidate", async ({ page }) => {
  await open(page, form(item("mail", '<input id="mail-input" type="email" name="mail">', "active") + when, ""));
  await page.fill("#mail-input", "nope");
  await button(page, "next").click();
  await active(page, "mail");
  await expect(page.locator("#mail-input")).toBeFocused();
  await page.fill("#mail-input", "a@b.co");
  await button(page, "next").click();
  await active(page, "when");
});

test("goes back to a hidden field that the browser refuses", async ({ page }) => {
  const mail = (attrs: string) => item("mail", `<input id="mail-input" type="email" name="mail" ${attrs}>`);
  for (const attrs of ['value="nope"', 'value="a@b.co" pattern="z.*"']) {
    await open(page, form(mail(attrs) + when.replace("item ", "item active "), ""));
    await pick(page, "now");
    await button(page, "submit").click();
    await active(page, "mail");
    await expect(page.locator("#mail-input")).toBeFocused();
    expect(await sent(page)).toEqual([]);
  }
});

test("moves by method and answers where it is", async ({ page }) => {
  await open(page);
  const result = await page.evaluate(() => {
    const q = (window as any).sp.questionnaire(document.querySelector("form"));
    q.to(document.querySelector("#when"));
    const at = [q.index(), q.count()];
    q.prev();
    q.to(9);
    return [...at, q.index()];
  });
  expect(result).toEqual([2, 3, 1]);
});

test.describe("in a framework", () => {
  // Writes the whole class on every change, from the question it has as current.
  const bindActive = (page: Page) =>
    page.evaluate(() => {
      document.querySelector("form")!.addEventListener("sp-change", (e) => {
        const { index } = (e as CustomEvent).detail;
        queueMicrotask(() =>
          document.querySelectorAll(".questionnaire-item").forEach((el, i) => (el.className = `questionnaire-item${i === index ? " active" : ""}`)),
        );
      });
    });

  test("a skip survives an app that binds the active class", async ({ page }) => {
    await open(page);
    await bindActive(page);
    await pick(page, "fix");
    await button(page, "next").click();
    await button(page, "skip").click();
    await pick(page, "now");
    await expect(page.locator("#checks")).toHaveClass(/skipped/);
    await button(page, "submit").click();
    expect(await sent(page)).toEqual([[["task", "fix"], ["when", "now"]]]);
  });

  test("an error survives an app that writes the class again", async ({ page }) => {
    await open(page);
    await button(page, "next").click();
    await page.evaluate(() => (document.querySelector("#task")!.className = "questionnaire-item active touched"));
    await expect(page.locator("#task")).toHaveClass("questionnaire-item active touched invalid");
    await expect(page.locator("#task input").first()).toHaveAttribute("aria-invalid", "true");
  });

  test("an app takes back an error that it set itself", async ({ page }) => {
    await open(page);
    const write = (value: string) => page.evaluate((v) => (document.querySelector("#task")!.className = v), value);
    await write("questionnaire-item active invalid");
    await expect(page.locator("#task input").first()).toHaveAttribute("aria-invalid", "true");
    await write("questionnaire-item active");
    await expect(page.locator("#task input").first()).not.toHaveAttribute("aria-invalid");
    await expect(page.locator("#task")).toHaveClass("questionnaire-item active");
  });

  test("a skip unticks checkboxes that an app renders from its own list", async ({ page }) => {
    await open(page, form(checks.replace("item ", "item active ") + when));
    await page.evaluate(() => {
      const boxes = [...document.querySelectorAll<HTMLInputElement>("#checks input")];
      let rendered: string[] = [];
      for (const box of boxes) {
        box.addEventListener("change", () => {
          const next = box.checked ? [...rendered, box.value] : rendered.filter((value) => value !== box.value);
          queueMicrotask(() => {
            rendered = next;
            for (const other of boxes) other.checked = rendered.includes(other.value);
          });
        });
      }
    });
    await pick(page, "types");
    await pick(page, "lint");
    await button(page, "skip").click();
    await active(page, "when");
    await expect(page.locator("#checks input:checked")).toHaveCount(0);
    await expect(page.locator("#checks")).toHaveClass(/skipped/);
  });

  for (const [how, when, act] of [
    ["disables", "change", "disabled"],
    ["disables", "sp-skip", "disabled"],
    ["removes", "sp-skip", "remove"],
  ]) {
    test(`a skip goes to the next question when the app ${how} the skipped one on ${when}`, async ({ page }) => {
      await open(page, form(task("") + checks.replace("item ", "item active ") + item("size", choice("radio", "size", "small"), "", "") + item("last", choice("radio", "last", "yes"))));
      await pick(page, "types");
      await pick(page, "lint");
      await page.evaluate(
        ([type, how]) => {
          const el = document.querySelector<HTMLFieldSetElement>("#checks")!;
          document.querySelector("form")!.addEventListener(type, () => {
            if (how === "remove") el.remove();
            else if (el.querySelectorAll(":checked").length < 2) el.disabled = true;
          });
        },
        [when, act],
      );
      await button(page, "skip").click();
      await active(page, "size");
      await page.waitForTimeout(50);
      expect(await log(page)).toEqual(["size 1/3"]);
    });
  }

  test("a skip clears a text field and a checkbox that an app renders from one state", async ({ page }) => {
    await open(page, form(item("extra", choice("checkbox", "extra", "types") + '<textarea name="note"></textarea>', "active", "") + when));
    await page.evaluate(() => {
      const box = document.querySelector<HTMLInputElement>("#extra input")!;
      const note = document.querySelector<HTMLTextAreaElement>("#extra textarea")!;
      let rendered = { box: true, note: "Soon" };
      const render = () => {
        box.checked = rendered.box;
        note.value = rendered.note;
      };
      const set = (next: Partial<typeof rendered>) => {
        const state = { ...rendered, ...next };
        queueMicrotask(() => {
          rendered = state;
          render();
        });
      };
      box.addEventListener("change", () => set({ box: box.checked }));
      note.addEventListener("input", () => set({ note: note.value }));
      render();
    });
    await button(page, "skip").click();
    await active(page, "when");
    await expect(page.locator("#extra input")).not.toBeChecked();
    await expect(page.locator("#extra textarea")).toHaveValue("");
  });

  test("sp-skip reports the question before the next one shows", async ({ page }) => {
    await open(page, form(item("size", choice("radio", "size", "small"), "active", "") + when));
    await page.evaluate(() =>
      document.querySelector("form")!.addEventListener("sp-skip", (e) => {
        const { item, index } = (e as CustomEvent).detail;
        (window as any).log.push(`skip ${item.id} ${index} ${item.querySelector("input").checked}`);
      }),
    );
    await pick(page, "small");
    await button(page, "skip").click();
    expect(await log(page)).toEqual(["skip size 0 false", "when 1/2"]);
  });
});

test("a question with data-sp-required set to false is optional", async ({ page }) => {
  await open(page, form(item("task", choice("radio", "task", "fix"), "active", 'data-sp-required="false"') + when));
  await expect(button(page, "skip")).toBeVisible();
  await button(page, "skip").click();
  await active(page, "when");
});

test("a double click on Next does not submit the question it leads to", async ({ page }) => {
  await open(page, form(task() + checks).replace(/<button type="button" class="questionnaire-skip" hidden>Skip<\/button>/, ""));
  await page.addStyleTag({ content: ".questionnaire-actions { position: fixed; top: 0; left: 0 } .questionnaire-previous { display: none } .questionnaire-actions button { width: 100px }" });
  await pick(page, "fix");
  await button(page, "next").dblclick();
  await active(page, "checks");
  expect(await sent(page)).toEqual([]);
  await button(page, "submit").click();
  expect(await sent(page)).toHaveLength(1);
});

test("a double click acts on the question it was meant for only", async ({ page }) => {
  await open(page, form(task() + when + checks));
  await page.addStyleTag({ content: ".questionnaire-actions { position: fixed; top: 0; left: 0 } .questionnaire-actions button { position: absolute; top: 0; left: 0; width: 100px } .questionnaire-previous { display: none }" });
  await pick(page, "fix");
  await button(page, "next").dblclick();
  await active(page, "when");
  await expect(page.locator("#when")).not.toHaveClass(/invalid/);
});

test("a double click on Skip skips one question", async ({ page }) => {
  await open(page, form(checks.replace("item ", "item active ") + checks.replaceAll("checks", "more") + when));
  await page.addStyleTag({ content: ".questionnaire-previous { display: none }" });
  await button(page, "skip").dblclick();
  await active(page, "more");
});

test("a reset leaves the focus where the app put it", async ({ page }) => {
  await open(page, `${form(task() + when)}<input id="chat">`);
  await pick(page, "fix");
  await button(page, "next").click();
  await page.evaluate(() => {
    document.querySelector("form")!.reset();
    document.querySelector<HTMLElement>("#chat")!.focus();
  });
  await active(page, "task");
  await expect(page.locator("#chat")).toBeFocused();
});
