import { test, expect, type Page } from "@playwright/test";

// The harness has no CSS, so the fixtures carry inline scroll geometry:
// a 200px viewport over 80px items, gap 0.

test.beforeEach(async ({ page }) => {
  await page.goto("/index.html");
});

async function mount(page: Page, html: string) {
  await page.evaluate(async (markup) => {
    document.body.innerHTML = markup;
    await new Promise((r) => requestAnimationFrame(() => r(null)));
  }, html);
}

function fixture({
  attrs = "",
  items = 5,
  anchors = [] as number[],
} = {}): string {
  const rows = Array.from({ length: items }, (_, i) => {
    const anchor = anchors.includes(i) ? " data-sp-anchor" : "";
    return `<div class="message-scroller-item" id="m${i + 1}"${anchor} style="height:80px">${i + 1}</div>`;
  }).join("");
  return `
  <div class="message-scroller" id="c" ${attrs} style="position:relative;height:200px">
    <div class="message-scroller-viewport" style="height:200px;overflow-y:auto;overflow-anchor:none">
      <div class="message-scroller-content" style="display:flex;flex-direction:column;gap:0px">${rows}</div>
    </div>
    <button class="message-scroller-button" id="end-button">Down</button>
    <button class="message-scroller-button message-scroller-button-start" id="start-button">Up</button>
  </div>`;
}

const scrollTop = (page: Page) =>
  page.evaluate(
    () => document.querySelector(".message-scroller-viewport")!.scrollTop,
  );

const append = (page: Page, id: string, anchor = false) =>
  page.evaluate(
    ([itemId, isAnchor]) => {
      const item = document.createElement("div");
      item.className = "message-scroller-item";
      item.id = itemId as string;
      item.style.height = "80px";
      if (isAnchor) item.setAttribute("data-sp-anchor", "");
      document
        .querySelector(".message-scroller-content")!
        .insertBefore(
          item,
          document.querySelector(".message-scroller-content [aria-hidden]"),
        );
    },
    [id, anchor] as const,
  );

test("wires viewport and content and creates the spacer", async ({ page }) => {
  await mount(page, fixture());
  const viewport = page.locator(".message-scroller-viewport");
  await expect(viewport).toHaveRole("region");
  await expect(viewport).toHaveAttribute("aria-label", "Messages");
  await expect(viewport).toHaveAttribute("tabindex", "0");
  await expect(page.locator(".message-scroller-content")).toHaveRole("log");
  await expect(
    page.locator(".message-scroller-content [aria-hidden]"),
  ).toHaveCount(1);
});

test("opens at the end by default", async ({ page }) => {
  await mount(page, fixture());
  await expect.poll(() => scrollTop(page)).toBe(200);
});

test("data-sp-position start opens at the top", async ({ page }) => {
  await mount(page, fixture({ attrs: 'data-sp-position="start"' }));
  await expect.poll(() => scrollTop(page)).toBe(0);
});

test("data-sp-scrollable reflects the reachable edges", async ({ page }) => {
  await mount(page, fixture());
  await expect(page.locator("#c")).toHaveAttribute("data-sp-scrollable", "start");
  await page.evaluate(() => {
    document.querySelector(".message-scroller-viewport")!.scrollTop = 100;
  });
  await expect(page.locator("#c")).toHaveAttribute(
    "data-sp-scrollable",
    "start end",
  );
  await mount(page, fixture({ items: 2 }));
  await expect(page.locator("#c")).not.toHaveAttribute(
    "data-sp-scrollable",
    /./,
  );
});

test("follows appended messages with data-sp-auto-scroll", async ({ page }) => {
  await mount(page, fixture({ attrs: "data-sp-auto-scroll" }));
  await expect.poll(() => scrollTop(page)).toBe(200);
  await append(page, "m6");
  await expect.poll(() => scrollTop(page)).toBe(280);
});

test("a wheel up releases following and the bottom edge resumes it", async ({
  page,
}) => {
  await mount(page, fixture({ attrs: "data-sp-auto-scroll" }));
  await expect.poll(() => scrollTop(page)).toBe(200);
  await page.evaluate(() => {
    const viewport = document.querySelector(".message-scroller-viewport")!;
    viewport.dispatchEvent(new WheelEvent("wheel", { deltaY: -100 }));
    viewport.scrollTop = 40;
  });
  await append(page, "m6");
  await page.waitForTimeout(100);
  expect(await scrollTop(page)).toBe(40);
  await page.evaluate(() => {
    const viewport = document.querySelector(".message-scroller-viewport")!;
    viewport.scrollTop = viewport.scrollHeight;
  });
  await page.waitForTimeout(100);
  await append(page, "m7");
  await expect.poll(() => scrollTop(page)).toBe(360);
});

test("a wheel up is not undone by a message that grows before the scroll", async ({ page }) => {
  await mount(page, fixture({ attrs: "data-sp-auto-scroll" }));
  const [before, after] = await page.evaluate(async () => {
    const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)));
    const viewport = document.querySelector(".message-scroller-viewport")!;
    const last = document.querySelector<HTMLElement>("#m5")!;
    const top = viewport.scrollTop;
    viewport.dispatchEvent(new WheelEvent("wheel", { deltaY: -60 }));
    viewport.dispatchEvent(new Event("scroll"));
    await frame();
    await frame();
    last.style.height = "100px";
    await frame();
    await frame();
    return [top, viewport.scrollTop];
  });
  expect(before).toBe(200);
  expect(after).toBeLessThanOrEqual(200);
});

for (const [what, attrs, anchor] of [
  ["following", "data-sp-auto-scroll", false],
  ["a pinned turn", "", true],
] as const) {
  test(`a wheel up that scrolls something in a message keeps ${what}`, async ({ page }) => {
    await mount(page, fixture({ attrs, items: 4 }));
    await append(page, "m5", anchor);
    await append(page, "reply");
    await expect.poll(() => scrollTop(page)).toBeGreaterThan(0);
    const mode = () => page.evaluate(() => (window as any).sp.messageScroller(document.querySelector("#c"))._mode);
    const before = await mode();
    await page.evaluate(() => {
      const reply = document.querySelector<HTMLElement>("#reply")!;
      reply.innerHTML = `<div id="code" style="height:40px;overflow:auto"><div style="height:600px"></div></div>`;
      reply.querySelector("#code")!.scrollTop = 300;
    });
    await page.hover("#code");
    for (const height of [100, 120, 140]) {
      await page.mouse.wheel(0, -20);
      await page.evaluate((px) => (document.querySelector<HTMLElement>("#reply")!.style.height = `${px}px`), height);
    }
    await expect.poll(() => page.evaluate(() => document.querySelector("#code")!.scrollTop)).toBeLessThan(300);
    await expect.poll(mode).toBe(before);
    if (!anchor) await expect.poll(() => scrollTop(page)).toBe(5 * 80 + 140 - 200);
  });
}

test("a wheel up at the top after scrolling there leaves the reader there", async ({ page }) => {
  await mount(page, fixture({ attrs: "data-sp-auto-scroll" }));
  await expect.poll(() => scrollTop(page)).toBe(200);
  await page.evaluate(async () => {
    const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)));
    const viewport = document.querySelector(".message-scroller-viewport")!;
    const wheel = () => viewport.dispatchEvent(new WheelEvent("wheel", { deltaY: -200 }));
    wheel();
    viewport.scrollTop = 0;
    await frame();
    wheel();
    await frame();
    wheel();
  });
  // Longer than the pause after a wheel.
  await page.waitForTimeout(400);
  expect(await scrollTop(page)).toBe(0);
});

test("the end button activates away from the end and scrolls back", async ({
  page,
}) => {
  await mount(page, fixture());
  const button = page.locator("#end-button");
  await expect(button).not.toHaveClass(/active/);
  await page.evaluate(() => {
    document.querySelector(".message-scroller-viewport")!.scrollTop = 0;
  });
  await expect(button).toHaveClass(/active/);
  await button.click();
  await expect.poll(() => scrollTop(page)).toBe(200);
  await expect(button).not.toHaveClass(/active/);
});

test("prepending keeps the reader's position", async ({ page }) => {
  await mount(page, fixture());
  await page.evaluate(() => {
    document.querySelector(".message-scroller-viewport")!.scrollTop = 80;
  });
  await page.waitForTimeout(50);
  await page.evaluate(() => {
    const item = document.createElement("div");
    item.className = "message-scroller-item";
    item.id = "m0";
    item.style.height = "80px";
    const content = document.querySelector(".message-scroller-content")!;
    content.insertBefore(item, content.firstChild);
  });
  await expect.poll(() => scrollTop(page)).toBe(160);
});

for (const [name, open, close] of [
  ["plain rows", '<div style="height:80px"', "</div>"],
  ["groups of messages", '<div class="message-group" style="height:80px"><div class="message-scroller-item"', "</div></div>"],
]) {
  test(`prepending keeps the reader's position with ${name}`, async ({ page }) => {
    const rows = (ids: string[]) => ids.map((id) => `${open} id="${id}">${id}${close}`).join("");
    await mount(page, fixture({ items: 0 }).replace("gap:0px\">", `$&${rows(["a", "b", "c", "d", "e"])}`));
    await page.evaluate(() => (document.querySelector(".message-scroller-viewport")!.scrollTop = 0));
    await page.waitForTimeout(50);
    await page.evaluate((html) => document.querySelector(".message-scroller-content")!.insertAdjacentHTML("afterbegin", html), rows(["y", "z"]));
    await expect.poll(() => scrollTop(page)).toBe(160);
  });
}

for (const more of [true, false]) {
  test(`a "load older" button in the list keeps the reader's position (${more ? "replaced" : "removed"})`, async ({ page }) => {
    await mount(page, fixture());
    await page.evaluate(async (again) => {
      const content = document.querySelector(".message-scroller-content")!;
      const row = (id: string) => `<div class="message-scroller-item" id="${id}" style="height:80px">${id}</div>`;
      content.insertAdjacentHTML("afterbegin", row("older"));
      await new Promise((r) => setTimeout(r, 50));
      const viewport = document.querySelector(".message-scroller-viewport")!;
      viewport.scrollTop = 0;
      viewport.dispatchEvent(new Event("scroll"));
      await new Promise((r) => setTimeout(r, 50));
      document.getElementById("older")!.outerHTML = (again ? row("older") : "") + row("a") + row("b") + row("c");
    }, more);
    const top = () =>
      page.evaluate(() => document.getElementById("m1")!.getBoundingClientRect().top - document.querySelector("#c")!.getBoundingClientRect().top);
    await page.waitForTimeout(100);
    expect(await top()).toBe(80);
  });
}

for (const [name, older] of [["several messages", ["a", "b", "c"]], ["one message", ["a"]]] as const) {
  for (const stays of [true, false]) {
    test(`a plain button above the messages: ${name}, the button ${stays ? "stays" : "goes"}`, async ({ page }) => {
      await mount(page, fixture().replace('<div class="message-scroller-item" id="m1"', '<button id="older" style="height:40px">Older</button>$&'));
      const top = () =>
        page.evaluate(() => document.getElementById("m1")!.getBoundingClientRect().top - document.querySelector("#c")!.getBoundingClientRect().top);
      await page.evaluate(() => (document.querySelector(".message-scroller-viewport")!.scrollTop = 0));
      await page.waitForTimeout(50);
      expect(await top()).toBe(40);
      await page.evaluate(([ids, keep]) => {
        const button = document.getElementById("older")!;
        button.insertAdjacentHTML("afterend", ids.map((id) => `<div class="message-scroller-item" id="${id}" style="height:120px">${id}</div>`).join(""));
        if (!keep) button.remove();
      }, [older, stays] as const);
      await page.waitForTimeout(100);
      expect(await top()).toBe(40);
    });
  }
}

test("placeholders replaced by messages aren't history, with a marker at the end", async ({ page }) => {
  await mount(page, fixture({ attrs: 'data-sp-position="start"', items: 2 }).replace("</div></div>\n    </div>", "</div><div id=\"end\"></div></div>\n    </div>"));
  await expect(page.locator("#end")).toHaveCount(1);
  await page.evaluate(() => {
    document.querySelectorAll(".message-scroller-item").forEach((el) => el.remove());
    document.getElementById("end")!.insertAdjacentHTML(
      "beforebegin",
      Array.from({ length: 10 }, (_, i) => `<div class="message-scroller-item" id="n${i}" style="height:80px">${i}</div>`).join(""),
    );
  });
  await page.waitForTimeout(100);
  expect(await scrollTop(page)).toBe(0);
});

test("a page put back from its HTML has one spacer", async ({ page }) => {
  await mount(page, fixture({ attrs: "data-sp-auto-scroll" }));
  await append(page, "turn", true);
  const spacers = page.locator(".message-scroller-content > [aria-hidden]");
  await expect.poll(() => spacers.evaluateAll((all) => all.map((el) => (el as HTMLElement).style.height))).toEqual(["56px"]);
  for (let i = 0; i < 2; i++) {
    await page.evaluate(() => (document.body.innerHTML = String(document.body.innerHTML)));
    await page.waitForTimeout(100);
    await expect(spacers).toHaveCount(1);
    expect(await page.evaluate(() => document.querySelector(".message-scroller-content")!.lastElementChild!.matches("[aria-hidden]"))).toBe(true);
  }
});

test("removing the first item doesn't scroll", async ({ page }) => {
  await mount(page, fixture({ items: 8 }));
  await page.evaluate(() => (document.querySelector(".message-scroller-viewport")!.scrollTop = 160));
  await page.waitForTimeout(50);
  await page.evaluate(() => document.getElementById("m1")!.remove());
  await page.waitForTimeout(100);
  expect(await scrollTop(page)).toBe(160);
});

test("an appended anchor pins to the top with the previous item peeking", async ({
  page,
}) => {
  await mount(page, fixture({ attrs: "data-sp-auto-scroll" }));
  await expect.poll(() => scrollTop(page)).toBe(200);
  await append(page, "turn", true);
  await expect.poll(() => scrollTop(page)).toBe(336);
  const spacer = await page.evaluate(() => {
    const el = document.querySelector<HTMLElement>(
      ".message-scroller-content [aria-hidden]",
    )!;
    return { hidden: el.hidden, height: el.style.height };
  });
  expect(spacer).toEqual({ hidden: false, height: "56px" });
});

test("dragging the scrollbar releases a pinned turn", async ({ page }) => {
  await mount(page, fixture({ attrs: "data-sp-auto-scroll" }));
  await expect.poll(() => scrollTop(page)).toBe(200);
  await append(page, "turn", true);
  await expect.poll(() => scrollTop(page)).toBe(336);
  const grow = (height: number) => page.evaluate((h) => (document.getElementById("turn")!.style.height = `${h}px`), height);
  await grow(100);
  await page.waitForTimeout(50);
  expect(await scrollTop(page)).toBe(336);
  await page.evaluate(() => (document.querySelector(".message-scroller-viewport")!.scrollTop = 40));
  await page.waitForTimeout(50);
  await grow(120);
  await page.waitForTimeout(50);
  expect(await scrollTop(page)).toBe(40);
});

test("dragging the scrollbar releases a pinned turn while it grows", async ({ page }) => {
  await mount(page, fixture({ attrs: "data-sp-auto-scroll" }));
  await append(page, "turn", true);
  await expect.poll(() => scrollTop(page)).toBe(336);
  await page.evaluate(async () => {
    const viewport = document.querySelector(".message-scroller-viewport")!;
    const turn = document.getElementById("turn")!;
    for (let i = 1; i <= 20; i++) {
      turn.style.height = `${80 + i * 4}px`;
      viewport.scrollTop = 336 - i * 10;
      await new Promise(requestAnimationFrame);
    }
  });
  await page.waitForTimeout(50);
  expect(await scrollTop(page)).toBe(136);
});

test("a pinned turn stays pinned when a card in the reply makes way for a line", async ({ page }) => {
  await mount(page, fixture({ attrs: "data-sp-auto-scroll" }));
  await append(page, "turn", true);
  await page.evaluate(() => {
    const turn = document.getElementById("turn")!;
    turn.innerHTML = '<div style="height:120px"></div>';
    turn.style.height = "auto";
  });
  await expect(page.locator("[data-sp-clone]")).toHaveCSS("height", "16px");
  await expect.poll(() => scrollTop(page)).toBe(336);
  await page.evaluate(async () => {
    const turn = document.getElementById("turn")!;
    turn.innerHTML = '<div style="height:20px" tabindex="-1">Approved</div>';
    turn.querySelector<HTMLElement>("div")!.focus();
    await new Promise((done) => setTimeout(done));
    turn.insertAdjacentHTML("beforeend", '<div style="height:110px">Next step</div>');
  });
  await page.waitForTimeout(100);
  expect(await scrollTop(page)).toBe(336);
  await expect(page.locator("#end-button")).not.toHaveClass(/active/);
});

test("a pinned turn stays pinned when older messages change height", async ({ page }) => {
  await mount(page, fixture({ attrs: "data-sp-auto-scroll" }).replace("overflow-anchor:none", "padding-bottom:24px"));
  await append(page, "turn", true);
  const top = () => page.evaluate(() => document.getElementById("turn")!.getBoundingClientRect().top - document.querySelector("#c")!.getBoundingClientRect().top);
  await expect.poll(top).toBe(64);
  for (const [id, height] of [["m1", 40], ["turn", 100], ["m2", 120], ["turn", 110]]) {
    await page.evaluate(([i, h]) => (document.getElementById(i as string)!.style.height = `${h}px`), [id, height]);
    await page.waitForTimeout(50);
    expect(await top()).toBe(64);
  }
});

test("a pinned turn stays pinned when the layout above it reflows", async ({ page }) => {
  await mount(page, fixture({ attrs: "data-sp-auto-scroll" }).replace("overflow-anchor:none", "padding-bottom:24px"));
  await append(page, "turn", true);
  const top = () => page.evaluate(() => document.getElementById("turn")!.getBoundingClientRect().top - document.querySelector("#c")!.getBoundingClientRect().top);
  await expect.poll(top).toBe(64);
  await page.evaluate(() => {
    for (const id of ["m1", "m2", "m5"]) document.getElementById(id)!.style.height = "110px";
    document.querySelector(".message-scroller-viewport")!.scrollTop += 2;
  });
  await expect.poll(top).toBe(64);
  await page.evaluate(() => (document.getElementById("turn")!.style.height = "100px"));
  await page.waitForTimeout(50);
  expect(await top()).toBe(64);
});

for (const attrs of ["", "data-sp-auto-scroll"]) {
  for (const away of [false, true]) {
    test(`removing a pinned turn takes its room along ${attrs}${away ? " after scrolling away" : ""}`, async ({ page }) => {
      await mount(page, fixture({ attrs, items: 2 }));
      await append(page, "turn", true);
      const spacer = page.locator(".message-scroller-content [aria-hidden]");
      await expect(spacer).toBeVisible();
      if (away) {
        await page.locator(".message-scroller-viewport").hover();
        await page.mouse.wheel(0, -400);
        await expect.poll(() => scrollTop(page)).toBe(0);
      }
      await page.evaluate(() => document.getElementById("turn")!.remove());
      await expect(spacer).toBeHidden();
      await expect.poll(() => scrollTop(page)).toBe(0);
      await append(page, "next", true);
      await expect(spacer).toBeVisible();
      await expect.poll(() => scrollTop(page)).toBe(96);
    });
  }
}

test("a pinned turn that renders again keeps its place", async ({ page }) => {
  await mount(page, fixture({ items: 2 }));
  await append(page, "turn", true);
  await expect.poll(() => scrollTop(page)).toBe(96);
  await page.evaluate(() => {
    const turn = document.getElementById("turn")!;
    turn.replaceWith(turn.cloneNode(true));
  });
  await expect(page.locator(".message-scroller-content [aria-hidden]")).toBeVisible();
  expect(await scrollTop(page)).toBe(96);
});

test("a pinned turn that renders again still makes way for its reply", async ({ page }) => {
  await mount(page, fixture({ attrs: "data-sp-auto-scroll", items: 2 }));
  await append(page, "turn", true);
  await expect.poll(() => scrollTop(page)).toBe(96);
  await page.evaluate(() => {
    const turn = document.getElementById("turn")!;
    turn.replaceWith(turn.cloneNode(true));
  });
  await append(page, "reply");
  await page.evaluate(() => (document.getElementById("reply")!.style.height = "600px"));
  await expect(page.locator(".message-scroller-content [aria-hidden]")).toBeHidden();
  await expect.poll(() => scrollTop(page)).toBe(640);
});

test("removing a pinned turn with a long reply keeps the reader's place", async ({ page }) => {
  await mount(page, fixture({ attrs: "data-sp-auto-scroll", items: 2 }));
  await page.evaluate(() => {
    const row = (id: string, height: number, attrs = "") => `<div class="message-scroller-item" id="${id}" ${attrs} style="height:${height}px"></div>`;
    document.querySelector(".message-scroller-content [aria-hidden]")!.insertAdjacentHTML("beforebegin", row("turn", 80, "data-sp-anchor") + row("reply", 900));
  });
  await expect.poll(() => scrollTop(page)).toBe(96);
  await page.evaluate(() => document.getElementById("turn")!.remove());
  await page.waitForTimeout(150);
  expect(await scrollTop(page)).toBe(96);
});

test("removing a pinned turn while older messages load takes its room along", async ({ page }) => {
  await mount(page, fixture({ items: 2 }));
  await append(page, "turn", true);
  await expect.poll(() => scrollTop(page)).toBe(96);
  await page.evaluate(() => {
    document.getElementById("turn")!.remove();
    document.getElementById("m1")!.insertAdjacentHTML("beforebegin", '<div class="message-scroller-item" id="older" style="height:80px"></div>');
  });
  await expect(page.locator(".message-scroller-content [aria-hidden]")).toBeHidden();
});

test("scrollToMessage jumps to the item", async ({ page }) => {
  await mount(page, fixture());
  await page.evaluate(() =>
    window.sp.messageScroller(document.querySelector("#c")!)?.scrollToMessage("m3"),
  );
  await expect.poll(() => scrollTop(page)).toBe(160);
});

test("a navigation key releases following", async ({ page }) => {
  await mount(page, fixture({ attrs: "data-sp-auto-scroll" }));
  await expect.poll(() => scrollTop(page)).toBe(200);
  await page.evaluate(() => {
    const viewport = document.querySelector<HTMLElement>(
      ".message-scroller-viewport",
    )!;
    viewport.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp" }));
    viewport.scrollTop = 40;
  });
  await append(page, "m6");
  await page.waitForTimeout(100);
  expect(await scrollTop(page)).toBe(40);
});

test("scrolling down at the end keeps following", async ({ page }) => {
  await mount(page, fixture({ attrs: "data-sp-auto-scroll" }));
  await expect.poll(() => scrollTop(page)).toBe(200);
  await page.locator(".message-scroller-viewport").hover();
  await page.mouse.wheel(0, 100);
  await append(page, "m6");
  await expect.poll(() => scrollTop(page)).toBe(280);
  await page.locator(".message-scroller-viewport").press("End");
  await append(page, "m7");
  await expect.poll(() => scrollTop(page)).toBe(360);
});

test("scrolling down at the end after scrollToMessage follows again", async ({ page }) => {
  await mount(page, fixture({ attrs: "data-sp-auto-scroll" }));
  await page.evaluate(() => {
    const scroller = (window as any).sp.messageScroller(document.getElementById("c"));
    scroller.scrollToStart();
    scroller.scrollToMessage("m5");
  });
  await expect.poll(() => scrollTop(page)).toBe(320);
  await page.locator(".message-scroller-viewport").hover();
  await page.mouse.wheel(0, 100);
  await page.waitForTimeout(250);
  await append(page, "m6");
  await expect.poll(() => scrollTop(page)).toBe(280);
});

test("scrolling down keeps following when the last message just grew", async ({ page }) => {
  await mount(page, fixture({ attrs: "data-sp-auto-scroll" }));
  await expect.poll(() => scrollTop(page)).toBe(200);
  // Wheel lands before the ResizeObserver has caught up with the new height.
  await page.evaluate(() => {
    document.querySelector<HTMLElement>("#m5")!.style.height = "160px";
    document.querySelector(".message-scroller-viewport")!.dispatchEvent(new WheelEvent("wheel", { deltaY: 1 }));
  });
  await expect.poll(() => scrollTop(page)).toBe(280);
});

test("data-sp-preserve-prepend=false leaves prepends uncompensated", async ({
  page,
}) => {
  await mount(page, fixture({ attrs: 'data-sp-preserve-prepend="false"' }));
  await page.evaluate(() => {
    document.querySelector(".message-scroller-viewport")!.scrollTop = 80;
  });
  await page.waitForTimeout(50);
  await page.evaluate(() => {
    const item = document.createElement("div");
    item.className = "message-scroller-item";
    item.id = "m0";
    item.style.height = "80px";
    const content = document.querySelector(".message-scroller-content")!;
    content.insertBefore(item, content.firstChild);
  });
  await page.waitForTimeout(100);
  expect(await scrollTop(page)).toBe(80);
});

test("the start button activates away from the top and scrolls back", async ({
  page,
}) => {
  await mount(page, fixture());
  const button = page.locator("#start-button");
  await expect.poll(() => scrollTop(page)).toBe(200);
  await expect(button).toHaveClass(/active/);
  await button.click();
  await expect.poll(() => scrollTop(page)).toBe(0);
  await expect(button).not.toHaveClass(/active/);
});

test("data-sp-position last-anchor opens pinned at the last anchor", async ({
  page,
}) => {
  await mount(
    page,
    fixture({ items: 10, anchors: [5], attrs: 'data-sp-position="last-anchor"' }),
  );
  await expect.poll(() => scrollTop(page)).toBe(336);
});

test("a hidden scroller takes its position once it shows", async ({ page }) => {
  for (const [attrs, top] of [["", 600], ['data-sp-position="last-anchor"', 336]] as const) {
    await mount(page, `<div id="wrap" style="display:none">${fixture({ items: 10, anchors: [5], attrs })}</div>`);
    await page.evaluate(() => (document.getElementById("wrap")!.style.display = ""));
    await expect.poll(() => scrollTop(page)).toBe(top);
  }
});

test("last-anchor lands right while a dialog zooms in", async ({ page }) => {
  await mount(page, `<div id="wrap" style="display:none;scale:0.95">${fixture({ items: 40, anchors: [30], attrs: 'data-sp-position="last-anchor"' })}</div>`);
  await page.evaluate(() => (document.getElementById("wrap")!.style.display = ""));
  await expect.poll(async () => Math.abs((await scrollTop(page)) - 2336)).toBeLessThan(2);
});

test("a turn asked as a hidden scroller shows stays pinned", async ({ page }) => {
  await mount(page, `<div id="wrap" style="display:none">${fixture({ items: 10 })}</div>`);
  await page.evaluate(() => {
    const turn = document.getElementById("m10")!.cloneNode() as HTMLElement;
    turn.id = "turn";
    turn.setAttribute("data-sp-anchor", "");
    document.getElementById("m10")!.after(turn);
    document.getElementById("wrap")!.style.display = "";
  });
  await expect.poll(() => scrollTop(page)).toBe(736);
});

test("last-anchor falls back to the end when the tail fits", async ({
  page,
}) => {
  await mount(
    page,
    fixture({ items: 4, anchors: [3], attrs: 'data-sp-position="last-anchor"' }),
  );
  await expect.poll(() => scrollTop(page)).toBe(120);
});

test("scrollToMessage queues until content arrives", async ({ page }) => {
  await mount(page, fixture({ items: 0 }));
  const queued = await page.evaluate(() =>
    window.sp.messageScroller(document.querySelector("#c")!)?.scrollToMessage("m3"),
  );
  expect(queued).toBe(true);
  await page.evaluate(() => {
    const content = document.querySelector(".message-scroller-content")!;
    for (let i = 1; i <= 5; i += 1) {
      const item = document.createElement("div");
      item.className = "message-scroller-item";
      item.id = `m${i}`;
      item.style.height = "80px";
      content.insertBefore(item, content.querySelector("[aria-hidden]"));
    }
  });
  await expect.poll(() => scrollTop(page)).toBe(160);
});

test("a viewport resize keeps following pinned to the end", async ({
  page,
}) => {
  await mount(page, fixture({ attrs: "data-sp-auto-scroll" }));
  await expect.poll(() => scrollTop(page)).toBe(200);
  await page.evaluate(() => {
    document.querySelector<HTMLElement>("#c")!.style.height = "150px";
    document.querySelector<HTMLElement>(
      ".message-scroller-viewport",
    )!.style.height = "150px";
  });
  await expect.poll(() => scrollTop(page)).toBe(250);
});

test("existing anchors do not re-pin on unrelated changes", async ({
  page,
}) => {
  await mount(page, fixture({ anchors: [1], attrs: "data-sp-auto-scroll" }));
  await expect.poll(() => scrollTop(page)).toBe(200);
  await page.evaluate(() => {
    const content = document.querySelector(".message-scroller-content")!;
    content.querySelector("#m5")!.remove();
    const item = document.createElement("div");
    item.className = "message-scroller-item";
    item.id = "m6";
    item.style.height = "80px";
    content.insertBefore(item, content.querySelector("[aria-hidden]"));
  });
  await page.waitForTimeout(100);
  await expect.poll(() => scrollTop(page)).toBe(200);
});

test("a replaced item with an anchor still pins", async ({ page }) => {
  await mount(page, fixture({ attrs: "data-sp-auto-scroll" }));
  await expect.poll(() => scrollTop(page)).toBe(200);
  await page.evaluate(() => {
    const content = document.querySelector(".message-scroller-content")!;
    content.querySelector("#m5")!.remove();
    const item = document.createElement("div");
    item.className = "message-scroller-item";
    item.id = "m6";
    item.style.height = "80px";
    item.setAttribute("data-sp-anchor", "");
    content.insertBefore(item, content.querySelector("[aria-hidden]"));
  });
  await expect.poll(() => scrollTop(page)).toBe(256);
});

test("sp-change reports the scrollable edges", async ({ page }) => {
  await mount(page, fixture());
  await page.evaluate(() => {
    (window as never as { _changes: unknown[] })._changes = [];
    document.querySelector("#c")?.addEventListener("sp-change", (e) => {
      (window as never as { _changes: unknown[] })._changes.push(
        (e as CustomEvent).detail.scrollable,
      );
    });
    document.querySelector(".message-scroller-viewport")!.scrollTop = 100;
  });
  await expect
    .poll(() =>
      page.evaluate(
        () => (window as never as { _changes: unknown[] })._changes.at(-1),
      ),
    )
    .toEqual({ start: true, end: true });
});

test.describe("opening a line", () => {
  const line = (height: number) => `
    <button id="line" class="trace-line">Ran a command</button>
    <div id="output" class="collapsible" data-sp-toggle="#line"><div style="height:${height}px">Output</div></div>`;
  const open = async (page: Page, height: number, attrs = "data-sp-auto-scroll") => {
    await page.goto("/styled.html");
    await mount(page, fixture({ attrs }));
    await page.evaluate((html) => {
      const item = document.getElementById("m5")!;
      item.style.height = "auto";
      item.innerHTML = html;
    }, line(height));
    await page.waitForTimeout(50);
  };
  const top = (page: Page) => page.evaluate(() => Math.round(document.querySelector("#line")!.getBoundingClientRect().top));
  const settled = (page: Page) => expect(page.locator("#output")).toHaveClass(/expanded/);

  for (const how of ["click", "Enter"]) {
    test(`with ${how} at the end keeps it in place`, async ({ page }) => {
      await open(page, 500);
      const before = await top(page);
      if (how === "click") await page.click("#line");
      else {
        await page.evaluate(() => document.querySelector<HTMLElement>("#line")!.focus({ preventScroll: true }));
        await page.keyboard.press("Enter");
      }
      await settled(page);
      await page.waitForTimeout(50);
      expect(await top(page)).toBe(before);
      await expect(page.locator("#end-button")).toHaveClass(/active/);

      await page.click("#end-button");
      await expect(page.locator("#end-button")).not.toHaveClass(/active/);
    });
  }

  const say = (page: Page) => page.evaluate(() => document.querySelector(".message-scroller-content")!.insertAdjacentHTML("beforeend", '<div class="message-scroller-item" style="height:80px">New</div>'));
  const gap = (page: Page) => page.evaluate(() => {
    const { scrollHeight, clientHeight, scrollTop } = document.querySelector(".message-scroller-viewport")!;
    return Math.round(scrollHeight - clientHeight - scrollTop);
  });

  test("and closing it again goes back to following", async ({ page }) => {
    await open(page, 500);
    await page.click("#line");
    await settled(page);
    await page.click("#line");
    await expect(page.locator("#output")).not.toHaveClass(/expanded|collapsing/);
    await say(page);
    await expect.poll(() => gap(page)).toBe(0);
  });

  test("with Space keeps it in place", async ({ page }) => {
    await open(page, 40);
    const before = await top(page);
    await page.evaluate(() => document.querySelector<HTMLElement>("#line")!.focus({ preventScroll: true }));
    await page.keyboard.press("Space");
    await settled(page);
    await page.waitForTimeout(50);
    expect(await top(page)).toBe(before);
  });

  test("keeps it in place while a text field has the focus", async ({ page }) => {
    await open(page, 500);
    await page.evaluate(() => document.body.insertAdjacentHTML("beforeend", '<input id="field">'));
    await page.focus("#field");
    const before = await top(page);
    await page.evaluate(() => document.querySelector<HTMLElement>("#line")!.click());
    await settled(page);
    await page.waitForTimeout(50);
    expect(await top(page)).toBe(before);
  });

  test("from code at the end keeps following", async ({ page }) => {
    await open(page, 500);
    await page.evaluate(() => (window as any).sp.collapsible(document.querySelector("#output")).expand());
    await settled(page);
    await expect.poll(() => gap(page)).toBe(0);
  });

  for (const how of ["its class", "a method", "its class, with another one"]) {
    test(`that the app closes with ${how} keeps the pinned turn`, async ({ page }) => {
      await open(page, 0);
      await append(page, "turn", true);
      await page.evaluate((html) => {
        document.querySelector("#line")!.closest("div")!.innerHTML = "";
        const turn = document.getElementById("turn")!;
        turn.style.height = "auto";
        turn.innerHTML = html;
        for (const panel of turn.querySelectorAll(".collapsible")) panel.classList.add("expanded");
      }, how.includes("another") ? line(30) + line(30).replace("output", "output2").replaceAll("line", "line2") : line(60));
      await page.waitForTimeout(400);
      const before = await top(page);
      await page.evaluate((byClass) => {
        for (const output of document.querySelectorAll("#turn .collapsible")) {
          if (byClass) output.classList.remove("expanded");
          else (window as any).sp.collapsible(output).collapse();
        }
      }, how !== "a method");
      await expect(page.locator("#turn").locator(".expanded, .collapsing")).toHaveCount(0);
      await page.waitForTimeout(50);
      expect(await top(page)).toBe(before);
      expect(await page.evaluate(() => (window as any).sp.messageScroller(document.querySelector("#c"))._mode)).toBe("anchored");
    });
  }

  for (const first of ["line", "line2"]) {
    test(`and another one keeps the pinned turn once both are closed, ${first} first`, async ({ page }) => {
      await open(page, 0);
      await append(page, "turn", true);
      await page.evaluate((html) => {
        document.querySelector("#line")!.closest("div")!.innerHTML = "";
        const turn = document.getElementById("turn")!;
        turn.style.height = "auto";
        turn.innerHTML = html;
      }, line(400) + line(400).replace("output", "output2").replaceAll("line", "line2"));
      await page.waitForTimeout(100);
      const before = await top(page);
      const click = (id: string) => page.evaluate((el) => document.getElementById(el)!.click(), id);
      await click("line");
      await settled(page);
      await click("line2");
      await expect(page.locator("#output2")).toHaveClass(/expanded/);
      await click(first);
      await expect(page.locator("#turn .collapsible.expanded")).toHaveCount(1);
      await click(first === "line" ? "line2" : "line");
      await expect(page.locator("#turn").locator(".expanded, .collapsing")).toHaveCount(0);
      expect(await page.evaluate(() => (window as any).sp.messageScroller(document.querySelector("#c"))._mode)).toBe("anchored");
      await say(page);
      await page.waitForTimeout(100);
      expect(await top(page)).toBe(before);
    });
  }

  test("in a pinned turn keeps the turn where it is", async ({ page }) => {
    for (const height of [20, 500]) {
      await open(page, 0);
      await append(page, "turn", true);
      await page.evaluate((html) => {
        document.querySelector("#line")!.closest("div")!.innerHTML = "";
        const turn = document.getElementById("turn")!;
        turn.style.height = "auto";
        turn.innerHTML = html;
      }, line(height));
      await page.waitForTimeout(100);
      const before = await top(page);
      await page.click("#line");
      await settled(page);
      await page.waitForTimeout(50);
      expect(await top(page)).toBe(before);
      const button = page.locator("#end-button");
      if (height === 500) await expect(button).toHaveClass(/active/);
      else {
        // Still pinned, so the scroller follows once the turn fills the view.
        await page.evaluate(() => document.getElementById("turn")!.insertAdjacentHTML("beforeend", '<div style="height:300px"></div>'));
        await expect.poll(() => top(page)).toBeLessThan(before);
        await expect(button).not.toHaveClass(/active/);
      }
    }
  });
});

test("another thread opens at its end after a turn was pinned", async ({ page }) => {
  await mount(page, fixture({ attrs: "data-sp-auto-scroll", anchors: [0, 2, 4] }));
  await append(page, "turn", true);
  await expect.poll(() => scrollTop(page)).toBe(336);
  await page.evaluate(() => {
    const content = document.querySelector(".message-scroller-content")!;
    const spacer = content.querySelector("[data-sp-clone]")!;
    const rows = Array.from({ length: 7 }, (_, i) => {
      const row = document.createElement("div");
      row.className = "message-scroller-item";
      row.id = `other${i}`;
      row.style.height = "80px";
      row.toggleAttribute("data-sp-anchor", i % 2 === 0);
      return row;
    });
    content.replaceChildren(...rows, spacer);
  });
  await expect.poll(() => scrollTop(page)).toBe(360);
});

test("another thread opens at its end through a loading row", async ({ page }) => {
  await mount(page, fixture({ attrs: "data-sp-auto-scroll", anchors: [0, 2, 4] }));
  await append(page, "turn", true);
  await expect.poll(() => scrollTop(page)).toBe(336);
  const swap = (html: string) => page.evaluate((h) => (document.querySelector(".message-scroller-content")!.innerHTML = h), html);
  await swap('<div class="message-scroller-item" style="height:80px">Loading</div>');
  await page.waitForTimeout(50);
  await swap([0, 1, 2, 3, 4, 5, 6].map((i) => `<div class="message-scroller-item" id="other${i}" ${i % 2 ? "" : "data-sp-anchor"} style="height:80px"></div>`).join(""));
  await expect.poll(() => scrollTop(page)).toBe(360);
});

test("the same thread rendered again keeps the reader's place", async ({ page }) => {
  await mount(page, fixture({ items: 8, anchors: [0, 2, 4, 6] }));
  await page.evaluate(() => (document.querySelector(".message-scroller-viewport")!.scrollTop = 160));
  await page.waitForTimeout(50);
  await page.evaluate(() => {
    const content = document.querySelector(".message-scroller-content")!;
    content.innerHTML = [...content.querySelectorAll(".message-scroller-item")].map((item) => item.outerHTML).join("");
  });
  await page.waitForTimeout(100);
  expect(await scrollTop(page)).toBe(160);
});

test("tabbing away from a pinned turn that grows leaves it", async ({ page, browserName }) => {
  await mount(page, fixture({ anchors: [0] }));
  await page.evaluate(() => (document.querySelector("#m1")!.innerHTML = '<a href="#x" id="above">Above</a>'));
  await append(page, "turn", true);
  await page.evaluate(() => {
    const turn = document.getElementById("turn")!;
    turn.innerHTML = '<a href="#x" id="inside">Inside</a>';
    turn.style.height = "400px";
    document.getElementById("inside")!.focus({ preventScroll: true });
    document.getElementById("above")!.addEventListener("focus", () => (turn.style.height = "420px"));
  });
  await page.waitForTimeout(100);
  expect(await scrollTop(page)).toBe(336);
  await page.keyboard.press(browserName === "webkit" ? "Shift+Alt+Tab" : "Shift+Tab");
  await expect(page.locator("#above")).toBeFocused();
  await page.waitForTimeout(100);
  expect(await scrollTop(page)).toBeLessThan(80);
});

test("the first message pins when it replaces an empty state", async ({ page }) => {
  await mount(page, fixture({ attrs: "data-sp-auto-scroll", items: 1 }));
  await page.evaluate(() => {
    const content = document.querySelector(".message-scroller-content")!;
    const row = content.querySelector<HTMLElement>("#m1")!.cloneNode(true) as HTMLElement;
    row.id = "first";
    row.setAttribute("data-sp-anchor", "");
    row.style.height = "300px";
    content.replaceChildren(row, content.querySelector("[data-sp-clone]")!);
  });
  await page.waitForTimeout(50);
  expect(await scrollTop(page)).toBe(0);
});

test("the button can't take focus while hidden and gives it to the messages", async ({ page }) => {
  await page.goto("/styled.html");
  await mount(page, fixture());
  const button = page.locator("#end-button");
  await expect(button).toBeHidden();
  await page.evaluate(() => (document.querySelector(".message-scroller-viewport")!.scrollTop = 0));
  await expect(button).toBeVisible();
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".message-scroller-viewport")).toBeFocused();
  await expect(button).toBeHidden();
  await expect.poll(() => scrollTop(page)).toBe(200);
});

// Frameworks append new messages with appendChild, after anything already in
// the list, so the spacer has to move back to the end.
test.describe("framework rendering", () => {
  test("a message appended after mount lands before the spacer", async ({ page }) => {
    await mount(page, fixture({ items: 3 }));
    await page.evaluate(async () => {
      const item = document.createElement("div");
      item.className = "message-scroller-item";
      item.id = "m4";
      item.style.height = "80px";
      document.querySelector(".message-scroller-content")!.appendChild(item);
      await new Promise((r) => setTimeout(r, 50));
    });
    const last = await page.evaluate(() => document.querySelector(".message-scroller-content")!.lastElementChild!.id === "m4");
    expect(last).toBe(false);
  });
});

test("an item with data-sp-anchor set to false is not a turn", async ({ page }) => {
  await mount(page, fixture({ attrs: "data-sp-auto-scroll" }));
  await page.evaluate(() => {
    document.querySelector(".message-scroller-content")!.insertAdjacentHTML("beforeend", '<div class="message-scroller-item" data-sp-anchor="false" style="height:80px">6</div>');
  });
  await expect.poll(() => scrollTop(page)).toBe(280);
  expect(await page.evaluate(() => (window as any).sp.messageScroller(document.querySelector("#c"))._mode)).toBe("following");
});

test("the scroll button can't be reached in a closed panel", async ({ page }) => {
  await page.goto("/styled.html");
  await mount(page, `<button id="trigger">Open</button><div class="collapsible expanded" data-sp-toggle="#trigger">${fixture()}</div><button id="after">After</button>`);
  await expect(page.locator("#start-button")).toHaveClass(/active/);
  await expect(page.locator("#start-button")).toBeVisible();
  await page.click("#trigger");
  await expect(page.locator(".collapsible")).not.toHaveClass(/expanded|collapsing/);
  await expect(page.locator("#start-button")).toHaveCSS("visibility", "hidden");
});
