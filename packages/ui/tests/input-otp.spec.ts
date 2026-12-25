import { test, expect, type Page } from "@playwright/test";

// Input OTP marks the selected boxes active, selects a typed character under
// the caret, and filters typing through a pattern.

test.beforeEach(async ({ page }) => {
  await page.goto("/index.html");
});

async function mount(page: Page, html: string) {
  await page.evaluate(async (markup) => {
    document.body.innerHTML = markup;
    await new Promise((r) => requestAnimationFrame(() => r(null)));
  }, html);
}

const otp = (value = "", attrs = "") => `
  <label id="otp" class="input-otp">
    <span></span><span></span><span></span><span></span>
    <input id="code" maxlength="4" value="${value}" aria-label="Code" ${attrs} />
  </label>`;

const boxes = (page: Page, state: "active" | "caret") =>
  page.locator("#otp > span").evaluateAll(
    (spans, cls) => spans.flatMap((span, i) => (span.classList.contains(cls) ? [i] : [])),
    state,
  );

const settle = (page: Page) => page.evaluate(() => new Promise((r) => setTimeout(r, 30)));

test("activates the first box with a caret on focus", async ({ page }) => {
  await mount(page, otp());
  await page.focus("#code");
  expect(await boxes(page, "active")).toEqual([0]);
  expect(await boxes(page, "caret")).toEqual([0]);
});

test("activates the first box when the input was focused before it started", async ({ page }) => {
  await page.evaluate(async (markup) => {
    document.body.innerHTML = markup.replace('class="input-otp"', 'class="pending"');
    (document.getElementById("code") as HTMLInputElement).focus();
    await new Promise((r) => setTimeout(r, 50));
    document.getElementById("otp")!.className = "input-otp";
    await new Promise((r) => requestAnimationFrame(() => r(null)));
  }, otp());
  expect(await boxes(page, "active")).toEqual([0]);
  expect(await boxes(page, "caret")).toEqual([0]);
});

test("moves the active box as the code is typed", async ({ page }) => {
  await mount(page, otp());
  await page.focus("#code");
  await page.keyboard.type("12");
  await settle(page);
  expect(await boxes(page, "active")).toEqual([2]);
});

test("selects the last character of a full code, so typing replaces it", async ({ page }) => {
  await mount(page, otp("1234"));
  await page.focus("#code");
  expect(await boxes(page, "active")).toEqual([3]);
  expect(await boxes(page, "caret")).toEqual([]);
  await page.keyboard.type("9");
  expect(await page.inputValue("#code")).toBe("1239");
});

test("activates every box of a select all, and backspace clears the code", async ({ page }) => {
  await mount(page, otp("1234"));
  await page.focus("#code");
  await page.keyboard.press("ControlOrMeta+a");
  await settle(page);
  expect(await boxes(page, "active")).toEqual([0, 1, 2, 3]);
  await page.keyboard.press("Backspace");
  await settle(page);
  expect(await page.inputValue("#code")).toBe("");
  expect(await boxes(page, "active")).toEqual([0]);
});

test("steps back through the code with the arrow keys", async ({ page }) => {
  await mount(page, otp("123"));
  await page.focus("#code");
  await page.keyboard.press("ArrowLeft");
  await settle(page);
  expect(await boxes(page, "active")).toEqual([2]);
  await page.keyboard.press("ArrowLeft");
  await settle(page);
  expect(await boxes(page, "active")).toEqual([1]);
  await page.keyboard.type("9");
  expect(await page.inputValue("#code")).toBe("193");
});

test("selects the character of a clicked box", async ({ page }) => {
  await mount(page, otp("1234"));
  await page.locator("#otp > span").nth(1).dispatchEvent("click");
  await settle(page);
  expect(await boxes(page, "active")).toEqual([1]);
  await page.keyboard.type("7");
  expect(await page.inputValue("#code")).toBe("1734");
});

test("moves the caret back to the end when an empty box is clicked", async ({ page }) => {
  await mount(page, otp("12"));
  await page.locator("#otp > span").nth(0).dispatchEvent("click");
  await page.locator("#otp > span").nth(3).dispatchEvent("click");
  await settle(page);
  expect(await boxes(page, "active")).toEqual([2]);
  await page.keyboard.type("3");
  expect(await page.inputValue("#code")).toBe("123");
});

test("filters typed characters through a pattern", async ({ page }) => {
  await mount(page, otp("", 'pattern="[0-9]{4}"'));
  await page.focus("#code");
  await page.keyboard.type("1a2");
  expect(await page.inputValue("#code")).toBe("12");
});

const paste = (page: Page, data: string, cancelable = true) =>
  page.locator("#code").evaluate(
    (input, init) => {
      input.focus();
      return input.dispatchEvent(new InputEvent("beforeinput", { ...init, inputType: "insertFromPaste", bubbles: true }));
    },
    { data, cancelable },
  );

for (const text of ["12 34", "12-34", "Code: 1234", "1234\n", "1 2 3 4 5"]) {
  test(`keeps the characters that fit of a pasted ${JSON.stringify(text)}`, async ({ page }) => {
    await mount(page, otp("", 'pattern="[0-9]{4}"'));
    await page.evaluate(() => {
      (window as any).log = [];
      for (const name of ["sp-complete", "input", "change"])
        document.getElementById("otp")!.addEventListener(name, () => (window as any).log.push(name));
    });
    await paste(page, text);
    await expect(page.locator("#code")).toHaveValue("1234");
    await page.locator("#code").blur();
    expect(await page.evaluate(() => (window as any).log)).toEqual(["sp-complete", "input", "change"]);
  });
}

test("reads a pattern without a length", async ({ page }) => {
  await mount(page, otp("", 'pattern="[0-9]*"'));
  await paste(page, "12-34");
  await expect(page.locator("#code")).toHaveValue("1234");
});

test("drops the spaces of a pasted code without a pattern", async ({ page }) => {
  await mount(page, otp());
  await paste(page, "a1 b2");
  await expect(page.locator("#code")).toHaveValue("a1b2");
});

test("replaces the selected characters with a pasted code", async ({ page }) => {
  await mount(page, otp("9999", 'pattern="[0-9]{4}"'));
  await page.evaluate(() => {
    const input = document.getElementById("code") as HTMLInputElement;
    input.focus();
    input.select();
    input.dispatchEvent(new InputEvent("beforeinput", { data: "1 2", inputType: "insertText", bubbles: true, cancelable: true }));
  });
  await expect(page.locator("#code")).toHaveValue("12");
});

test("leaves the code alone when nothing pasted fits", async ({ page }) => {
  await mount(page, otp("12", 'pattern="[0-9]{4}"'));
  expect(await paste(page, "ab-cd")).toBe(false);
  await expect(page.locator("#code")).toHaveValue("12");
});

test("leaves composed text alone, which can't be canceled", async ({ page }) => {
  await mount(page, otp("", 'pattern="[0-9]{4}"'));
  await paste(page, "1 2", false);
  await expect(page.locator("#code")).toHaveValue("");
});

test("leaves a paste to a pattern it can't read", async ({ page }) => {
  await mount(page, otp("", 'pattern="[0-9]{2} [0-9]"'));
  expect(await paste(page, "12 3")).toBe(true);
});

test("leaves a paste to the page that handles it", async ({ page }) => {
  await mount(page, otp("", 'pattern="[0-9]{4}"'));
  await page.evaluate(() =>
    document.addEventListener("beforeinput", (e) => {
      e.preventDefault();
      (e.target as HTMLInputElement).value = "42";
    }, true),
  );
  await paste(page, "1 2 3 4");
  await settle(page);
  await expect(page.locator("#code")).toHaveValue("42");
});

test("emits sp-complete once the last box is filled", async ({ page }) => {
  await mount(page, otp());
  await page.evaluate(() => {
    const w = window as unknown as { completed: string[] };
    w.completed = [];
    document.getElementById("otp")!.addEventListener("sp-complete", (e) => w.completed.push((e as CustomEvent).detail.value));
  });
  await page.focus("#code");
  await page.keyboard.type("1234");
  expect(await page.evaluate(() => (window as unknown as { completed: string[] }).completed)).toEqual(["1234"]);
});

test("emits sp-complete again for a code pasted after script clears a wrong one", async ({ page }) => {
  await mount(page, otp());
  await page.evaluate(() => {
    (window as any).completed = [];
    document.getElementById("otp")!.addEventListener("sp-complete", (e) => (window as any).completed.push((e as CustomEvent).detail.value));
  });
  await page.fill("#code", "1111");
  await page.evaluate(() => {
    (document.getElementById("code") as HTMLInputElement).value = "";
  });
  await settle(page);
  await page.fill("#code", "2222");
  expect(await page.evaluate(() => (window as any).completed)).toEqual(["1111", "2222"]);
});

test("follows a value set from script", async ({ page }) => {
  await mount(page, otp("1234"));
  await page.focus("#code");
  await page.evaluate(() => {
    (document.getElementById("code") as HTMLInputElement).value = "";
  });
  await settle(page);
  expect(await boxes(page, "active")).toEqual([0]);
});

test("clears the active box on blur", async ({ page }) => {
  await mount(page, otp());
  await page.focus("#code");
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  expect(await boxes(page, "active")).toEqual([]);
});

test("removes its classes when disposed", async ({ page }) => {
  await mount(page, otp());
  await page.focus("#code");
  await page.evaluate(() => window.sp.inputOtp(document.getElementById("otp")!)?.dispose());
  expect(await boxes(page, "active")).toEqual([]);
});
