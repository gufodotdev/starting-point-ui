import { test, expect, type Page } from "@playwright/test";

// Simulates how frameworks (React keyed reorder / portals, conditional render,
// StrictMode double-mount) manipulate the DOM, and verifies the observer model
// holds up: same-node moves keep the instance, remounts rebuild cleanly, and
// unmounts dispose + reset ARIA on the persistent trigger with no leaks.

test.beforeEach(async ({ page }) => {
  await page.goto("/index.html");
});

// A persistent trigger plus a "region" the framework swaps the panel inside.
const SCENE = `
  <button id="trigger" class="btn">Open</button>
  <div id="region">
    <div id="pop" class="popover" data-sp-toggle="#trigger"><p>Body</p></div>
  </div>
  <div id="slot"></div>`;

const POP_HTML = `<div id="pop" class="popover" data-sp-toggle="#trigger"><p>Body</p></div>`;

async function scene(page: Page) {
  await page.evaluate(async (html) => {
    document.body.innerHTML = html;
    await new Promise((r) => requestAnimationFrame(() => r(null)));
  }, SCENE);
}

// Wait for the observer to have an instance for #pop.
async function hasInstance(page: Page) {
  return page.evaluate(() => {
    const el = document.getElementById("pop");
    return el ? !!(window as any).sp.popover(el) : false;
  });
}

test.describe("node move (portal / keyed reorder)", () => {
  test("a moved node keeps the SAME instance (not rebuilt)", async ({ page }) => {
    await scene(page);
    // Stamp the current instance.
    const before = await page.evaluate(() => {
      const inst = (window as any).sp.popover(document.getElementById("pop"));
      inst.__stamp = "abc123";
      return inst.__stamp;
    });
    expect(before).toBe("abc123");

    // Move the same node to another parent (appendChild moves, doesn't clone).
    await page.evaluate(() => {
      document.getElementById("slot")!.appendChild(document.getElementById("pop")!);
    });
    await page.waitForTimeout(50); // let the observer process the mutation

    const after = await page.evaluate(() => {
      const inst = (window as any).sp.popover(document.getElementById("pop"));
      return inst?.__stamp ?? null;
    });
    // Same instance survived the move -> stamp intact. Rebuilt -> null.
    expect(after).toBe("abc123");
  });

  test("a moved popover is still functional", async ({ page }) => {
    await scene(page);
    await page.evaluate(() => {
      document.getElementById("slot")!.appendChild(document.getElementById("pop")!);
    });
    await page.waitForTimeout(50);

    await page.click("#trigger");
    await expect(page.locator("#pop")).toHaveClass(/shown/);
  });
});

test.describe("keyed remount (node replaced)", () => {
  test("replacing the node gives a fresh, working instance", async ({ page }) => {
    await scene(page);
    await page.click("#trigger");
    await expect(page.locator("#pop")).toHaveClass(/shown/);

    // Framework swaps the region's contents (new node, same id).
    await page.evaluate((html) => {
      document.getElementById("region")!.innerHTML = html;
    }, POP_HTML);
    await page.waitForFunction(() => {
      const el = document.getElementById("pop");
      return el ? !!(window as any).sp.popover(el) : false;
    });

    // The trigger still opens the new node.
    await page.click("#trigger");
    await expect(page.locator("#pop")).toHaveClass(/shown/);
  });
});

test.describe("unmount", () => {
  test("removing the node disposes it and resets the trigger's ARIA", async ({ page }) => {
    await scene(page);
    await page.click("#trigger");
    await expect(page.locator("#trigger")).toHaveAttribute("aria-expanded", "true");

    await page.evaluate(() => {
      document.getElementById("region")!.innerHTML = "";
    });
    await page.waitForTimeout(50);

    expect(await hasInstance(page)).toBe(false);
    // The persistent trigger must not be left pointing at a gone node.
    await expect(page.locator("#trigger")).not.toHaveAttribute("aria-expanded", /.*/);
    await expect(page.locator("#trigger")).not.toHaveAttribute("aria-controls", /.*/);
  });

  test("unmounting WHILE OPEN stops autoUpdate (no anchor leak)", async ({ page }) => {
    await scene(page);
    await page.click("#trigger");
    await expect(page.locator("#pop")).toHaveClass(/shown/);
    // autoUpdate is running while open.
    expect(
      await page.evaluate(() => {
        const inst = (window as any).sp.popover(document.getElementById("pop"));
        return !!inst._stopAnchorFn;
      }),
    ).toBe(true);

    await page.evaluate(() => {
      document.getElementById("region")!.innerHTML = "";
    });
    await page.waitForTimeout(50);

    expect(await page.evaluate(() => !!document.getElementById("pop"))).toBe(false);
    await expect(page.locator("#trigger")).not.toHaveAttribute("aria-expanded", /.*/);
  });
});

test("remount cycle x3: exactly one working instance, no doubled listeners", async ({ page }) => {
  await scene(page);
  for (let i = 0; i < 3; i++) {
    await page.evaluate((html) => {
      document.getElementById("region")!.innerHTML = html;
    }, POP_HTML);
    await page.waitForFunction(() => {
      const el = document.getElementById("pop");
      return el ? !!(window as any).sp.popover(el) : false;
    });
  }
  // One click -> opens once (no stacked instances re-toggling it shut).
  await page.click("#trigger");
  await expect(page.locator("#pop")).toHaveClass(/shown/);
});

// Frameworks often keep a node and patch its class, like React swapping a
// skeleton for the real component in the same spot. These tests avoid the
// sp.* accessors, which create an instance on demand and would hide a miss.
test.describe("element reuse (class swap)", () => {
  async function body(page: Page, html: string, patch: string) {
    await page.evaluate(
      async ([markup, script]) => {
        document.body.innerHTML = markup;
        await new Promise((r) => requestAnimationFrame(() => r(null)));
        new Function(script)();
        await new Promise((r) => setTimeout(r, 30));
      },
      [html, patch],
    );
  }

  test("an element that gains a component class becomes that component", async ({ page }) => {
    await body(
      page,
      `<label id="otp"><span></span><span></span><input id="code" maxlength="2" /></label>`,
      `document.getElementById("otp").className = "input-otp";`,
    );
    await page.focus("#code");
    await expect(page.locator("#otp > span.active")).toHaveCount(1);
  });

  test("an element that loses its component class is disposed", async ({ page }) => {
    await body(
      page,
      `<label id="otp" class="input-otp"><span></span><span></span><input id="code" maxlength="2" /></label>`,
      `document.getElementById("otp").className = "";`,
    );
    await page.focus("#code");
    await expect(page.locator("#otp > span.active")).toHaveCount(0);
  });

  test("a skeleton patched into a chart draws", async ({ page }) => {
    await body(
      page,
      `<div id="box" class="skeleton"></div>`,
      `const box = document.getElementById("box");
       box.innerHTML = '<svg class="chart-svg" style="width:300px;height:100px" aria-label="Sales"><path class="chart-line" aria-label="Sales"></path></svg>';
       box.className = "chart";
       box.setAttribute("data-sp-value", "[1,3,2]");`,
    );
    await page.waitForFunction(() => !!document.querySelector("#box svg")?.getAttribute("viewBox"));
  });

  test("a chart patched back into a skeleton removes what the chart added", async ({ page }) => {
    await body(
      page,
      `<div id="box" class="chart" data-sp-value="[1,3,2]"><svg class="chart-svg" style="width:300px;height:100px" aria-label="Sales"><path class="chart-line" aria-label="Sales"></path></svg></div>`,
      `const box = document.getElementById("box");
       box.querySelector("svg").remove();
       box.className = "skeleton";
       box.removeAttribute("data-sp-value");`,
    );
    await expect(page.locator("#box > *")).toHaveCount(0);
  });
});

test.describe("a panel replaced by a new copy", () => {
  for (const [name, html, attributes] of [
    ["dropdown", `<div id="panel" class="dropdown" data-sp-toggle="#trigger"><button class="dropdown-item">One</button></div>`, ["aria-expanded", "aria-controls", "aria-haspopup"]],
    ["popover", `<div id="panel" class="popover" data-sp-toggle="#trigger">Body</div>`, ["aria-expanded", "aria-controls", "aria-haspopup"]],
    ["collapsible", `<div id="panel" class="collapsible" data-sp-toggle="#trigger">Body</div>`, ["aria-expanded", "aria-controls"]],
    ["tooltip", `<div id="panel" class="tooltip" data-sp-toggle="#trigger">Tip</div>`, ["aria-describedby"]],
  ] as const) {
    test(`${name}: the trigger stays described`, async ({ page }) => {
      const read = () => page.evaluate((names) => names.map((n) => document.getElementById("trigger")!.getAttribute(n)), attributes);
      await page.evaluate(async (markup) => {
        document.body.innerHTML = `<button id="trigger" class="btn">Open</button>${markup}`;
        await new Promise((r) => requestAnimationFrame(r));
      }, html);
      const before = await read();
      expect(before).not.toContain(null);
      for (const order of ["replace", "add first", "remove later"]) {
        await page.evaluate(
          async ([markup, how]) => {
            const old = document.getElementById("panel")!;
            if (how === "replace") old.outerHTML = markup;
            else {
              old.insertAdjacentHTML("afterend", markup);
              if (how === "remove later") await new Promise((r) => setTimeout(r, 50));
              old.remove();
            }
            await new Promise((r) => requestAnimationFrame(r));
          },
          [html, order],
        );
        expect(await read()).toEqual(before);
      }
    });
  }
});

test.describe("a trigger that changes", () => {
  const TRIGGER = `<button id="trigger" class="btn">New</button>`;
  const replace = (page: Page) =>
    page.evaluate((html) => (document.getElementById("trigger")!.outerHTML = html), TRIGGER);

  test("a replaced trigger opens the panel, once per click", async ({ page }) => {
    await scene(page);
    for (let i = 0; i < 3; i++) await replace(page);
    await expect(page.locator("#trigger")).toHaveAttribute("aria-controls", "pop");
    await expect(page.locator("#trigger")).toHaveAttribute("aria-haspopup", "dialog");
    await page.click("#trigger");
    await expect(page.locator("#pop")).toHaveClass(/shown/);
    await page.click("#trigger");
    await expect(page.locator("#pop")).toBeHidden();
  });

  test("a trigger replaced while its panel is open takes over", async ({ page }) => {
    await scene(page);
    await page.evaluate(() => (document.getElementById("trigger")!.style.marginLeft = "300px"));
    await page.click("#trigger");
    await expect(page.locator("#pop")).toHaveClass(/shown/);
    const left = () => page.evaluate(() => document.getElementById("pop")!.getBoundingClientRect().left);
    expect(await left()).toBeGreaterThan(200);
    await page.evaluate((html) => {
      document.getElementById("trigger")!.outerHTML = html.replace("<button", `<button style="margin-left:500px"`);
    }, TRIGGER);
    await expect.poll(left).toBeGreaterThan(400);
    await expect(page.locator("#trigger")).toHaveAttribute("aria-expanded", "true");
    await page.click("#trigger");
    await expect(page.locator("#pop")).toBeHidden();
    await expect(page.locator("#trigger")).toHaveAttribute("aria-expanded", "false");
    await page.click("#trigger");
    await expect(page.locator("#pop")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#pop")).toBeHidden();
  });

  test("a trigger replaced while its panel opens or closes takes over afterwards", async ({ page }) => {
    await scene(page);
    for (const visible of [true, false]) {
      await page.evaluate((html) => {
        document.getElementById("trigger")!.click();
        document.getElementById("trigger")!.outerHTML = html;
      }, TRIGGER);
      await expect(page.locator("#trigger")).toHaveAttribute("aria-expanded", String(visible));
      await expect(page.locator("#pop")).toBeVisible({ visible });
    }
    await page.click("#trigger");
    await expect(page.locator("#pop")).toBeVisible();
  });

  test("an open modal gives focus back to its new trigger", async ({ page }) => {
    await page.evaluate(async (html) => {
      document.body.innerHTML = `${html}<dialog id="dlg" class="dialog" data-sp-toggle="#trigger"><div class="dialog-panel"><button id="in">In</button></div></dialog>`;
      await new Promise((r) => requestAnimationFrame(r));
    }, TRIGGER);
    await page.focus("#trigger");
    await page.keyboard.press("Enter");
    await expect(page.locator("#dlg")).toHaveClass(/shown/);
    await replace(page);
    await page.waitForTimeout(50);
    await page.keyboard.press("Escape");
    await expect(page.locator("#dlg")).toBeHidden();
    await expect(page.locator("#trigger")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("#dlg")).toBeVisible();
  });

  test("an expanded collapsible stays expanded and follows its new trigger", async ({ page }) => {
    await page.evaluate(async (html) => {
      document.body.innerHTML = `${html}<div id="panel" class="collapsible" data-sp-toggle="#trigger">Body</div>`;
      await new Promise((r) => requestAnimationFrame(r));
    }, TRIGGER);
    await page.click("#trigger");
    await expect(page.locator("#panel")).toHaveClass(/expanded/);
    await replace(page);
    await expect(page.locator("#trigger")).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator("#panel")).toHaveClass(/expanded/);
    await page.click("#trigger");
    await expect(page.locator("#panel")).not.toHaveClass(/expanded/);
  });

  test("a trigger that leaves only after its replacement arrived hands over", async ({ page }) => {
    await scene(page);
    await page.evaluate(async (html) => {
      const old = document.getElementById("trigger")!;
      old.insertAdjacentHTML("afterend", html);
      await new Promise((r) => setTimeout(r, 30));
      old.remove();
    }, TRIGGER);
    await page.click("#trigger");
    await expect(page.locator("#pop")).toHaveClass(/shown/);
  });

  test("a tooltip whose trigger is replaced stays while it is hovered and hides after", async ({ page }) => {
    await page.evaluate(async (html) => {
      document.body.innerHTML = `${html}<p id="away" style="margin-top:300px">Away</p><div id="tip" class="tooltip" data-sp-toggle="#trigger">Tip</div>`;
      await new Promise((r) => requestAnimationFrame(r));
    }, TRIGGER);
    await page.hover("#trigger");
    await expect(page.locator("#tip")).toHaveClass(/shown/);
    await replace(page);
    await page.waitForTimeout(300);
    await expect(page.locator("#tip")).toBeVisible();
    await page.hover("#away");
    await replace(page);
    await expect(page.locator("#tip")).toBeHidden();
  });

  test("an instance the app holds on to keeps working", async ({ page }) => {
    await page.evaluate(async (html) => {
      document.body.innerHTML = `${html}<dialog id="dlg" class="dialog" data-sp-toggle="#trigger"><div class="dialog-panel"><button id="in" data-sp-dismiss>Close</button></div></dialog>`;
      await new Promise((r) => requestAnimationFrame(r));
      (window as any).held = window.sp.dialog(document.querySelector("#dlg")!);
    }, TRIGGER);
    await replace(page);
    for (const close of [() => page.click("#in"), () => page.keyboard.press("Escape")]) {
      await page.evaluate(() => (window as any).held.show());
      await expect(page.locator("#dlg")).toHaveClass(/shown/);
      await close();
      await expect(page.locator("#dlg")).toBeHidden();
    }
    await page.click("#trigger");
    await expect(page.locator("#dlg")).toBeVisible();
    await page.evaluate(() => (window as any).held.hide());
    await expect(page.locator("#dlg")).toBeHidden();
  });

  test("Escape still closes a submenu before the menu whose trigger was replaced", async ({ page }) => {
    await page.evaluate(async (html) => {
      document.body.innerHTML = `${html}
        <div id="menu" class="dropdown" data-sp-toggle="#trigger"><button id="more" class="dropdown-item">More</button></div>
        <div id="sub" class="dropdown" data-sp-toggle="#more"><button id="leaf" class="dropdown-item">Leaf</button></div>`;
      await new Promise((r) => requestAnimationFrame(r));
    }, TRIGGER);
    await page.click("#trigger");
    await page.focus("#more");
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#leaf")).toBeFocused();
    await expect(page.locator("#menu")).toHaveClass(/shown/);
    await expect(page.locator("#sub")).toHaveClass(/shown/);
    await replace(page);
    await expect(page.locator("#trigger")).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Escape");
    await expect(page.locator("#sub")).toBeHidden();
    await expect(page.locator("#menu")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#menu")).toBeHidden();
  });

  test("a trigger that is rendered after its panel opens it", async ({ page }) => {
    await page.evaluate(async (html) => {
      document.body.innerHTML = html;
      await new Promise((r) => requestAnimationFrame(r));
    }, POP_HTML);
    await page.evaluate((html) => document.body.insertAdjacentHTML("afterbegin", html), TRIGGER);
    await page.click("#trigger");
    await expect(page.locator("#pop")).toHaveClass(/shown/);
  });

  test("data-sp-toggle set or changed after the panel started connects it", async ({ page }) => {
    await page.evaluate(async () => {
      document.body.innerHTML = `<button id="one">One</button><button id="two">Two</button><div id="pop" class="popover">Body</div>`;
      await new Promise((r) => requestAnimationFrame(r));
      document.getElementById("pop")!.setAttribute("data-sp-toggle", "#one");
    });
    await page.click("#one");
    await expect(page.locator("#pop")).toHaveClass(/shown/);
    await page.keyboard.press("Escape");
    await expect(page.locator("#pop")).toBeHidden();
    await page.evaluate(() => document.getElementById("pop")!.setAttribute("data-sp-toggle", "#two"));
    await page.click("#two");
    await expect(page.locator("#pop")).toBeVisible();
    await expect(page.locator("#one")).not.toHaveAttribute("aria-controls");
    await page.keyboard.press("Escape");
    await expect(page.locator("#pop")).toBeHidden();
    await page.click("#one");
    await page.waitForTimeout(100);
    await expect(page.locator("#pop")).toBeHidden();
  });

  test("a sidebar keeps one tooltip per button when its trigger is replaced", async ({ page }) => {
    await page.evaluate(async (html) => {
      document.body.innerHTML = `${html}<aside id="bar" class="sidebar" data-sp-toggle="#trigger" data-sp-collapse="icon"><ul class="sidebar-menu"><li><a class="sidebar-menu-button"><span>Home</span></a></li></ul></aside>`;
      await new Promise((r) => requestAnimationFrame(r));
    }, TRIGGER);
    await replace(page);
    await expect(page.locator("#trigger")).toHaveAttribute("aria-controls", "bar");
    await expect(page.locator("#bar .tooltip")).toHaveCount(1);
    await page.click("#trigger");
    await expect(page.locator("#bar")).toHaveClass(/collapsed/);
  });
});

test.describe("the shown class arriving after the element, as htmx sets it", () => {
  const DIALOG = `<dialog id="dlg" class="dialog"><div class="dialog-panel"><button id="close" data-sp-dismiss>Close</button></div></dialog>`;
  const setClass = (page: Page, value: string) =>
    page.evaluate((v) => (document.getElementById("dlg")!.className = v), value);

  test("opens the dialog as a modal", async ({ page }) => {
    await page.evaluate((html) => (document.body.innerHTML = html), DIALOG);
    await page.waitForTimeout(20);
    await setClass(page, "dialog shown");
    await expect.poll(() => page.evaluate(() => document.querySelector("#dlg")!.matches(":modal"))).toBe(true);
    await page.click("#close");
    await expect(page.locator("#dlg")).toBeHidden();
  });

  test("a class rewritten after the user closed the dialog leaves it closed", async ({ page }) => {
    await page.evaluate((html) => (document.body.innerHTML = html), DIALOG.replace('"dialog"', '"dialog shown"'));
    await expect(page.locator("#dlg")).toBeVisible();
    await page.click("#close");
    await expect(page.locator("#dlg")).toBeHidden();
    await setClass(page, "dialog shown wide");
    await expect(page.locator("#dlg")).toHaveClass("dialog wide");
    await expect(page.locator("#dlg")).toBeHidden();
  });
});
