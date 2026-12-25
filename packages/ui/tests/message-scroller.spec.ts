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
