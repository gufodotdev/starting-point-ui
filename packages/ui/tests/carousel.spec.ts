import { test, expect, mount, type Page } from "./fixtures";

// The harness has no CSS, so the fixtures carry inline scroll geometry:
// a 200px viewport with three 200px slides.

test.beforeEach(async ({ page }) => {
  await page.goto("/index.html");
});

const BASIC = `
  <div class="carousel" id="c" style="position:relative;width:200px">
    <div class="carousel-content" style="display:flex;overflow-x:auto;width:200px">
      <div class="carousel-item" id="s1" style="flex:0 0 200px;height:40px">1</div>
      <div class="carousel-item" id="s2" style="flex:0 0 200px;height:40px">2</div>
      <div class="carousel-item" id="s3" style="flex:0 0 200px;height:40px">3</div>
    </div>
    <button class="carousel-previous" id="prev">Previous</button>
    <button class="carousel-next" id="next">Next</button>
  </div>`;

const VERTICAL = BASIC.replace('class="carousel"', 'class="carousel carousel-vertical"')
  .replace(
    'style="display:flex;overflow-x:auto;width:200px"',
    'style="display:flex;flex-direction:column;overflow-y:auto;height:100px"',
  )
  .replaceAll("flex:0 0 200px;height:40px", "flex:0 0 100px");

const scrollLeft = (page: Page) =>
  page.evaluate(() => document.querySelector(".carousel-content")!.scrollLeft);

async function trackChanges(page: Page) {
  await page.evaluate(() => {
    (window as never as { _changes: unknown[] })._changes = [];
    document.querySelector("#c")?.addEventListener("sp-change", (e) => {
      (window as never as { _changes: unknown[] })._changes.push((e as CustomEvent).detail);
    });
  });
}

const changes = (page: Page) =>
  page.evaluate(() => (window as never as { _changes: unknown[] })._changes);

test("wires region and slide aria", async ({ page }) => {
  await mount(page, BASIC);
  await expect(page.locator("#c")).toHaveRole("region");
  await expect(page.locator("#c")).toHaveAttribute("aria-roledescription", "carousel");
  await expect(page.locator("#s1")).toHaveRole("group");
  await expect(page.locator("#s1")).toHaveAttribute("aria-roledescription", "slide");
});

test("previous is disabled at the start and next at the end", async ({ page }) => {
  await mount(page, BASIC);
  await expect(page.locator("#prev")).toBeDisabled();
  await expect(page.locator("#next")).toBeEnabled();
  await page.evaluate(() => window.sp.carousel(document.querySelector("#c")!)?.to(2));
  await expect.poll(() => scrollLeft(page)).toBe(400);
  await expect(page.locator("#next")).toBeDisabled();
  await expect(page.locator("#prev")).toBeEnabled();
});

test("the next button scrolls one slide and fires sp-change", async ({ page }) => {
  await mount(page, BASIC);
  await trackChanges(page);
  await page.click("#next");
  await expect.poll(() => scrollLeft(page)).toBe(200);
  await expect.poll(() => changes(page)).toEqual([{ index: 1, count: 3 }]);
  await page.click("#prev");
  await expect.poll(() => scrollLeft(page)).toBe(0);
  await expect.poll(() => changes(page)).toEqual([
    { index: 1, count: 3 },
    { index: 0, count: 3 },
  ]);
});

test("arrow keys navigate", async ({ page }) => {
  await mount(page, BASIC);
  const press = (key: string) =>
    page.evaluate((k) => {
      document.querySelector("#c")?.dispatchEvent(
        new KeyboardEvent("keydown", { key: k, bubbles: true }),
      );
    }, key);
  await press("ArrowRight");
  await expect.poll(() => scrollLeft(page)).toBe(200);
  await press("ArrowLeft");
  await expect.poll(() => scrollLeft(page)).toBe(0);
});

test("index and count reflect the position", async ({ page }) => {
  await mount(page, BASIC);
  await page.click("#next");
  await expect
    .poll(() =>
      page.evaluate(() => {
        const api = window.sp.carousel(document.querySelector("#c")!);
        return [api?.index(), api?.count()];
      }),
    )
    .toEqual([1, 3]);
});

test("mouse drag moves the track and settles on a slide", async ({ page }) => {
  await mount(page, BASIC);
  const content = page.locator(".carousel-content");
  const box = (await content.boundingBox())!;
  await page.mouse.move(box.x + 150, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(box.x + 30, box.y + 20, { steps: 8 });
  expect(await scrollLeft(page)).toBeGreaterThan(0);
  await page.mouse.up();
  await expect.poll(() => scrollLeft(page)).toBe(200);
});

test("a click that was a drag does not activate slide content", async ({ page }) => {
  await mount(
    page,
    BASIC.replace(
      '<div class="carousel-item" id="s1" style="flex:0 0 200px;height:40px">1</div>',
      '<div class="carousel-item" id="s1" style="flex:0 0 200px;height:40px"><button id="inner" onclick="window._clicked=((window._clicked||0)+1)" style="width:100%;height:40px">1</button></div>',
    ),
  );
  const content = page.locator(".carousel-content");
  const box = (await content.boundingBox())!;
  await page.mouse.move(box.x + 150, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(box.x + 100, box.y + 20, { steps: 5 });
  await page.mouse.up();
  expect(await page.evaluate(() => (window as never as { _clicked?: number })._clicked)).toBeUndefined();
  await page.evaluate(() => window.sp.carousel(document.querySelector("#c")!)?.to(0));
  await expect.poll(() => scrollLeft(page)).toBe(0);
  await page.click("#inner");
  expect(await page.evaluate(() => (window as never as { _clicked?: number })._clicked)).toBe(1);
});

test("arrow keys in a slide's field stay with the field", async ({ page }) => {
  await mount(page, BASIC.replace(">1</div>", '><input id="field" value="abc" /></div>'));
  await page.focus("#field");
  await page.locator("#field").evaluate((el: HTMLInputElement) => el.setSelectionRange(3, 3));
  await page.keyboard.press("ArrowLeft");
  expect(await page.evaluate(() => (document.activeElement as HTMLInputElement).selectionStart)).toBe(2);
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(150);
  expect(await scrollLeft(page)).toBe(0);
});

test("in RTL a flick and the arrow keys follow the reading direction", async ({ page }) => {
  await mount(page, `<div dir="rtl">${BASIC}</div>`);
  await page.click("#next");
  await expect.poll(() => scrollLeft(page)).toBe(-200);
  const box = (await page.locator(".carousel-content").boundingBox())!;
  await page.mouse.move(box.x + 60, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(box.x + 130, box.y + 20, { steps: 4 });
  await page.mouse.up();
  await expect.poll(() => scrollLeft(page)).toBe(-400);
  await page.focus("#prev");
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => scrollLeft(page)).toBe(-200);
  await page.keyboard.press("ArrowLeft");
  await expect.poll(() => scrollLeft(page)).toBe(-400);
});

test("vertical mode scrolls on ArrowDown and ArrowUp", async ({ page }) => {
  await mount(page, VERTICAL);
  const scrollTop = () =>
    page.evaluate(() => document.querySelector(".carousel-content")!.scrollTop);
  const press = (key: string) =>
    page.evaluate((k) => {
      document.querySelector("#c")?.dispatchEvent(
        new KeyboardEvent("keydown", { key: k, bubbles: true }),
      );
    }, key);
  await press("ArrowDown");
  await expect.poll(scrollTop).toBe(100);
  await press("ArrowUp");
  await expect.poll(scrollTop).toBe(0);
  await press("ArrowRight");
  await expect.poll(scrollTop).toBe(0);
});

test("loop clones the edges and wraps with a glide", async ({ page }) => {
  await mount(page, BASIC.replace('class="carousel"', 'class="carousel" data-sp-loop'));
  const clones = await page.evaluate(() => {
    const copies = [...document.querySelectorAll("[data-sp-clone]")];
    return {
      count: copies.length,
      hidden: copies.every((el) => el.getAttribute("aria-hidden") === "true"),
      children: document.querySelector(".carousel-content")!.children.length,
    };
  });
  expect(clones).toEqual({ count: 2, hidden: true, children: 5 });
  expect(await scrollLeft(page)).toBe(200);
  await expect(page.locator("#prev")).toBeEnabled();
  await page.click("#prev");
  await expect.poll(() => scrollLeft(page)).toBe(600);
  await expect(page.locator("#next")).toBeEnabled();
  await page.click("#next");
  await expect.poll(() => scrollLeft(page)).toBe(200);
  await page.click("#next");
  await expect.poll(() => scrollLeft(page)).toBe(400);
});

for (const attrs of ["", "data-sp-loop"]) {
  test(`a glide lands on its slide when the width changes on the way${attrs && " in a loop"}`, async ({ page }) => {
    const slides = Array.from({ length: 6 }, (_, i) => `<div class="carousel-item" id="s${i + 1}" style="flex: 0 0 100%; height: 40px">${i + 1}</div>`);
    await mount(page, `<div class="carousel" id="c" style="width: 400px" ${attrs}><div class="carousel-content" style="display: flex; overflow-x: auto">${slides.join("")}</div></div>`);
    await page.evaluate(async () => {
      const el = document.getElementById("c")!;
      window.sp.carousel(el)!.to(2);
      await new Promise((r) => setTimeout(r, 250));
      el.style.width = "150px";
    });
    await page.waitForFunction(() => document.querySelector<HTMLElement>(".carousel-content")!.style.scrollSnapType === "");
    expect(await page.evaluate(() => document.getElementById("s3")!.getBoundingClientRect().x - document.getElementById("c")!.getBoundingClientRect().x)).toBeCloseTo(0, 0);
    expect(await page.evaluate(() => window.sp.carousel(document.getElementById("c")!)!.index())).toBe(2);
  });
}

test("a glide lands on its slide when one is added before it on the way", async ({ page }) => {
  await mount(page, BASIC);
  await page.evaluate(async () => {
    window.sp.carousel(document.getElementById("c")!)!.to(2);
    await new Promise((r) => setTimeout(r, 200));
    const slide = document.getElementById("s1")!.cloneNode(true) as HTMLElement;
    slide.id = "s0";
    document.getElementById("s1")!.before(slide);
  });
  await page.waitForFunction(() => document.querySelector<HTMLElement>(".carousel-content")!.style.scrollSnapType === "");
  expect(await page.evaluate(() => document.getElementById("s3")!.getBoundingClientRect().x - document.querySelector(".carousel-content")!.getBoundingClientRect().x)).toBeCloseTo(0, 0);
});

test("autoplay advances and wraps back to the start", async ({ page }) => {
  await mount(
    page,
    BASIC.replace('class="carousel"', 'class="carousel" data-sp-autoplay="800"'),
  );
  const often = { intervals: [50], timeout: 5000 };
  await expect.poll(() => scrollLeft(page), often).toBe(400);
  await expect.poll(() => scrollLeft(page), often).toBe(0);
});

test("autoplay wraps from the end with several slides in view", async ({ page }) => {
  await mount(
    page,
    BASIC.replace('class="carousel"', 'class="carousel" data-sp-autoplay="300"').replaceAll("0 0 200px", "0 0 100px"),
  );
  await trackChanges(page);
  await expect
    .poll(async () => (await changes(page)).slice(0, 2))
    .toEqual([{ index: 1, count: 3 }, { index: 0, count: 3 }]);
});

test("autoplay pauses while hovered", async ({ page }) => {
  await mount(
    page,
    BASIC.replace('class="carousel"', 'class="carousel" data-sp-autoplay="400"'),
  );
  await page.hover("#c");
  await page.waitForTimeout(900);
  expect(await scrollLeft(page)).toBe(0);
});

test("autoplay waits while the keyboard is in the carousel, also after the pointer crosses it", async ({ page }) => {
  await mount(page, BASIC.replace('class="carousel"', 'class="carousel" data-sp-autoplay="300"') + '<button id="after">After</button>');
  await page.keyboard.press("Shift");
  await page.focus("#next");
  await page.hover("#s1");
  await page.mouse.move(600, 500);
  await page.waitForTimeout(900);
  expect(await scrollLeft(page)).toBe(0);
  await page.focus("#after");
  await expect.poll(() => scrollLeft(page)).toBeGreaterThan(0);
});

test("autoplay goes on after a click on a button and leaving", async ({ page }) => {
  await mount(page, BASIC.replace('class="carousel"', 'class="carousel" data-sp-autoplay="300"'));
  await page.click("#next");
  await page.mouse.move(600, 500);
  await expect.poll(() => scrollLeft(page), { intervals: [50], timeout: 5000 }).toBe(400);
});

for (const kind of ["a custom element", "an iframe"]) {
  test(`autoplay waits while ${kind} in a slide has the focus`, async ({ page }) => {
    await mount(page, BASIC.replace('class="carousel"', 'class="carousel" data-sp-autoplay="300"'));
    await page.evaluate((kind) => {
      const slide = document.getElementById("s1")!;
      const field = document.createElement("input");
      if (kind === "an iframe") {
        const frame = document.createElement("iframe");
        slide.append(frame);
        frame.contentDocument!.body.append(field);
      } else {
        const host = document.createElement("div");
        slide.append(host);
        host.attachShadow({ mode: "open" }).append(field);
      }
      field.focus();
    }, kind);
    await page.waitForTimeout(900);
    expect(await scrollLeft(page)).toBe(0);
  });
}

test("double-click selects slide text", async ({ page }) => {
  await mount(page, BASIC);
  await page.dblclick("#s1", { position: { x: 4, y: 12 } });
  expect(
    await page.evaluate(() => window.getSelection()?.toString().trim()),
  ).toBe("1");
});

for (const [where, y] of [["inside", 5], ["out of", -30]] as const) {
  test(`a drag ${where} the carousel does not select text`, async ({ page }) => {
    // The slide follows the pointer, so only moving to another line crosses text.
    await mount(page, `<p>Above</p>${BASIC.replaceAll('height:40px">', 'height:40px">Slide<br>')}`);
    const box = (await page.locator(".carousel-content").boundingBox())!;
    const selected = () => page.evaluate(() => window.getSelection()?.toString() ?? "");
    await page.mouse.move(box.x + 150, box.y + 30);
    await page.mouse.down();
    await page.mouse.move(box.x + 130, box.y + 30, { steps: 4 });
    await page.mouse.move(box.x + 20, box.y + y, { steps: 8 });
    expect(await scrollLeft(page)).toBeGreaterThan(0);
    expect(await selected()).toBe("");
    await page.mouse.up();
    expect(await selected()).toBe("");
    await page.locator("p").dblclick({ position: { x: 10, y: 8 } });
    expect(await selected()).toContain("Above");
  });
}

for (const part of ["#c", ".carousel-content"]) {
  test(`text can be selected again after ${part} is replaced mid-drag`, async ({ page }) => {
    const errors: Error[] = [];
    page.on("pageerror", (error) => errors.push(error));
    await mount(page, BASIC);
    const box = (await page.locator(".carousel-content").boundingBox())!;
    await page.mouse.move(box.x + 150, box.y + 30);
    await page.mouse.down();
    await page.mouse.move(box.x + 60, box.y + 30, { steps: 5 });
    await expect(page.locator("body")).toHaveCSS("-webkit-user-select", "none");
    await page.evaluate((selector) => {
      const el = document.querySelector(selector)!;
      el.replaceWith(el.cloneNode(true));
    }, part);
    await page.mouse.up();
    await expect(page.locator("body")).not.toHaveCSS("-webkit-user-select", "none");
    expect(errors).toEqual([]);
  });
}

test("a jittered double-click keeps its selection and does not drag", async ({
  page,
}) => {
  await mount(page, BASIC);
  const box = (await page.locator("#s1").boundingBox())!;
  const x = box.x + 4;
  const y = box.y + 12;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.up();
  await page.mouse.down({ clickCount: 2 });
  await page.mouse.move(x + 8, y);
  await page.mouse.up({ clickCount: 2 });
  expect(
    await page.evaluate(() => window.getSelection()?.toString() ?? ""),
  ).toContain("1");
  expect(await scrollLeft(page)).toBe(0);
});

test("data-sp-no-drag content never starts a drag", async ({ page }) => {
  await mount(
    page,
    BASIC.replace(
      '<div class="carousel-item" id="s1" style="flex:0 0 200px;height:40px">1</div>',
      '<div class="carousel-item" id="s1" style="flex:0 0 200px;height:40px"><div data-sp-no-drag style="height:40px">1</div></div>',
    ),
  );
  const content = page.locator(".carousel-content");
  const box = (await content.boundingBox())!;
  await page.mouse.move(box.x + 150, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(box.x + 30, box.y + 20, { steps: 8 });
  await page.mouse.up();
  expect(await scrollLeft(page)).toBe(0);
});

test("dragging from text selects it instead of scrolling", async ({ page }) => {
  await mount(page, BASIC);
  const box = (await page.locator("#s1").boundingBox())!;
  await page.mouse.move(box.x + 2, box.y + 12);
  await page.mouse.down();
  await page.mouse.move(box.x + 100, box.y + 12, { steps: 50 });
  await page.mouse.up();
  expect(
    await page.evaluate(() => window.getSelection()?.toString() ?? ""),
  ).toContain("1");
  expect(await scrollLeft(page)).toBe(0);
});

test("exposes index and count as CSS variables", async ({ page }) => {
  await mount(page, BASIC);
  const vars = () =>
    page.evaluate(() => {
      const el = document.querySelector<HTMLElement>("#c")!;
      return [
        el.style.getPropertyValue("--sp-carousel-index"),
        el.style.getPropertyValue("--sp-carousel-count"),
      ];
    });
  expect(await vars()).toEqual(["0", "3"]);
  await page.click("#next");
  await expect.poll(async () => (await vars())[0]).toBe("1");
});

test("a drag flick past the last slide wraps onto the first", async ({
  page,
}) => {
  await mount(page, BASIC.replace('class="carousel"', 'class="carousel" data-sp-loop'));
  await page.evaluate(() =>
    window.sp.carousel(document.querySelector("#c")!)?.to(2),
  );
  await expect.poll(() => scrollLeft(page)).toBe(600);
  const content = page.locator(".carousel-content");
  const box = (await content.boundingBox())!;
  await page.mouse.move(box.x + 150, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(box.x + 30, box.y + 20, { steps: 8 });
  await page.mouse.up();
  await expect.poll(() => scrollLeft(page), { timeout: 5000 }).toBe(200);
  await expect
    .poll(() =>
      page.evaluate(() =>
        window.sp.carousel(document.querySelector("#c")!)?.index(),
      ),
    )
    .toBe(0);
});

const FADE = `
  <div class="carousel carousel-fade" id="c" style="position:relative;width:200px">
    <div class="carousel-content">
      <div class="carousel-item active" id="s1">1</div>
      <div class="carousel-item" id="s2">2</div>
      <div class="carousel-item" id="s3">3</div>
    </div>
    <button class="carousel-previous" id="prev">Previous</button>
    <button class="carousel-next" id="next">Next</button>
  </div>`;

test("fade mode toggles the active class", async ({ page }) => {
  await mount(page, FADE);
  await trackChanges(page);
  await expect(page.locator("#s1")).toHaveClass(/active/);
  await expect(page.locator("#prev")).toBeDisabled();
  await page.click("#next");
  await expect(page.locator("#s2")).toHaveClass(/active/);
  await expect(page.locator("#s1")).not.toHaveClass(/active/);
  expect(
    await page.evaluate(() =>
      document.querySelector("#s1")?.hasAttribute("inert"),
    ),
  ).toBe(true);
  await expect.poll(() => changes(page)).toEqual([{ index: 1, count: 3 }]);
});

test("fade mode loops with modulo and no clones", async ({ page }) => {
  await mount(
    page,
    FADE.replace(
      'class="carousel carousel-fade"',
      'class="carousel carousel-fade" data-sp-loop',
    ),
  );
  expect(
    await page.evaluate(
      () => document.querySelectorAll("[data-sp-clone]").length,
    ),
  ).toBe(0);
  await expect(page.locator("#prev")).toBeEnabled();
  await page.click("#prev");
  await expect(page.locator("#s3")).toHaveClass(/active/);
  await page.click("#next");
  await expect(page.locator("#s1")).toHaveClass(/active/);
});

test("carousel-pagination children page and carry active", async ({ page }) => {
  await mount(
    page,
    BASIC.replace(
      '<button class="carousel-previous" id="prev">',
      '<div class="carousel-pagination" id="dots"><button class="active"></button><button></button><button></button></div><div class="carousel-pagination" id="dots2"><button class="active"></button><button></button><button></button></div><button class="carousel-previous" id="prev">',
    ),
  );
  await expect(page.locator("#dots > *").first()).toHaveClass(/active/);
  await page.click("#next");
  await expect(page.locator("#dots > *").nth(1)).toHaveClass(/active/);
  await expect(page.locator("#dots2 > *").nth(1)).toHaveClass(/active/);
  await page.click("#dots2 > *:nth-child(3)");
  await expect.poll(() => scrollLeft(page)).toBe(400);
  await expect(page.locator("#dots > *").nth(2)).toHaveClass(/active/);
});

const DOTS = `<div class="carousel-pagination" id="dots"><button class="active"></button><button></button><button></button></div>`;

const addSlide = (page: Page, where: "end" | "start" = "end") =>
  page.evaluate((at) => {
    const item = document.querySelector("#s1")!.cloneNode() as HTMLElement;
    item.id = "added";
    item.textContent = "added";
    if (at === "end") document.querySelector("#s3")!.after(item);
    else document.querySelector("#s1")!.before(item);
    document.querySelector("#dots")?.append(document.createElement("button"));
  }, where);

test("a slide and its dot added later work like the others", async ({ page }) => {
  await mount(page, BASIC.replace('<button class="carousel-previous"', `${DOTS}<button class="carousel-previous"`));
  await page.click("#dots > *:nth-child(3)");
  await expect(page.locator("#next")).toBeDisabled();
  await addSlide(page);
  await expect(page.locator("#next")).toBeEnabled();
  await expect(page.locator("#added")).toHaveAttribute("aria-roledescription", "slide");
  await page.click("#dots > *:nth-child(4)");
  await expect.poll(() => scrollLeft(page)).toBe(600);
  await expect(page.locator("#dots > *").nth(3)).toHaveClass("active");
  await expect(page.locator("#next")).toBeDisabled();
});

test("controls rendered later work", async ({ page }) => {
  await mount(page, BASIC.replace(/<button[^]*<\/button>/, ""));
  await page.evaluate((dots) => {
    document
      .querySelector("#c")!
      .insertAdjacentHTML("beforeend", `<button class="carousel-previous" id="prev">P</button><button class="carousel-next" id="next">N</button>${dots}`);
  }, DOTS);
  await expect(page.locator("#prev")).toBeDisabled();
  await page.click("#next");
  await expect.poll(() => scrollLeft(page)).toBe(200);
  await expect(page.locator("#dots > *").nth(1)).toHaveClass("active");
  await page.click("#dots > *:nth-child(3)");
  await expect.poll(() => scrollLeft(page)).toBe(400);
});

test("a loop wraps to a slide added later and forgets a removed one", async ({ page }) => {
  await mount(page, BASIC.replace('class="carousel"', 'class="carousel" data-sp-loop'));
  await page.click("#next");
  await expect.poll(() => scrollLeft(page)).toBe(400);
  await addSlide(page, "start");
  await expect.poll(() => scrollLeft(page)).toBe(600);
  const copies = () =>
    page.evaluate(() => [...document.querySelectorAll("[data-sp-clone]")].map((el) => el.textContent));
  expect(await copies()).toEqual(["3", "added"]);
  await page.evaluate(() => document.querySelector("#s3")!.remove());
  await expect.poll(copies).toEqual(["2", "added"]);
  await page.click("#next");
  await expect.poll(() => scrollLeft(page)).toBe(200);
  await page.evaluate(() => document.querySelectorAll(".carousel-item:not([data-sp-clone])").forEach((el) => el.remove()));
  await expect(page.locator(".carousel-item")).toHaveCount(0);
});

test("a slide added to a fade carousel stays inert until it shows", async ({ page }) => {
  await mount(page, FADE);
  await page.click("#next");
  await addSlide(page);
  await expect(page.locator("#added")).toHaveAttribute("inert");
  await expect(page.locator("#s2")).toHaveClass(/active/);
  await page.click("#next");
  await page.click("#next");
  await expect(page.locator("#added")).toHaveClass(/active/);
  await expect(page.locator("#next")).toBeDisabled();
});

test("a hidden carousel keeps its authored state until it can lay out", async ({ page }) => {
  const hidden = `<div id="wrap" style="display:none">${BASIC.replace('id="prev"', 'id="prev" disabled')}</div>`;
  await mount(page, hidden);
  await expect(page.locator("#prev")).toBeDisabled();
  await expect(page.locator("#next")).toBeEnabled();
  await page.evaluate(() => {
    document.querySelector<HTMLElement>("#wrap")!.style.display = "block";
  });
  await page.locator("#next").click();
  await expect.poll(() => scrollLeft(page)).toBe(200);
  await expect(page.locator("#prev")).toBeEnabled();
});

test("a hidden loop clones its edges once it shows", async ({ page }) => {
  await mount(page, `<div id="wrap" style="display:none">${BASIC.replace('class="carousel"', 'class="carousel" data-sp-loop')}</div>`);
  await expect(page.locator("[data-sp-clone]")).toHaveCount(0);
  await page.evaluate(() => {
    document.querySelector<HTMLElement>("#wrap")!.style.display = "block";
  });
  await expect(page.locator("[data-sp-clone]")).toHaveCount(2);
  await expect.poll(() => scrollLeft(page)).toBe(200);
  await page.click("#prev");
  await expect.poll(() => scrollLeft(page)).toBe(600);
});

const LOOP = (vertical = false, attrs = "") => {
  const slides = Array.from({ length: 5 }, (_, i) => `<div class="carousel-item" id="s${i + 1}" style="flex: 0 0 100px; height: 100px">${i + 1}</div>`).join("");
  return `<div class="carousel ${vertical ? "carousel-vertical" : ""}" id="c" data-sp-loop ${attrs}>
    <div class="carousel-content" style="display: flex; ${vertical ? "flex-direction: column; height: 100px; overflow-y: auto" : "width: 100px; overflow-x: auto"}">${slides}</div>
    <button class="carousel-next" id="next">Next</button>
  </div>`;
};

const resizeLoop = (page: Page, size: number, vertical = false) =>
  page.evaluate(([v, s]) => (document.querySelector<HTMLElement>(".carousel-content")!.style[v ? "height" : "width"] = `${s}px`), [vertical, size] as const);

const firstInView = (page: Page, vertical = false) =>
  page.evaluate((v) => {
    const start = (el: Element) => el.getBoundingClientRect()[v ? "top" : "left"];
    const view = document.querySelector(".carousel-content")!;
    return [...view.querySelectorAll(":scope > .carousel-item:not([data-sp-clone])")].find((el) => Math.abs(start(el) - start(view)) < 1)?.id;
  }, vertical);

for (const vertical of [false, true]) {
  test(`a loop keeps going round when more slides fit after a resize (${vertical ? "vertical" : "horizontal"})`, async ({ page }) => {
    await mount(page, LOOP(vertical));
    const copies = page.locator("[data-sp-clone]");
    const first = () => firstInView(page, vertical);
    await expect(copies).toHaveCount(2);
    await page.click("#next");
    await expect.poll(first).toBe("s2");
    await resizeLoop(page, 300, vertical);
    await expect(copies).toHaveCount(6);
    expect(await first()).toBe("s2");
    for (const id of ["s3", "s4", "s5", "s1", "s2"]) {
      await page.click("#next");
      await expect.poll(first).toBe(id);
    }
    await resizeLoop(page, 100, vertical);
    await expect(copies).toHaveCount(2);
    expect(await first()).toBe("s2");
  });

  test(`a loop on its last slide stays there through a resize (${vertical ? "vertical" : "horizontal"})`, async ({ page }) => {
    await mount(page, LOOP(vertical));
    await page.evaluate(() => window.sp.carousel(document.getElementById("c")!)!.to(4));
    await expect.poll(() => firstInView(page, vertical)).toBe("s5");
    await page.waitForFunction(() => document.querySelector<HTMLElement>(".carousel-content")!.style.scrollSnapType === "");
    await trackChanges(page);
    for (const [size, copies] of [[300, 6], [100, 2]]) {
      await resizeLoop(page, size, vertical);
      await expect(page.locator("[data-sp-clone]")).toHaveCount(copies);
      await page.waitForTimeout(100);
      expect(await firstInView(page, vertical)).toBe("s5");
    }
    expect(await changes(page)).toEqual([]);
  });
}

test("a loop of thirds goes round by a native scroll and stays there", async ({ page }) => {
  await mount(page, LOOP().replace("width: 100px", "width: 844px").replaceAll("0 0 100px", "0 0 33.3333%"));
  await page.addStyleTag({ content: ".carousel-content { scroll-snap-type: x mandatory } .carousel-item { scroll-snap-align: start }" });
  await page.evaluate(() => window.sp.carousel(document.getElementById("c")!)!.to(4));
  await expect.poll(() => firstInView(page)).toBe("s5");
  await page.waitForFunction(() => document.querySelector<HTMLElement>(".carousel-content")!.style.scrollSnapType === "");
  await page.evaluate(() => {
    const content = document.querySelector(".carousel-content")!;
    const copy = [...content.querySelectorAll('[data-sp-clone="0"]')].at(-1)!;
    content.scrollBy({ left: copy.getBoundingClientRect().left - content.getBoundingClientRect().left, behavior: "smooth" });
  });
  await expect.poll(() => firstInView(page)).toBe("s1");
  await page.waitForTimeout(300);
  expect(await firstInView(page)).toBe("s1");
});

test("a loop with a smaller slide in view counts every press", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await mount(page, LOOP());
  await page.addStyleTag({ content: ".carousel-item { transform: scale(0.9); transform-origin: left } .carousel-item.big { transform: none }" });
  await page.evaluate(() => {
    const c = document.getElementById("c")!;
    const mark = () => document.querySelectorAll(".carousel-item:not([data-sp-clone])").forEach((el, i) => el.classList.toggle("big", i === window.sp.carousel(c)!.index()));
    c.addEventListener("sp-change", mark);
    mark();
  });
  for (const id of ["s2", "s3", "s4", "s5", "s1"]) {
    await page.click("#next");
    await expect.poll(() => firstInView(page)).toBe(id);
    await page.waitForTimeout(60);
    expect(await firstInView(page)).toBe(id);
  }
});

test("a loop that is resized on its way round lands on the first slide", async ({ page }) => {
  await mount(page, LOOP());
  await page.evaluate(async () => {
    const carousel = window.sp.carousel(document.getElementById("c")!)!;
    const content = document.querySelector<HTMLElement>(".carousel-content")!;
    carousel.to(4);
    while (content.style.scrollSnapType) await new Promise((r) => requestAnimationFrame(r));
    carousel.next();
    await new Promise((r) => setTimeout(r, 120));
    content.style.width = "300px";
  });
  await expect(page.locator("[data-sp-clone]")).toHaveCount(6);
  expect(await firstInView(page)).toBe("s1");
  expect(await page.evaluate(() => window.sp.carousel(document.getElementById("c")!)!.index())).toBe(0);
});

test("every press counts in a loop whose slides change size, with reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await mount(page, LOOP().replace("width: 100px", "width: 300px"));
  await expect(page.locator("[data-sp-clone]")).toHaveCount(6);
  await page.evaluate(() => document.querySelectorAll<HTMLElement>(".carousel-item").forEach((el) => (el.style.flexBasis = "150px")));
  await page.click("#next");
  await expect.poll(() => firstInView(page)).toBe("s2");
  await page.waitForTimeout(100);
  expect(await firstInView(page)).toBe("s2");
  await page.click("#next");
  await expect.poll(() => firstInView(page)).toBe("s3");
});

test("what other components add inside a slide doesn't hold a loop back", async ({ page }) => {
  await mount(page, LOOP().replaceAll(/(<div class="carousel-item"[^>]*>)/g, '$1<div data-sp-clone="" hidden></div>'));
  await page.evaluate(() => (document.body.style.margin = "0"));
  for (const id of ["s2", "s3"]) {
    await page.click("#next");
    await expect.poll(() => firstInView(page)).toBe(id);
    await page.waitForFunction(() => document.querySelector<HTMLElement>(".carousel-content")!.style.scrollSnapType === "");
    expect(await firstInView(page)).toBe(id);
  }
});

test("a loop sent to a slide as it shows lands on that slide", async ({ page }) => {
  await mount(page, `<div id="wrap" style="display:none">${BASIC.replace('class="carousel"', 'class="carousel" data-sp-loop')}</div>`);
  await trackChanges(page);
  await page.evaluate(() => {
    document.querySelector<HTMLElement>("#wrap")!.style.display = "block";
    window.sp.carousel(document.querySelector("#c")!)!.to(2);
  });
  await expect.poll(() => scrollLeft(page)).toBe(600);
  await page.waitForTimeout(100);
  expect(await page.evaluate(() => window.sp.carousel(document.querySelector("#c")!)!.index())).toBe(2);
});

test("a nested carousel keeps its own controls", async ({ page }) => {
  await mount(
    page,
    `<div class="carousel" id="c" style="position:relative;width:200px">
      <div class="carousel-content" style="display:flex;overflow-x:auto;width:200px">
        <div class="carousel-item" style="flex:0 0 200px;height:40px">1</div>
        <div class="carousel-item" style="flex:0 0 200px;height:40px">2</div>
      </div>
      <div class="carousel carousel-fade" id="inner">
        <div class="carousel-content">
          <div class="carousel-item active">a</div>
          <div class="carousel-item">b</div>
        </div>
        <button class="carousel-next" id="inner-next">In</button>
      </div>
      <button class="carousel-next" id="next">Out</button>
    </div>`,
  );
  await page.locator("#inner-next").click();
  await page.waitForTimeout(100);
  await expect(page.locator("#inner .carousel-item.active")).toHaveText("b");
  await expect.poll(() => scrollLeft(page)).toBe(0);
  await page.locator("#next").click();
  await expect.poll(() => scrollLeft(page)).toBe(200);
  await expect(page.locator("#inner-next")).toBeDisabled();
  await expect(page.locator("#next")).toBeDisabled();
});
