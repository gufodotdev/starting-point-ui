import { test, expect, mount, type Page } from "./fixtures";

// A framework writes the whole class attribute when any class in it changes. It
// drops the state classes that a component added, or brings back one it removed.
// An app can also use such a class to change the state.

test.beforeEach(async ({ page }) => {
  await page.goto("/index.html");
});

const write = (page: Page, classes: Record<string, string>) =>
  page.evaluate(async (entries) => {
    for (const [selector, value] of Object.entries(entries)) document.querySelector(selector)!.className = value;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  }, classes);

test.describe("collapsible", () => {
  const html = (classes = "collapsible") =>
    `<button id="trigger">More</button><div id="panel" class="${classes}" data-sp-toggle="#trigger">Text</div>`;
  const trigger = (page: Page) => page.locator("#trigger");
  const panel = (page: Page) => page.locator("#panel");

  test("stays open when its class is written", async ({ page }) => {
    await mount(page, html());
    await page.click("#trigger");
    await expect(panel(page)).toHaveClass("collapsible expanded");
    await write(page, { "#panel": "collapsible marked" });
    await expect(panel(page)).toHaveClass("collapsible marked expanded");
    await write(page, { "#panel": "collapsible" });
    await expect(panel(page)).toHaveClass("collapsible expanded");
    await page.click("#trigger");
    await expect(panel(page)).toHaveClass("collapsible");
    await expect(trigger(page)).toHaveAttribute("aria-expanded", "false");
  });

  test("stays closed when its authored class is written again", async ({ page }) => {
    await mount(page, html("collapsible expanded"));
    await page.click("#trigger");
    await expect(panel(page)).toHaveClass("collapsible");
    await write(page, { "#panel": "collapsible expanded marked" });
    await expect(panel(page)).toHaveClass("collapsible marked");
    await expect(trigger(page)).toHaveAttribute("aria-expanded", "false");
  });

  test("follows an app that adds and removes the class", async ({ page }) => {
    await mount(page, html());
    for (const extra of ["", " marked"]) {
      await write(page, { "#panel": `collapsible expanded${extra}` });
      await expect(trigger(page)).toHaveAttribute("aria-expanded", "true");
      await write(page, { "#panel": "collapsible" });
      await expect(trigger(page)).toHaveAttribute("aria-expanded", "false");
      await expect(panel(page)).toHaveClass("collapsible");
    }
    await page.click("#trigger");
    await expect(panel(page)).toHaveClass("collapsible expanded");
  });
});

test.describe("collapsible and an app", () => {
  const panel = (page: Page) => page.locator("#panel");
  const expectOpen = async (page: Page, open: boolean) => {
    await expect(page.locator("#trigger")).toHaveAttribute("aria-expanded", String(open));
    if (open) await expect(panel(page)).toHaveClass(/expanded/);
    else await expect(panel(page)).not.toHaveClass(/expanded|expanding|collapsing/);
  };
  test.beforeEach(async ({ page }) => {
    await mount(page, `<button id="trigger">More</button><div id="panel" class="collapsible" data-sp-toggle="#trigger">Text</div>`);
    await panel(page).evaluate((el) => {
      const log: string[] = [];
      for (const type of ["expand", "expanded", "collapse", "collapsed"]) el.addEventListener(`sp-${type}`, () => log.push(type));
      Object.assign(window, { log });
    });
  });

  test("that keeps up with the clicks and then closes it", async ({ page }) => {
    await page.evaluate(() => {
      document.querySelector<HTMLElement>("#trigger")!.click();
      document.querySelector("#panel")!.className = "collapsible expanded";
    });
    await expect.poll(() => page.evaluate(() => (window as any).log)).toEqual(["expand", "expanded"]);
    await expectOpen(page, true);
    await write(page, { "#panel": "collapsible done" });
    await expectOpen(page, false);
    await expect(panel(page)).toHaveClass("collapsible done");
    expect(await page.evaluate(() => (window as any).log)).toEqual(["expand", "expanded"]);
  });

  test("that refuses the click and sets the class itself", async ({ page }) => {
    await panel(page).evaluate((el) => {
      const answer = (type: string, classes: string) =>
        el.addEventListener(type, (e) => {
          e.preventDefault();
          el.className = classes;
        });
      answer("sp-beforeexpand", "collapsible expanded");
      answer("sp-beforecollapse", "collapsible");
    });
    for (const open of [true, false, true]) {
      await page.click("#trigger");
      await expectOpen(page, open);
    }
  });

  test("that closes and opens it again at once", async ({ page }) => {
    await page.click("#trigger");
    await expectOpen(page, true);
    await page.evaluate(async () => {
      const el = document.querySelector("#panel")!;
      el.className = "collapsible";
      await Promise.resolve();
      el.className = "collapsible expanded";
      await new Promise((r) => setTimeout(r, 100));
    });
    await expectOpen(page, true);
    await expect(panel(page)).toHaveAttribute("data-sp-open");
    await expect.poll(async () => (await page.evaluate(() => (window as any).log)).at(-1)).toBe("expanded");
  });

  test("that has a class with the name of another state", async ({ page }) => {
    await page.click("#trigger");
    await expectOpen(page, true);
    await write(page, { "#panel": "collapsible active" });
    await expectOpen(page, true);
  });

  test("that writes twice in a row", async ({ page }) => {
    await page.click("#trigger");
    await expectOpen(page, true);
    await page.evaluate(() => {
      const el = document.querySelector("#panel")!;
      el.className = "collapsible marked";
      el.className = "collapsible";
    });
    await expectOpen(page, true);
  });
});

test.describe("a collapsible", () => {
  const html = (classes: string) => `<main><button id="trigger">More</button><div id="panel" class="${classes}" data-sp-toggle="#trigger">Text</div></main>`;
  const panel = (page: Page) => page.locator("#panel");

  test("closes when its class is written as it was, spaces included", async ({ page }) => {
    await mount(page, html("collapsible "));
    await page.click("#trigger");
    await expect(panel(page)).toHaveClass("collapsible expanded");
    await write(page, { "#panel": "collapsible " });
    await expect(page.locator("#trigger")).toHaveAttribute("aria-expanded", "false");
  });

  test("can be closed as it opens without an animation", async ({ page }) => {
    await mount(page, html("collapsible"));
    await panel(page).evaluate((el) => {
      const { expand, collapse } = (window as any).sp.collapsible(el);
      el.addEventListener("sp-expand", () => collapse());
      expand({ animate: false });
    });
    await expect(panel(page)).toHaveClass("collapsible");
    await expect(panel(page)).not.toHaveAttribute("data-sp-open");
  });

  test("can refuse to close when the method is a listener", async ({ page }) => {
    await mount(page, html("collapsible expanded") + `<button id="close">Close</button>`);
    await panel(page).evaluate((el) => {
      el.addEventListener("sp-beforecollapse", (e) => e.preventDefault());
      document.querySelector("#close")!.addEventListener("click", (window as any).sp.collapsible(el).collapse);
    });
    await page.click("#close");
    await expect(panel(page)).toHaveClass("collapsible expanded");
  });

  test("stays open when its class is written after it left while closing", async ({ page }) => {
    await mount(page, html("collapsible"));
    await page.click("#trigger");
    await expect(panel(page)).toHaveClass("collapsible expanded");
    await page.evaluate(async () => {
      const main = document.querySelector("main")!;
      document.querySelector<HTMLElement>("#trigger")!.click();
      main.remove();
      await new Promise((r) => setTimeout(r, 100));
      document.body.append(main);
    });
    await expect(panel(page)).toHaveClass("collapsible");
    await page.click("#trigger");
    await expect(panel(page)).toHaveClass("collapsible expanded");
    await write(page, { "#panel": "collapsible marked" });
    await expect(panel(page)).toHaveClass("collapsible marked expanded");
  });

  test("closes for an app that opened it as it came back", async ({ page }) => {
    await mount(page, html("collapsible"));
    await page.evaluate(async () => {
      const main = document.querySelector("main")!;
      main.remove();
      await new Promise((r) => setTimeout(r));
      document.body.append(main);
      document.querySelector("#panel")!.className = "collapsible expanded";
    });
    await expect(page.locator("#trigger")).toHaveAttribute("aria-expanded", "true");
    await write(page, { "#panel": "collapsible marked" });
    await expect(page.locator("#trigger")).toHaveAttribute("aria-expanded", "false");
  });

  test("is open when it left the page while opening", async ({ page }) => {
    await mount(page, html("collapsible"));
    await page.evaluate(async () => {
      const main = document.querySelector("main")!;
      document.querySelector<HTMLElement>("#trigger")!.click();
      main.remove();
      await Promise.resolve();
      await Promise.resolve();
      document.body.append(main);
    });
    await expect(panel(page)).toHaveClass("collapsible expanded");
    await page.click("#trigger");
    await expect(panel(page)).toHaveClass("collapsible");
  });
});

test("a dialog can be closed as it opens without an animation", async ({ page }) => {
  await mount(page, `<button id="trigger">Open</button><dialog id="dialog" class="dialog" data-sp-toggle="#trigger">Text</dialog>`);
  const dialog = page.locator("#dialog");
  await dialog.evaluate((el) => {
    const { show, hide } = (window as any).sp.dialog(el);
    el.addEventListener("sp-show", () => hide(), { once: true });
    show({ animate: false });
  });
  await expect(dialog).toHaveClass("dialog");
  await expect(dialog).not.toHaveAttribute("open");
});

test("an accordion leaves the panels that the app opens to the app, until the next click", async ({ page }) => {
  await mount(
    page,
    `<div class="accordion">
      <button id="one-trigger">One</button><div id="one" class="accordion-panel expanded" data-sp-toggle="#one-trigger">1</div>
      <button id="two-trigger">Two</button><div id="two" class="accordion-panel" data-sp-toggle="#two-trigger">2</div>
    </div>`,
  );
  await write(page, { "#two": "accordion-panel expanded" });
  await expect(page.locator("#two-trigger")).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator("#one-trigger")).toHaveAttribute("aria-expanded", "true");
  await page.click("#two-trigger");
  await page.click("#two-trigger");
  await expect(page.locator("#two-trigger")).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator("#one-trigger")).toHaveAttribute("aria-expanded", "false");
});

test.describe("tabs", () => {
  const TABS = `
    <div class="tab-list">
      <button id="one" class="tab active" data-sp-toggle="#panel-one">One</button>
      <button id="two" class="tab" data-sp-toggle="#panel-two">Two</button>
    </div>
    <div id="panel-one" class="tab-content active">1</div>
    <div id="panel-two" class="tab-content">2</div>`;
  const expectSelected = async (page: Page, selected: string, other: string) => {
    await expect(page.locator(`#${selected}`)).toHaveAttribute("aria-selected", "true");
    await expect(page.locator(`#${selected}`)).toHaveClass(/active/);
    await expect(page.locator(`#panel-${selected}`)).toHaveClass(/active/);
    await expect(page.locator(`#${other}`)).toHaveAttribute("aria-selected", "false");
    await expect(page.locator(`#${other}`)).toHaveAttribute("tabindex", "-1");
    await expect(page.locator(`#${other}`)).not.toHaveClass(/active/);
    await expect(page.locator(`#panel-${other}`)).not.toHaveClass(/active/);
  };

  test("keep the picked tab when the classes are written", async ({ page }) => {
    await mount(page, TABS);
    await page.click("#two");
    await write(page, { "#panel-one": "tab-content active marked", "#panel-two": "tab-content marked" });
    await expectSelected(page, "two", "one");
    await write(page, { "#one": "tab active marked", "#two": "tab marked" });
    await expectSelected(page, "two", "one");
  });

  test("follow an app that moves the class", async ({ page }) => {
    await mount(page, TABS);
    await write(page, { "#one": "tab", "#two": "tab active" });
    await expectSelected(page, "two", "one");
    await page.click("#one");
    await write(page, { "#one": "tab active", "#two": "tab" });
    await expectSelected(page, "one", "two");
    await write(page, { "#one": "tab", "#two": "tab active marked" });
    await expectSelected(page, "two", "one");
    await write(page, { "#two": "tab", "#one": "tab active marked" });
    await expectSelected(page, "one", "two");
  });

  test("follow an app that keeps up with the clicks", async ({ page }) => {
    await mount(page, TABS);
    await page.evaluate(() => {
      document.querySelector(".tab-list")!.addEventListener("sp-change", () => {
        document.querySelector("#one")!.className = "tab";
        document.querySelector("#two")!.className = "tab active";
      });
    });
    await page.click("#two");
    await expectSelected(page, "two", "one");
    await write(page, { "#one": "tab active failed", "#two": "tab" });
    await expectSelected(page, "one", "two");
  });

  test("can share their panels with another list", async ({ page }) => {
    const second = TABS.slice(0, TABS.indexOf('<div id="panel-one"')).replace('id="one"', 'id="uno"').replace('id="two"', 'id="dos"');
    await mount(page, TABS + second);
    await page.click("#two");
    await expectSelected(page, "two", "one");
    await page.click("#dos");
    await expectSelected(page, "two", "one");
    await page.click("#uno");
    await expect(page.locator("#panel-one")).toHaveClass(/active/);
    await expect(page.locator("#panel-two")).not.toHaveClass(/active/);
  });

  test("can share their panels when those have a space in their class", async ({ page }) => {
    const list = (n: number) =>
      `<div class="tab-list"><button class="tab active" data-sp-toggle="#one">One</button><button id="two${n}" class="tab" data-sp-toggle="#two">Two</button></div>`;
    await mount(page, `${list(1)}${list(2)}<div id="one" class="tab-content active">1</div><div id="two" class="tab-content ">2</div>`);
    await page.click("#two1");
    await write(page, {});
    await expect(page.locator("#two")).toHaveClass(/active/);
    await expect(page.locator("#one")).not.toHaveClass(/active/);
  });

  test("can share one panel", async ({ page }) => {
    await mount(
      page,
      `<div class="tab-list"><button id="one" class="tab active" data-sp-toggle="#panel">One</button><button id="two" class="tab" data-sp-toggle="#panel">Two</button></div>
       <div id="panel" class="tab-content active">1</div>`,
    );
    await expect(page.locator("#panel")).toHaveClass(/active/);
    await page.click("#two");
    await expect(page.locator("#two")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#panel")).toHaveClass(/active/);
  });

  test("keep the picked tab when the list leaves the page and comes back", async ({ page }) => {
    await mount(page, `<main>${TABS}</main>`);
    await page.click("#two");
    await page.evaluate(async () => {
      const main = document.querySelector("main")!;
      main.remove();
      await new Promise((r) => setTimeout(r, 50));
      document.body.append(main);
    });
    await expectSelected(page, "two", "one");
  });
});

test.describe("sidebar", () => {
  const html = `<button id="trigger">Menu</button><aside id="sidebar" class="sidebar" data-sp-toggle="#trigger"></aside>`;

  test("stays collapsed when its class is written", async ({ page }) => {
    await mount(page, html);
    await page.click("#trigger");
    await expect(page.locator("#sidebar")).toHaveClass("sidebar collapsed");
    await write(page, { "#sidebar": "sidebar marked" });
    await expect(page.locator("#sidebar")).toHaveClass("sidebar marked collapsed");
    await page.click("#trigger");
    await expect(page.locator("#sidebar")).toHaveClass("sidebar marked");
    await expect(page.locator("#trigger")).toHaveAttribute("aria-expanded", "true");
  });

  test("stays collapsed when its class is written during the animation", async ({ page }) => {
    await mount(page, `<style>.sidebar { width: 200px } .collapsed { width: 50px } .collapsing { transition: width 60s }</style>${html}`);
    await page.click("#trigger");
    await expect(page.locator("#sidebar")).toHaveClass(/collapsing/);
    await write(page, { "#sidebar": "sidebar marked" });
    await expect(page.locator("#sidebar")).toHaveClass("sidebar marked collapsed");
    await write(page, { "#sidebar": "sidebar" });
    await expect(page.locator("#sidebar")).toHaveClass("sidebar collapsed");
    await expect(page.locator("#trigger")).toHaveAttribute("aria-expanded", "false");
  });

  test("follows an app that adds the class", async ({ page }) => {
    await mount(page, html);
    await write(page, { "#sidebar": "sidebar collapsed marked" });
    await expect(page.locator("#trigger")).toHaveAttribute("aria-expanded", "false");
    await page.click("#trigger");
    await expect(page.locator("#sidebar")).toHaveClass("sidebar marked");
  });
});

test.describe("a class of the app's own, written just before the state changes", () => {
  const PANEL = `<button id="trigger">More</button><div id="panel" class="collapsible" data-sp-toggle="#trigger">Text</div>`;
  const settle = (page: Page) => page.evaluate(() => new Promise((r) => setTimeout(r, 50)));

  // Refusing after many events ends the loop a failure would leave the page in.
  const mark = (page: Page, selector: string, on: string[], off: string[] = []) =>
    page.locator(selector).evaluate(
      (el, [add, remove]) => {
        let count = 0;
        for (const type of [...add, ...remove]) {
          el.addEventListener(type, (e) => {
            if (++count > 20) return e.preventDefault();
            el.classList.toggle("mine", add.includes(type));
          });
        }
      },
      [on, off],
    );

  for (const [name, on, off] of [
    ["added and removed", ["sp-beforeexpand"], ["sp-beforecollapse"]],
    ["added on closing", ["sp-beforecollapse"], []],
  ] as const) {
    test(`a collapsible keeps toggling, ${name}`, async ({ page }) => {
      await mount(page, PANEL);
      await mark(page, "#panel", [...on], [...off]);
      for (const open of [true, false, true, false]) {
        await page.click("#trigger");
        await settle(page);
        await expect(page.locator("#trigger")).toHaveAttribute("aria-expanded", String(open));
        await expect(page.locator("#panel")).toHaveClass(open ? /expanded/ : /^collapsible( mine)?$/);
      }
    });
  }

  test("a sidebar keeps toggling", async ({ page }) => {
    await mount(page, `<button id="trigger">Menu</button><aside id="side" class="sidebar" data-sp-toggle="#trigger" data-sp-collapse="icon"></aside>`);
    await mark(page, "#side", ["sp-beforeexpand"], ["sp-beforecollapse"]);
    for (const collapsed of [true, false, true, false]) {
      await page.click("#trigger");
      await settle(page);
      await expect(page.locator("#trigger")).toHaveAttribute("aria-expanded", String(!collapsed));
    }
  });

  test("tabs move on step by step", async ({ page }) => {
    const tab = (n: number) => `<button id="t${n}" class="tab${n === 1 ? " active" : ""}" data-sp-toggle="#s${n}">${n}</button>`;
    await mount(page, `<div id="list" class="tab-list">${[1, 2, 3, 4].map(tab).join("")}</div>${[1, 2, 3, 4].map((n) => `<div id="s${n}" class="tab-content">${n}</div>`).join("")}`);
    for (const n of [2, 3, 4]) {
      await page.evaluate((next) => {
        document.querySelector(".tab.active")!.classList.add("done");
        (window as any).sp.tabs(document.querySelector("#list")).select(document.querySelector(`#t${next}`));
      }, n);
      await settle(page);
      await expect(page.locator(".tab[aria-selected=true]")).toHaveId(`t${n}`);
    }
  });
});

test.describe("a method called after the app's own write in the same task", () => {
  const ACCORDION = `<div class="accordion">${["one", "two"].map((id) => `<button id="${id}-trigger">Open</button><div id="${id}" class="accordion-panel" data-sp-toggle="#${id}-trigger">Text</div>`).join("")}</div>`;
  const run = async (page: Page, html: string, code: string) => {
    await mount(page, html);
    await page.evaluate(`{
      const $ = (id) => document.getElementById(id);
      let count = 0;
      const on = (el, type, fn) => el.addEventListener(type, (e) => (++count > 20 ? e.preventDefault() : fn(e)));
      const { collapsible, sidebar, tabs } = sp;
      ${code}
    }`);
    await page.waitForTimeout(100);
  };
  const expanded = (page: Page) => page.locator("[aria-expanded]").evaluateAll((els) => els.map((el) => el.getAttribute("aria-expanded")).join());

  for (const [name, start, code, open] of [
    ["expand", "expanded", "$('panel').classList.remove('expanded'); collapsible($('panel')).expand()", true],
    ["collapse", "", "$('panel').classList.add('expanded'); collapsible($('panel')).collapse()", false],
    [
      "expand and collapse, around a class of its own",
      "",
      "on($('panel'), 'sp-expand', () => $('panel').classList.add('mine')); on($('panel'), 'sp-beforecollapse', () => $('panel').classList.remove('mine')); collapsible($('panel')).expand(); collapsible($('panel')).collapse()",
      false,
    ],
  ] as const) {
    test(`wins in a collapsible (${name})`, async ({ page }) => {
      await run(page, `<button id="trigger">More</button><div id="panel" class="collapsible ${start}" data-sp-toggle="#trigger">Text</div>`, code);
      expect(await expanded(page)).toBe(String(open));
      await expect(page.locator("#panel")).toHaveClass(open ? /expanded/ : /^collapsible$/);
    });
  }

  for (const name of ["expanded", "mine"]) {
    test(`wins in an accordion where the app adds "${name}" before each panel opens`, async ({ page }) => {
      await run(
        page,
        ACCORDION,
        `for (const el of [$("one"), $("two")]) {
          on(el, "sp-beforeexpand", () => el.classList.add("${name}"));
          on(el, "sp-beforecollapse", () => el.classList.remove("mine"));
        }
        for (const el of [$("one"), $("two")]) collapsible(el).expand();`,
      );
      expect(await expanded(page)).toBe("false,true");
    });
  }

  for (const [start, code, open] of [
    ["collapsed", "$('side').classList.remove('collapsed'); sidebar($('side')).collapse()", false],
    ["", "$('side').classList.add('collapsed'); sidebar($('side')).expand()", true],
  ] as const) {
    test(`wins in a sidebar that ${open ? "expands" : "collapses"}`, async ({ page }) => {
      await run(page, `<button id="trigger">Menu</button><aside id="side" class="sidebar ${start}" data-sp-toggle="#trigger"></aside>`, code);
      expect(await expanded(page)).toBe(String(open));
      await expect(page.locator("#side")).toHaveClass(open ? "sidebar" : "sidebar collapsed");
    });
  }

  test("wins in tabs", async ({ page }) => {
    const tab = (n: number) => `<button id="t${n}" class="tab${n === 1 ? " active" : ""}" data-sp-toggle="#s${n}">${n}</button>`;
    await run(
      page,
      `<div id="list" class="tab-list">${[1, 2, 3].map(tab).join("")}</div>${[1, 2, 3].map((n) => `<div id="s${n}" class="tab-content">${n}</div>`).join("")}`,
      "tabs($('list')).select($('t2')); $('t2').classList.remove('active'); $('t1').classList.add('active'); tabs($('list')).select($('t3'))",
    );
    await expect(page.locator(".tab[aria-selected=true]")).toHaveId("t3");
    await expect(page.locator(".tab.active")).toHaveId("t3");
  });
});

test.describe("an app that asks a server before it sets the class", () => {
  for (const [name, html, base, on, off, state] of [
    ["collapsible", `<button class="t">More</button><div class="collapsible" data-sp-toggle=".t">Text</div>`, "collapsible", "expand", "collapse", "expanded"],
    ["sidebar", `<button class="t">Menu</button><aside class="sidebar" data-sp-toggle=".t"></aside>`, "sidebar", "collapse", "expand", "collapsed"],
  ]) {
    test(`isn't asked again by its own answers (${name})`, async ({ page }) => {
      await mount(page, html);
      await page.evaluate(async ([base, on, off, state]) => {
        const el = document.querySelector<HTMLElement>(`.${base}`)!;
        const answer = (value: string) => () => {
          (window as any).asked = ((window as any).asked ?? 0) + 1;
          if ((window as any).asked < 20) setTimeout(() => (el.className = value), 100);
        };
        el.addEventListener(`sp-${on}`, answer(`${base} ${state}`));
        el.addEventListener(`sp-${off}`, answer(base));
        const trigger = document.querySelector<HTMLElement>(".t")!;
        trigger.click();
        await new Promise((r) => setTimeout(r, 50));
        trigger.click();
        await new Promise((r) => setTimeout(r, 600));
      }, [base, on, off, state]);
      expect(await page.evaluate(() => (window as any).asked)).toBe(2);
      await expect(page.locator(".t")).toHaveAttribute("aria-expanded", String(name === "sidebar"));
      await expect(page.locator(`.${base}`)).toHaveClass(base);
    });
  }

  test("isn't asked again by its own answers (accordion)", async ({ page }) => {
    await mount(page, `<div class="accordion">${["one", "two"].map((id) => `<button id="${id}-trigger">Open</button><div id="${id}" class="accordion-panel" data-sp-toggle="#${id}-trigger">Text</div>`).join("")}</div>`);
    await page.evaluate(async () => {
      let open = "";
      let asked = 0;
      const ask = (id: string) => {
        open = id;
        Object.assign(window, { asked: ++asked });
        if (asked > 20) return;
        setTimeout(() => document.querySelectorAll(".accordion-panel").forEach((el) => (el.className = `accordion-panel${el.id === id ? " expanded" : ""}`)), 100);
      };
      document.addEventListener("sp-expand", (e) => ask((e.target as HTMLElement).id));
      document.addEventListener("sp-collapse", (e) => (e.target as HTMLElement).id === open && ask(""));
      for (const id of ["one", "two"]) {
        document.getElementById(`${id}-trigger`)!.click();
        await new Promise((r) => setTimeout(r, 50));
      }
      await new Promise((r) => setTimeout(r, 600));
    });
    expect(await page.evaluate(() => (window as any).asked)).toBe(3);
    await expect(page.locator("#one-trigger")).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("#two-trigger")).toHaveAttribute("aria-expanded", "true");
  });
});

test("command keeps its highlight when the classes are written", async ({ page }) => {
  await mount(
    page,
    `<div class="command"><input id="input"><div class="command-list">
      <button id="a" class="command-item">A</button><button id="b" class="command-item">B</button><button id="c" class="command-item">C</button>
    </div></div>`,
  );
  await page.focus("#input");
  await page.keyboard.press("ArrowDown");
  await expect(page.locator("#b")).toHaveClass(/active/);
  await write(page, { "#a": "command-item marked", "#b": "command-item marked" });
  await expect(page.locator("#b")).toHaveClass("command-item marked active");
  await page.keyboard.press("ArrowDown");
  await expect(page.locator(".command-item.active")).toHaveText("C");
});

test("command follows an app that moves the highlight", async ({ page }) => {
  await mount(
    page,
    `<div class="command"><input><div class="command-list"><button id="a" class="command-item">A</button><button id="b" class="command-item">B</button></div></div>`,
  );
  await page.evaluate(() => {
    document.querySelector(".command")!.addEventListener("sp-select", (e) => Object.assign(window, { picked: (e as CustomEvent).detail.value }));
  });
  await write(page, { "#a": "command-item", "#b": "command-item active" });
  await expect(page.locator(".command-item.active")).toHaveText("B");
  await page.focus("input");
  await page.keyboard.press("Enter");
  expect(await page.evaluate(() => (window as any).picked)).toBe("B");
});

test.describe("carousel", () => {
  const CAROUSEL = `
    <div id="carousel" class="carousel carousel-fade">
      <div class="carousel-content">
        <div id="one" class="carousel-item active">1</div>
        <div id="two" class="carousel-item">2</div>
        <div id="three" class="carousel-item">3</div>
      </div>
      <button id="next" class="carousel-next">Next</button>
      <div class="carousel-pagination"><button id="dot-one" class="dot active"></button><button id="dot-two" class="dot"></button><button class="dot"></button></div>
    </div>`;
  const expectSlide = async (page: Page, index: number) => {
    await expect(page.locator(".carousel-item.active")).toHaveText(String(index + 1));
    await expect(page.locator(".carousel-item:not([inert])")).toHaveText(String(index + 1));
    await expect(page.locator(".dot.active")).toHaveCount(1);
    await expect(page.locator(".dot").nth(index)).toHaveClass(/active/);
    expect(await page.locator("#carousel").evaluate((el) => (window as any).sp.carousel(el).index())).toBe(index);
  };
  const countChanges = (page: Page) =>
    page.evaluate(() => {
      Object.assign(window, { changes: 0 });
      document.addEventListener("sp-change", () => (window as any).changes++);
    });

  test("keeps the slide in view when the classes are written", async ({ page }) => {
    await mount(page, CAROUSEL);
    await page.click("#next");
    await countChanges(page);
    await write(page, { "#two": "carousel-item marked" });
    await expectSlide(page, 1);
    await write(page, { "#one": "carousel-item active marked", "#two": "carousel-item", "#three": "carousel-item marked" });
    await expectSlide(page, 1);
    await write(page, { "#one": "carousel-item active changed", "#two": "carousel-item" });
    await expectSlide(page, 1);
    await write(page, { "#dot-one": "dot active marked", "#dot-two": "dot marked" });
    await expectSlide(page, 1);
    expect(await page.evaluate(() => (window as any).changes)).toBe(0);
  });

  test("follows an app that moves the class, without telling it", async ({ page }) => {
    await mount(page, CAROUSEL);
    await countChanges(page);
    await write(page, { "#one": "carousel-item", "#three": "carousel-item active" });
    await expectSlide(page, 2);
    await write(page, { "#one": "carousel-item active", "#three": "carousel-item" });
    await expectSlide(page, 0);
    expect(await page.evaluate(() => (window as any).changes)).toBe(0);
    await page.click("#next");
    await expectSlide(page, 1);
  });

  test("shows a new slide that the app marked", async ({ page }) => {
    await mount(page, CAROUSEL);
    await page.evaluate(() => {
      document.querySelector("#one")!.className = "carousel-item";
      document.querySelector(".carousel-content")!.insertAdjacentHTML("beforeend", '<div class="carousel-item active">4</div>');
      document.querySelector(".carousel-pagination")!.insertAdjacentHTML("beforeend", '<button class="dot"></button>');
    });
    await expectSlide(page, 3);
  });

  test("shows a new slide that is marked after it was added", async ({ page }) => {
    await mount(page, CAROUSEL);
    await countChanges(page);
    await page.evaluate(() => {
      document.querySelector("#one")!.className = "carousel-item";
      const slide = Object.assign(document.createElement("div"), { textContent: "4" });
      document.querySelector(".carousel-content")!.append(slide);
      slide.className = "carousel-item active";
      document.querySelector(".carousel-pagination")!.insertAdjacentHTML("beforeend", '<button class="dot"></button>');
    });
    await expectSlide(page, 3);
    expect(await page.evaluate(() => (window as any).changes)).toBe(1);
  });

  test("stays on its slide when a marked one is added to the marked one it has", async ({ page }) => {
    await mount(page, CAROUSEL);
    await page.click("#next");
    await page.evaluate(() => document.querySelector(".carousel-content")!.insertAdjacentHTML("beforeend", '<div id="four" class="carousel-item active">4</div>'));
    await expect(page.locator("#four")).toHaveAttribute("inert");
    await expectSlide(page, 1);
  });

  test("leaves the slides of a carousel inside it alone", async ({ page }) => {
    const inner = '<div id="inner" class="carousel carousel-fade"><div class="carousel-content"><div class="carousel-item active">A</div><div class="carousel-item">B</div></div></div>';
    await mount(page, `<div id="outer" class="carousel carousel-fade"><div class="carousel-content"><div class="carousel-item active">1</div><div class="carousel-item">${inner}</div></div><button id="next" class="carousel-next">Next</button></div>`);
    await page.click("#next");
    await expect(page.locator("#inner .carousel-item.active")).toHaveText("A");
    expect(await page.locator("#outer").evaluate((el) => (window as any).sp.carousel(el).count())).toBe(2);
  });

  test("keeps the current dot of a scrolling carousel", async ({ page }) => {
    await mount(page, CAROUSEL.replace(" carousel-fade", "").replace('class="carousel-content"', 'class="carousel-content" style="display: flex; width: 100px; overflow-x: auto"').replaceAll('class="carousel-item', 'style="flex: 0 0 100%" class="carousel-item'));
    await page.click("#next");
    await expect(page.locator("#dot-two")).toHaveClass("dot active");
    await write(page, { "#dot-one": "dot active marked", "#dot-two": "dot marked" });
    await expect(page.locator("#dot-one")).toHaveClass("dot marked");
    await expect(page.locator("#dot-two")).toHaveClass("dot marked active");
  });
});
