import { test, expect, mount, type Page } from "./fixtures";

test.beforeEach(async ({ page }) => {
  await page.goto("/index.html");
});

const val = (page: Page) =>
  page.evaluate(() =>
    document.querySelector<HTMLElement>(".slider")!.style.getPropertyValue("--val"),
  );

test("computes the initial fill on init", async ({ page }) => {
  await mount(page, `<input type="range" class="slider" min="0" max="100" value="50" />`);
  expect(await val(page)).toBe("50%");
});

test("updates the fill on input", async ({ page }) => {
  await mount(page, `<input type="range" class="slider" min="0" max="100" value="50" />`);
  await page.locator(".slider").fill("75");
  expect(await val(page)).toBe("75%");
});

test("paints a value the Back button restored", async ({ page }) => {
  await mount(page, `<input type="range" class="slider" min="0" max="100" value="50" />`);
  await page.evaluate(() => {
    document.querySelector<HTMLInputElement>(".slider")!.value = "75";
    window.dispatchEvent(new Event("pageshow"));
  });
  expect(await val(page)).toBe("75%");
});

test("maps custom min/max ranges to percentages", async ({ page }) => {
  await mount(page, `<input type="range" class="slider" min="100" max="200" value="150" />`);
  expect(await val(page)).toBe("50%");
});

test("falls back to the native 0-100 range when min/max are unset", async ({ page }) => {
  await mount(page, `<input type="range" class="slider" value="30" />`);
  expect(await val(page)).toBe("30%");
});

test("mirrors the value into data-sp-slider-value targets", async ({ page }) => {
  await mount(
    page,
    `<input type="range" class="slider" id="vol" min="0" max="100" value="40" />
     <span id="out" data-sp-slider-value="vol"></span>`,
  );
  await expect(page.locator("#out")).toHaveText("40");
  await page.locator(".slider").fill("80");
  await expect(page.locator("#out")).toHaveText("80");
});

test("a value label in the app's own words stays until the value changes", async ({ page }) => {
  await mount(
    page,
    `<input type="range" class="slider" id="vol" min="0" max="100" value="40" />
     <span id="out" data-sp-slider-value="vol"></span>`,
  );
  await page.evaluate(() => {
    document.querySelector("#out")!.textContent = "$40";
    window.dispatchEvent(new Event("pageshow"));
  });
  await expect(page.locator("#out")).toHaveText("$40");
  await page.evaluate(() => {
    const slider = document.querySelector<HTMLInputElement>("#vol")!;
    slider.value = "70";
    window.sp.slider(slider)!.update();
    document.querySelector("#out")!.textContent = "$70";
    return new Promise((r) => setTimeout(r));
  });
  await expect(page.locator("#out")).toHaveText("$70");
  await page.locator("#vol").fill("80");
  await expect(page.locator("#out")).toHaveText("80");
});

test("a form submits the slider value", async ({ page }) => {
  await mount(
    page,
    `<form>
       <input type="range" class="slider" name="volume" min="0" max="100" value="60" />
     </form>`,
  );
  const read = () =>
    page.evaluate(() => new FormData(document.querySelector("form")!).get("volume"));
  expect(await read()).toBe("60");
  await page.locator(".slider").fill("85");
  expect(await read()).toBe("85");
});

test("a form reset repaints the fill and its value targets", async ({ page }) => {
  await mount(
    page,
    `<form>
       <input type="range" class="slider" id="vol" value="60" />
       <span id="out" data-sp-slider-value="vol"></span>
       <button type="reset">Reset</button>
     </form>`,
  );
  await page.locator(".slider").fill("85");
  await page.locator("[type=reset]").click();
  await expect(page.locator("#out")).toHaveText("60");
  expect(await val(page)).toBe("60%");
});

test("sp.slider(el).update() refreshes after programmatic changes", async ({ page }) => {
  await mount(
    page,
    `<input type="range" class="slider" id="vol" min="0" max="100" value="40" />
     <span id="out" data-sp-slider-value="vol"></span>`,
  );
  await page.evaluate(() => {
    const el = document.querySelector<HTMLInputElement>(".slider")!;
    el.value = "90";
    (window as any).sp.slider(el).update();
  });
  expect(await val(page)).toBe("90%");
  await expect(page.locator("#out")).toHaveText("90");
});

test.describe("slider range", () => {
  const RANGE = `
    <div id="range" class="slider-range" style="--val-min: 25%; --val-max: 75%">
      <input id="lo" type="range" class="slider" max="100" value="25" />
      <input id="hi" type="range" class="slider" max="100" value="75" />
    </div>`;

  test("paints the shared fill from both values", async ({ page }) => {
    await mount(page, RANGE);
    await page.evaluate(() => {
      const lo = document.querySelector("#lo") as HTMLInputElement;
      lo.value = "40";
      lo.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const vars = await page.evaluate(() => {
      const el = document.querySelector("#range") as HTMLElement;
      return [el.style.getPropertyValue("--val-min"), el.style.getPropertyValue("--val-max")];
    });
    expect(vars).toEqual(["40%", "75%"]);
  });

  test("a form reset repaints the shared fill", async ({ page }) => {
    await mount(page, `<form>${RANGE}<button type="reset">Reset</button></form>`);
    await page.locator("#lo").fill("40");
    await expect(page.locator("#range")).toHaveCSS("--val-min", "40%");
    await page.locator("[type=reset]").click();
    await expect(page.locator("#range")).toHaveCSS("--val-min", "25%");
  });

  test("thumbs may meet but never cross", async ({ page }) => {
    await mount(page, RANGE);
    const value = await page.evaluate(() => {
      const lo = document.querySelector("#lo") as HTMLInputElement;
      lo.value = "90";
      lo.dispatchEvent(new Event("input", { bubbles: true }));
      return lo.value;
    });
    expect(value).toBe("75");
  });

  // Safari maps the pointer to other values on its own, unstyled thumb.
  const MET = `
    <style>
      .slider { appearance: none; width: 200px; margin: 0 }
      .slider::-webkit-slider-thumb { appearance: none; width: 16px; height: 16px }
    </style>
    <div id="range" class="slider-range">
      <input id="lo" type="range" class="slider" step="10" value="50" />
      <input id="hi" type="range" class="slider" step="10" value="50" />
    </div>`;

  const values = (page: Page) =>
    page.evaluate(() =>
      ["#lo", "#hi"].map((id) => (document.querySelector(id) as HTMLInputElement).value),
    );

  async function press(page: Page, id: string, from: number) {
    const box = (await page.locator(id).boundingBox())!;
    const y = box.y + box.height / 2;
    const to = (pct: number) => page.mouse.move(box.x + (box.width * pct) / 100, y, { steps: 10 });
    await to(from);
    await page.mouse.down();
    return to;
  }

  async function drag(page: Page, id: string, from: number, to: number[]) {
    const move = await press(page, id, from);
    for (const pct of to) await move(pct);
    await page.mouse.up();
  }

  const AT_MAX = MET.replaceAll('value="50"', 'value="100"');

  test("a dragged thumb pushes the one it meets", async ({ page }) => {
    await mount(page, MET);
    await drag(page, "#hi", 50, [-20]);
    expect(await values(page)).toEqual(["0", "0"]);
  });

  test("a pushed thumb stays when the drag turns back", async ({ page }) => {
    await mount(page, MET);
    const move = await press(page, "#hi", 50);
    await move(20);
    expect(await values(page)).toEqual(["20", "20"]);
    await move(120);
    await page.mouse.up();
    expect(await values(page)).toEqual(["20", "100"]);
  });

  test("thumbs stacked at the max part when the top one is dragged down", async ({ page }) => {
    await mount(page, AT_MAX);
    await drag(page, "#hi", 98, [20]);
    expect(await values(page)).toEqual(["20", "100"]);
  });

  test("an app can keep a gap between the thumbs, also at the ends", async ({ page }) => {
    await mount(page, MET.replace('value="50"', 'value="20"'));
    await page.evaluate(() => {
      const [lo, hi] = [...document.querySelectorAll<HTMLInputElement>("#range input")];
      lo.addEventListener("input", () => (lo.value = String(Math.min(Number(lo.value), Number(hi.value) - 10))));
      hi.addEventListener("input", () => (hi.value = String(Math.max(Number(hi.value), Number(lo.value) + 10))));
    });
    await drag(page, "#lo", 20, [120]);
    expect(await values(page)).toEqual(["90", "100"]);
  });

  test("a drag that moves another thumb fires change on it", async ({ page }) => {
    await mount(page, AT_MAX);
    await page.evaluate(() => {
      (window as any).changed = [];
      document.querySelector("#range")!.addEventListener("change", (e) => {
        (window as any).changed.push((e.target as HTMLElement).id);
      });
    });
    await drag(page, "#hi", 98, [20]);
    expect(await page.evaluate(() => (window as any).changed)).toEqual(["lo"]);
  });

  test("an input listener added before the slider starts reads the corrected value", async ({ page }) => {
    const seen = await page.evaluate(async (html) => {
      const box = document.createElement("div");
      box.innerHTML = html;
      const lo = box.querySelector<HTMLInputElement>("#lo")!;
      const values: string[] = [];
      lo.addEventListener("input", () => values.push(lo.value));
      document.body.append(box);
      await new Promise((r) => requestAnimationFrame(r));
      lo.value = "90";
      lo.dispatchEvent(new Event("input", { bubbles: true }));
      return values;
    }, RANGE);
    expect(seen).toEqual(["75"]);
  });

  // Like a framework: each input shows the state, which only its own events set.
  async function control(page: Page) {
    await page.evaluate(() => {
      const inputs = [...document.querySelectorAll<HTMLInputElement>("#range input")];
      const state: Record<string, string> = Object.fromEntries(inputs.map((el) => [el.id, el.value]));
      (window as any).state = state;
      document.addEventListener("input", (e) => {
        const target = e.target as HTMLInputElement;
        state[target.id] = target.value;
        for (const el of inputs) el.value = state[el.id];
      });
    });
  }
  const state = (page: Page) => page.evaluate(() => Object.values((window as any).state));

  test("a controlled range follows the thumb a drag pushes", async ({ page }) => {
    await mount(page, MET);
    await control(page);
    const move = await press(page, "#hi", 50);
    await move(20);
    expect(await state(page)).toEqual(["20", "20"]);
    expect(await values(page)).toEqual(["20", "20"]);
    await move(80);
    await page.mouse.up();
    expect(await state(page)).toEqual(["20", "80"]);
    expect(await values(page)).toEqual(["20", "80"]);
    await expect(page.locator("#range")).toHaveCSS("--val-min", "20%");
    await expect(page.locator("#range")).toHaveCSS("--val-max", "80%");
  });

  test("a controlled range follows two thumbs that a drag pushes", async ({ page }) => {
    await mount(page, MET.replace('step="10" value="50"', 'step="10" value="20"').replace("</div>", '<input id="top" type="range" class="slider" step="10" value="60" /></div>'));
    await control(page);
    await drag(page, "#lo", 20, [80]);
    expect(await state(page)).toEqual(["80", "80", "80"]);
  });

  test("a controlled range follows thumbs stacked at the max", async ({ page }) => {
    await mount(page, AT_MAX);
    await control(page);
    await drag(page, "#hi", 98, [20]);
    expect(await state(page)).toEqual(["20", "100"]);
    expect(await values(page)).toEqual(["20", "100"]);
  });

  test("value targets follow thumbs the drag moved", async ({ page }) => {
    await mount(
      page,
      AT_MAX +
        '<span id="lo-out" data-sp-slider-value="lo"></span><span id="hi-out" data-sp-slider-value="hi"></span>',
    );
    await drag(page, "#hi", 98, [20]);
    await expect(page.locator("#lo-out")).toHaveText("20");
    await expect(page.locator("#hi-out")).toHaveText("100");
  });

  test("the keyboard stops a thumb at its neighbor", async ({ page }) => {
    await mount(page, MET);
    await page.locator("#hi").focus();
    await page.keyboard.press("ArrowLeft");
    expect(await values(page)).toEqual(["50", "50"]);
  });
});
