import { test, expect, type Page } from "./fixtures";

test.beforeEach(async ({ page }) => {
  await page.goto("/index.html");
});

const toasts = (page: Page) => page.locator(".toast");

test("creates a toast in a top-layer live region", async ({ page }) => {
  await page.evaluate(() => (window as any).sp.toast("Saved", { duration: 0 }));
  await expect(toasts(page)).toHaveCount(1);
  await expect(toasts(page)).toHaveClass(/shown/);
  await expect(toasts(page)).toHaveAttribute("role", "status");

  const container = page.locator("[data-sp-toast-container]");
  await expect(container).toHaveAttribute("aria-live", "polite");
  await expect(container).toHaveClass(/toaster-bottom-right/);
  expect(await container.evaluate((el) => el.matches(":popover-open"))).toBe(true);
});

test("stacks toasts with offsets, newest closest to the edge", async ({ page }) => {
  await page.evaluate(() => {
    (window as any).sp.toast("One", { duration: 0 });
    (window as any).sp.toast("Two", { duration: 0 });
  });
  await expect(toasts(page)).toHaveCount(2);
  const offsets = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>(".toast")].map((el) => [
      el.textContent?.trim(),
      el.style.getPropertyValue("--offset"),
    ]),
  );
  expect(offsets).toEqual([
    ["One", expect.stringMatching(/^-[1-9]\d*px$/)],
    ["Two", "0px"],
  ]);
});

test("computes the collapsed stack variables", async ({ page }) => {
  await page.evaluate(() => {
    for (const t of ["One", "Two", "Three", "Four"]) {
      (window as any).sp.toast(t, { duration: 0 });
    }
  });
  await expect(toasts(page)).toHaveCount(4);
  const stack = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>(".toast")].map((el) => ({
      title: el.querySelector(".toast-title")?.textContent,
      index: el.style.getPropertyValue("--index"),
      z: el.style.zIndex,
      stacked: el.hasAttribute("data-sp-stacked"),
      overflow: el.hasAttribute("data-sp-stack-overflow"),
    })),
  );
  // DOM order is oldest-first; the newest toast gets index 0 and the top z.
  expect(stack).toEqual([
    { title: "One", index: "3", z: "1", stacked: true, overflow: true },
    { title: "Two", index: "2", z: "2", stacked: true, overflow: false },
    { title: "Three", index: "1", z: "3", stacked: true, overflow: false },
    { title: "Four", index: "0", z: "4", stacked: false, overflow: false },
  ]);

  const frontHeight = await page.evaluate(() =>
    document
      .querySelector<HTMLElement>("[data-sp-toast-container]")!
      .style.getPropertyValue("--front-toast-height"),
  );
  expect(frontHeight).toMatch(/px$/);
});

test("emits the lifecycle events", async ({ page }) => {
  const events = await page.evaluate(async () => {
    const seen: string[] = [];
    for (const type of ["show", "shown", "hide", "hidden"]) {
      document.addEventListener(`sp-${type}`, () => seen.push(type));
    }
    const t = (window as any).sp.toast("Hello", { duration: 0 });
    await new Promise((r) => setTimeout(r, 200));
    await t.dismiss();
    return seen;
  });
  expect(events).toEqual(["show", "shown", "hide", "hidden"]);
});

test("auto-dismisses after its duration and removes the container", async ({ page }) => {
  await page.evaluate(() => (window as any).sp.toast("Bye", { duration: 100 }));
  await expect(toasts(page)).toHaveCount(1);
  await expect(toasts(page)).toHaveCount(0);
  await expect(page.locator("[data-sp-toast-container]")).toHaveCount(0);
});

test("duration 0 makes a toast sticky", async ({ page }) => {
  await page.evaluate(() => (window as any).sp.toast("Sticky", { duration: 0 }));
  await page.waitForTimeout(300);
  await expect(toasts(page)).toHaveCount(1);
});

test("hovering also holds a toast that arrives or updates meanwhile", async ({ page }) => {
  await page.evaluate(() => ((window as any).first = (window as any).sp.toast("One", { duration: 0 })));
  await toasts(page).hover();
  await page.evaluate(() => {
    (window as any).first.update({ title: "Updated", duration: 200 });
    (window as any).sp.toast("Two", { duration: 200 });
  });
  await page.waitForTimeout(500);
  await expect(toasts(page)).toHaveCount(2);
  await page.mouse.move(0, 0);
  await expect(toasts(page)).toHaveCount(0);
});

test("hovering pauses the auto-dismiss timer", async ({ page }) => {
  await page.evaluate(() => (window as any).sp.toast("Hover me", { duration: 300 }));
  await toasts(page).hover();
  await page.waitForTimeout(600);
  await expect(toasts(page)).toHaveCount(1);
  await page.mouse.move(0, 0);
  await expect(toasts(page)).toHaveCount(0);
});

test("the close button dismisses", async ({ page }) => {
  await page.evaluate(() => (window as any).sp.toast("Close me", { duration: 0 }));
  await toasts(page).hover();
  await page.click(".toast-close");
  await expect(toasts(page)).toHaveCount(0);
});

test("the action button runs its callback and dismisses", async ({ page }) => {
  await page.evaluate(() => {
    (window as any).sp.toast("Deleted", {
      duration: 0,
      action: { label: "Undo", onClick: () => ((window as any).__undone = true) },
    });
  });
  await page.click(".toast-action");
  expect(await page.evaluate(() => (window as any).__undone)).toBe(true);
  await expect(toasts(page)).toHaveCount(0);
});

const focusedToast = (page: Page) =>
  page.evaluate(() => document.activeElement?.closest(".toast")?.querySelector(".toast-title")?.textContent ?? document.activeElement?.id);

test("closing a toast from the keyboard moves focus to a neighbour, then back", async ({ page, tab }) => {
  await page.evaluate(() => {
    document.body.innerHTML = '<button id="start">Start</button>';
    for (const title of ["One", "Two", "Three"]) (window as any).sp.toast(title, { duration: 0 });
  });
  await page.focus("#start");
  await tab();
  await tab();
  expect(await focusedToast(page)).toBe("Two");
  await page.keyboard.press("Enter");
  expect(await focusedToast(page)).toBe("One");
  await page.keyboard.press("Enter");
  expect(await focusedToast(page)).toBe("Three");
  await page.keyboard.press("Enter");
  expect(await focusedToast(page)).toBe("start");
  await expect(toasts(page)).toHaveCount(0);
});

test("focus entering the toasts from nowhere has nothing to return to", async ({ page, tab }) => {
  await page.evaluate(() => {
    document.body.innerHTML = '<button id="start">Start</button>';
    (window as any).sp.toast("One", { duration: 0 });
  });
  await page.focus("#start");
  await tab();
  await tab({ shift: true });
  await page.evaluate(() => {
    (document.activeElement as HTMLElement).blur();
    document.querySelector<HTMLElement>(".toast-close")!.focus({ focusVisible: true } as FocusOptions);
  });
  await page.keyboard.press("Enter");
  expect(await page.evaluate(() => document.activeElement?.id)).not.toBe("start");
});

test("closing a toast with the mouse leaves focus alone", async ({ page }) => {
  await page.evaluate(() => {
    (window as any).sp.toast("One", { duration: 0 });
    (window as any).sp.toast("Two", { duration: 0 });
  });
  await page.locator(".toast-close").first().click();
  await expect(toasts(page)).toHaveCount(1);
  expect(await page.evaluate(() => !!document.activeElement?.closest(".toast"))).toBe(false);
});

test("renders the icon, content, action and close button in one row", async ({ page }) => {
  await page.evaluate(() =>
    (window as any).sp.toast.success("Saved", {
      duration: 0,
      description: "All changes are stored.",
      action: { label: "Undo", onClick: () => {} },
    }),
  );
  const parts = await toasts(page).evaluate((el) =>
    [...el.children].map((child) => child.classList[child.classList.length - 1]),
  );
  expect(parts).toEqual(["toast-icon", "toast-content", "toast-action", "toast-close"]);
});

test("a loading toast keeps its row order once it settles", async ({ page }) => {
  await page.evaluate(() => {
    const t = (window as any).sp.toast.loading("Saving...", { action: { label: "Cancel", onClick: () => {} } });
    t.update({ title: "Saved", type: "success", duration: 0 });
  });
  const parts = await toasts(page).evaluate((el) =>
    [...el.children].map((child) => child.classList[child.classList.length - 1]),
  );
  expect(parts).toEqual(["toast-icon", "toast-content", "toast-action", "toast-close"]);
});

test("update swaps content and type in place", async ({ page }) => {
  await page.evaluate(() => {
    const t = (window as any).sp.toast.loading("Saving...");
    (window as any).__toast = t;
  });
  await expect(toasts(page)).toHaveClass(/toast-loading/);
  await page.evaluate(() =>
    (window as any).__toast.update({ title: "Saved", type: "success", duration: 0 }),
  );
  await expect(toasts(page)).toHaveClass(/toast-success/);
  await expect(toasts(page)).not.toHaveClass(/toast-loading/);
  await expect(page.locator(".toast-title")).toHaveText("Saved");
});

test("sugar methods set the type", async ({ page }) => {
  await page.evaluate(() => (window as any).sp.toast.error("Nope", { duration: 0 }));
  await expect(toasts(page)).toHaveClass(/toast-error/);
  expect(await page.locator(".toast-icon").count()).toBe(1);
});

test("loading toasts are sticky and dismissible", async ({ page }) => {
  await page.evaluate(() => (window as any).sp.toast("Working", { type: "loading" }));
  await page.waitForTimeout(300);
  await expect(toasts(page)).toHaveCount(1);
  expect(await page.locator(".toast-close").count()).toBe(1);
});

for (const [name, start] of [
  ["promise", "sp.toast.promise(new Promise((_, no) => (window.fail = no)), { loading: 'Saving...', success: 'Saved', error: 'Failed' })"],
  ["update", "{ const t = sp.toast.loading('Saving...', { position: 'top-left' }); window.fail = () => t.update({ title: 'Failed', type: 'error' }) }"],
]) {
  test(`the result still shows when the user closed the loading toast (${name})`, async ({ page }) => {
    await page.evaluate(start);
    await page.locator(".toast-close").click();
    await expect(toasts(page)).toHaveCount(0);
    await page.evaluate("window.fail()");
    await expect(toasts(page)).toHaveClass(/toast-error/);
    await expect(toasts(page)).toHaveText("Failed");
    await expect(page.locator(".toaster")).toHaveClass(name === "update" ? /top-left/ : /bottom-right/);
    await page.locator(".toast-close").click();
    await expect(toasts(page)).toHaveCount(0);
  });
}

test("a closed loading toast stays away for progress, and one that a script dismissed for good", async ({ page }) => {
  await page.evaluate(() => {
    const { toast } = (window as any).sp;
    (window as any).first = toast.loading("10%");
    (window as any).second = toast.loading("Saving...", { position: "top-left" });
    (window as any).second.dismiss();
  });
  await page.locator(".toaster-bottom-right .toast-close").click();
  await expect(toasts(page)).toHaveCount(0);
  await page.evaluate(() => {
    (window as any).first.update({ title: "50%", type: "loading" });
    (window as any).second.update({ title: "Saved", type: "success" });
  });
  await expect(toasts(page)).toHaveCount(0);
});

for (const all of [false, true]) {
  test(`a script can dismiss a loading toast that the user closed before (${all ? "all" : "by id"})`, async ({ page }) => {
    await page.evaluate(() => ((window as any).t = (window as any).sp.toast.loading("Saving...")));
    await page.locator(".toast-close").click();
    await expect(toasts(page)).toHaveCount(0);
    await page.evaluate((all) => {
      const { t, sp } = window as any;
      if (all) sp.toast.dismiss();
      else t.dismiss();
      t.update({ title: "Saved", type: "success" });
    }, all);
    await expect(toasts(page)).toHaveCount(0);
  });
}

test("a non-dismissible loading toast stays without a close button once it settles", async ({ page }) => {
  await page.evaluate(() => {
    const t = (window as any).sp.toast.loading("Saving...", { dismissible: false });
    t.update({ title: "Saved", type: "success", duration: 0 });
  });
  await expect(page.locator(".toast-title")).toHaveText("Saved");
  expect(await page.locator(".toast-close").count()).toBe(0);
});

test("dismiss with no argument clears every toast", async ({ page }) => {
  await page.evaluate(() => {
    (window as any).sp.toast("One", { duration: 0 });
    (window as any).sp.toast("Two", { duration: 0, position: "top-left" });
  });
  await expect(toasts(page)).toHaveCount(2);
  await page.evaluate(() => (window as any).sp.toast.dismiss());
  await expect(toasts(page)).toHaveCount(0);
});

test("promise shows loading, then swaps to the settled state", async ({ page }) => {
  await page.evaluate(() => {
    (window as any).sp.toast.promise(
      new Promise((resolve) => setTimeout(() => resolve({ name: "report.pdf" }), 300)),
      {
        loading: "Uploading...",
        success: (data: any) => `Uploaded ${data.name}`,
        error: "Upload failed",
      },
    );
  });
  await expect(toasts(page)).toHaveText(/Uploading/);
  await expect(toasts(page)).toHaveClass(/toast-loading/);
  await expect(toasts(page)).toHaveText(/Uploaded report.pdf/);
  await expect(toasts(page)).toHaveClass(/toast-success/);
  expect(await page.locator(".toast-close").count()).toBe(1);
});

test("a [data-sp-toast] element fires as a toast", async ({ page }) => {
  await page.evaluate(() => {
    const el = document.createElement("div");
    el.id = "flash";
    el.setAttribute(
      "data-sp-toast",
      JSON.stringify({ title: "Post created", type: "success", duration: 0 }),
    );
    document.body.appendChild(el);
  });
  await expect(toasts(page)).toHaveCount(1);
  await expect(page.locator(".toast-title")).toHaveText("Post created");
  await expect(toasts(page)).toHaveClass(/toast-success/);
  await expect(page.locator("#flash")).not.toHaveAttribute("data-sp-toast");
});

test("a plain string [data-sp-toast] works too", async ({ page }) => {
  await page.evaluate(() => {
    const el = document.createElement("div");
    el.setAttribute("data-sp-toast", "Changes saved");
    document.body.appendChild(el);
  });
  await expect(page.locator(".toast-title")).toHaveText("Changes saved");
});

// A framework that rendered the trigger still owns it, and may update its
// value or remove it later.
test.describe("framework rendering", () => {
  test("a fired [data-sp-toast] stays for the framework that rendered it", async ({ page }) => {
    const error = await page.evaluate(async () => {
      const parent = document.createElement("div");
      document.body.appendChild(parent);
      const el = document.createElement("div");
      el.setAttribute("data-sp-toast", "Saved");
      parent.appendChild(el);
      await new Promise((r) => setTimeout(r, 50));
      try {
        parent.removeChild(el);
        return null;
      } catch (e) {
        return (e as Error).name;
      }
    });
    expect(error).toBe(null);
    await expect(page.locator(".toast-title")).toHaveText("Saved");
  });

  test("a page snapshot restored with a fired [data-sp-toast] does not fire it again", async ({ page }) => {
    await page.evaluate(async () => {
      document.body.innerHTML = '<main><div data-sp-toast="Saved"></div></main>';
      await new Promise((r) => setTimeout(r, 50));
      const snapshot = document.querySelector("main")!.cloneNode(true);
      document.querySelector("main")!.replaceWith(snapshot);
      await new Promise((r) => setTimeout(r, 50));
    });
    await expect(page.locator(".toast-title")).toHaveCount(1);
  });

  test("a toast that comes with a new page can be dismissed when the last one was still leaving", async ({ page }) => {
    await page.evaluate(() => {
      const { toast } = (window as any).sp;
      const { id } = toast("Deleted", { duration: 0 });
      const animation = document.querySelector(".toast")!.animate([], 60000);
      const left = toast.dismiss(id);
      (window as any).leave = () => (animation.finish(), left);
      const next = document.createElement("body");
      next.innerHTML = `<div data-sp-toast='{"title":"Restored","duration":0}'></div>`;
      document.body.replaceWith(next);
    });
    await expect(page.locator(".toast-title")).toHaveText("Restored");
    await page.evaluate(() => (window as any).leave());
    await page.click(".toast-close");
    await expect(page.locator(".toast")).toHaveCount(0);
  });

  test("a new value on the same element fires again", async ({ page }) => {
    await page.evaluate(async () => {
      const el = document.createElement("div");
      el.id = "flash";
      el.setAttribute("data-sp-toast", "Saved");
      document.body.appendChild(el);
      await new Promise((r) => setTimeout(r, 50));
      el.setAttribute("data-sp-toast", "Deleted");
    });
    await expect(page.locator(".toast-title")).toHaveText(["Saved", "Deleted"]);
  });
});

test.describe("with a modal dialog", () => {
  const DIALOG = `
    <button id="open">Open</button>
    <dialog id="dialog" class="dialog" data-sp-toggle="#open"><div class="dialog-panel">Panel</div></dialog>`;

  const open = async (page: Page) => {
    await page.click("#open");
    await expect(page.locator("#dialog")).toHaveClass(/shown/);
  };
  const add = (page: Page, title: string) =>
    page.evaluate(
      (t) => (window as any).sp.toast(t, { duration: 0, action: { label: "Undo", onClick: () => ((window as any).undone = t) } }),
      title,
    );
  // Hit testing skips what is inert or lies behind the dialog.
  const reachable = (page: Page) =>
    page.locator(".toast-action").last().evaluate((el) => {
      const { x, y, width, height } = el.getBoundingClientRect();
      return document.elementFromPoint(x + width / 2, y + height / 2) === el;
    });

  test.beforeEach(async ({ page }) => {
    await page.evaluate((html) => (document.body.innerHTML = html), DIALOG);
  });

  test("a toast's action runs and the dialog stays open", async ({ page }) => {
    await open(page);
    await add(page, "Saved");
    await page.locator(".toast-action").click();
    expect(await page.evaluate(() => (window as any).undone)).toBe("Saved");
    await expect(page.locator("#dialog")).toHaveClass(/shown/);
    await expect(toasts(page)).toHaveCount(0);
  });

  test("a toast's events pass the dialog by and still reach the page", async ({ page }) => {
    await page.evaluate(() => {
      const seen = ((window as any).seen = [] as string[]);
      const dialog = document.querySelector<HTMLElement>("#dialog")!;
      const log = (where: string) => (e: Event) => seen.push(`${where} ${e.type} ${(e.target as HTMLElement).className.split(" ")[0]}`);
      (window as any).inline = log("inline");
      dialog.setAttribute("data-sp-on-hidden", "inline(event)");
      dialog.addEventListener("sp-hidden", log("dialog"));
      document.addEventListener("sp-hidden", log("document"));
    });
    await open(page);
    await page.evaluate(() => (window as any).sp.toast("Saved", { duration: 100 }));
    const seen = () => page.evaluate(() => (window as any).seen);
    await expect.poll(seen).toEqual(["document sp-hidden toast"]);
    await page.keyboard.press("Escape");
    await expect.poll(seen).toEqual(["document sp-hidden toast", "dialog sp-hidden dialog", "inline sp-hidden dialog", "document sp-hidden dialog"]);
  });

  test("a listener on the toast itself hears its events once", async ({ page }) => {
    await open(page);
    await page.evaluate(() => {
      const { id } = (window as any).sp.toast("Saved", { duration: 100 });
      const seen = ((window as any).seen = [] as string[]);
      const el = document.querySelector(`[data-sp-toast-id="${id}"]`)!;
      for (const type of ["sp-show", "sp-hide", "sp-hidden"]) el.addEventListener(type, () => seen.push(type));
    });
    await expect.poll(() => page.evaluate(() => (window as any).seen)).toEqual(["sp-show", "sp-hide", "sp-hidden"]);
  });

  test("toasts already on screen move over the dialog, and back when it closes", async ({ page }) => {
    await add(page, "First");
    await open(page);
    expect(await reachable(page)).toBe(true);
    await page.keyboard.press("Escape");
    await expect(page.locator("#dialog")).toHaveClass("dialog");
    expect(await reachable(page)).toBe(true);
    await expect(page.locator("body > .toaster")).toHaveCount(1);
  });

  test("toasts follow the topmost dialog, whatever its place on the page", async ({ page }) => {
    await page.evaluate(() => document.body.insertAdjacentHTML("afterbegin", '<dialog id="confirm" class="dialog">Sure?</dialog>'));
    await open(page);
    await add(page, "Saved");
    await page.evaluate(() => (window as any).sp.dialog(document.querySelector("#confirm")).show());
    await expect(page.locator("#confirm > .toaster")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(page.locator("#dialog > .toaster")).toHaveCount(1);
    await expect.poll(() => reachable(page)).toBe(true);
  });

  test("a toast fired while the dialog closes slides in on the page", async ({ page }) => {
    await open(page);
    await page.evaluate(() => (window as any).sp.dialog(document.querySelector("#dialog")).hide());
    await add(page, "Saved");
    await expect(page.locator("body > .toaster")).toHaveCount(1);
  });

  test("a toast that arrives with new dialog content joins the ones there", async ({ page }) => {
    await open(page);
    await add(page, "First");
    await page.evaluate(() => (document.querySelector("#dialog")!.innerHTML = '<div class="dialog-panel" data-sp-toast="Second">New</div>'));
    await expect(toasts(page)).toHaveCount(2);
    await page.evaluate(() => {
      document.querySelector("#dialog")!.remove();
      (window as any).sp.toast("Third", { duration: 0 });
    });
    await expect(toasts(page)).toHaveCount(3);
    await expect(page.locator(".toaster")).toHaveCount(1);
  });

  test("toasts outlive a dialog that is closed natively, removed or morphed", async ({ page }) => {
    await open(page);
    await add(page, "Saved");
    await page.evaluate(() => document.querySelector("#dialog > .toaster")!.remove());
    await expect(page.locator("#dialog > .toaster")).toHaveCount(1);
    expect(await reachable(page)).toBe(true);

    await page.evaluate(() => document.querySelector<HTMLDialogElement>("#dialog")!.close());
    await expect(page.locator("body > .toaster")).toHaveCount(1);

    await open(page);
    await page.evaluate(() => document.querySelector("#dialog")!.remove());
    await expect(page.locator("body > .toaster")).toHaveCount(1);
    expect(await reachable(page)).toBe(true);
  });
});
