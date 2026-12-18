import { expect, test, type Page } from "@playwright/test";
import loadFixtureAndGetMapHandle from "./helpers/loadFixtureAndGetMapHandle";
import type { Marker } from "../../src/index";

// Uses the `markers` fixture: `?view=icons` puts every built-in icon on circle markers at each size (`icon-<name>-<size>`),
// on the maptiler shape (`icon-<name>-maptiler`) and on squares with a custom content colour (`icon-<name>-custom`).
// The default view has a marker per shape and content type (`circle-text`, `circle-image`, `maptiler-m`, …).

type IconInfo = {
  getIcon: string | undefined;
  getContent: string | undefined;
  icon: string | null;
  text: string | null;
  image: boolean;
  fill: string | null;
  width: number;
  height: number;
};

async function loadFixture(page: Page, queryParams?: { view?: "icons" }) {
  await loadFixtureAndGetMapHandle({ fixture: "markers", page, lazy: true, queryParams });

  expect(await page.title()).toBe("MapTiler E2E Markers");
  await page.waitForFunction(() => document.body.dataset.ready === "true");
}

/** Calls a setter on a marker, then waits for the batched DOM update to flush. */
async function update(page: Page, id: string, change: "setIcon" | "setContent" | "setContentColor" | "setSize", value: string | undefined) {
  await page.evaluate(
    ([id, change, value]) => {
      const marker = (window as unknown as { __markers: Record<string, Marker> }).__markers[id];
      (marker[change] as (value: string | undefined) => void).call(marker, value);
    },
    [id, change, value] as const,
  );
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

/** Reads a marker's content: the getters, the drawn icon (its name, rendered fill and on-screen size), any text and any image. */
async function readContent(page: Page, id: string): Promise<IconInfo> {
  return page.evaluate((id) => {
    const marker = (window as unknown as { __markers: Record<string, Marker> }).__markers[id];
    if (!marker) throw new Error(`No marker "${id}"`);
    const element = marker.getElement();
    const group = element.querySelector<SVGGElement>(".marker-shape g.marker-content[data-icon]");
    const path = group?.querySelector("path");
    // a hidden shape SVG (xs) renders nothing
    const box = path?.getBoundingClientRect();
    const drawn = Boolean(box && box.width > 0);
    return {
      getIcon: marker.getIcon(),
      getContent: marker.getContent(),
      icon: drawn ? (group?.dataset.icon ?? null) : null,
      text: element.querySelector(".marker-shape text.marker-content")?.textContent ?? null,
      image: Boolean(element.querySelector(".marker-shape image.marker-content")),
      fill: path && drawn ? getComputedStyle(path).fill : null,
      width: box?.width ?? 0,
      height: box?.height ?? 0,
    };
  }, id);
}

test("setIcon() draws an icon on a marker without one, and getIcon() returns it", async ({ page }) => {
  await loadFixture(page);

  expect((await readContent(page, "circle-m")).getIcon).toBeUndefined();
  await update(page, "circle-m", "setIcon", "star");

  expect(await readContent(page, "circle-m")).toMatchObject({ getIcon: "star", icon: "star" });
});

test("setIcon() replaces another icon", async ({ page }) => {
  await loadFixture(page, { view: "icons" });

  expect((await readContent(page, "icon-cafe-l")).getIcon).toBe("cafe");
  await update(page, "icon-cafe-l", "setIcon", "star");

  expect(await readContent(page, "icon-cafe-l")).toMatchObject({ getIcon: "star", icon: "star" });
});

test("setIcon() replaces text content, and setContent() replaces the icon", async ({ page }) => {
  await loadFixture(page);

  await update(page, "circle-text", "setIcon", "star");
  expect(await readContent(page, "circle-text")).toMatchObject({ getIcon: "star", getContent: undefined, icon: "star", text: null });

  await update(page, "circle-text", "setContent", "AB");
  expect(await readContent(page, "circle-text")).toMatchObject({ getIcon: undefined, getContent: "AB", icon: null, text: "AB" });
});

test("setIcon() replaces image (url) content", async ({ page }) => {
  await loadFixture(page);

  expect((await readContent(page, "circle-image")).image).toBe(true);
  await update(page, "circle-image", "setIcon", "star");

  expect(await readContent(page, "circle-image")).toMatchObject({ icon: "star", image: false });
});

test("clearing the icon removes it, and brings back the default icon of the maptiler shape", async ({ page }) => {
  await loadFixture(page, { view: "icons" });

  await update(page, "icon-cafe-l", "setIcon", undefined);
  expect(await readContent(page, "icon-cafe-l")).toMatchObject({ getIcon: undefined, icon: null });

  await update(page, "icon-cafe-maptiler", "setIcon", undefined);
  expect(await readContent(page, "icon-cafe-maptiler")).toMatchObject({ getIcon: undefined, icon: "maptiler" });
});

test("draws the icon in the content colour, and redraws it when the content colour changes", async ({ page }) => {
  await loadFixture(page, { view: "icons" });

  await update(page, "icon-cafe-custom", "setIcon", "star");
  expect((await readContent(page, "icon-cafe-custom")).fill).toBe("rgb(239, 71, 111)");

  await update(page, "icon-cafe-custom", "setContentColor", "#118ab2");
  expect((await readContent(page, "icon-cafe-custom")).fill).toBe("rgb(17, 138, 178)");
});

test("draws the icon at the current size: 16, 12 and 8 px boxes for l, m and s", async ({ page }) => {
  await loadFixture(page, { view: "icons" });

  // the square icon's path spans 14 of its 16 units, so it measures 14/16 of the icon box
  for (const [size, box] of [
    ["l", 16],
    ["m", 12],
    ["s", 8],
  ] as const) {
    const id = `icon-cafe-${size}`;
    await update(page, id, "setIcon", "square");
    const info = await readContent(page, id);
    expect.soft(info.width, `square icon width at ${size}`).toBeCloseTo((box * 14) / 16, 0);
    expect.soft(info.height, `square icon height at ${size}`).toBeCloseTo((box * 14) / 16, 0);
  }
});

test("redraws the icon for the new size when the size changes", async ({ page }) => {
  await loadFixture(page, { view: "icons" });

  await update(page, "icon-cafe-l", "setIcon", "square");
  await update(page, "icon-cafe-l", "setSize", "s");

  const info = await readContent(page, "icon-cafe-l");
  expect(info.icon).toBe("square");
  expect(info.width).toBeCloseTo((8 * 14) / 16, 0);
});

test("shows no icon at xs", async ({ page }) => {
  await loadFixture(page, { view: "icons" });

  await update(page, "icon-cafe-xs", "setIcon", "star");
  expect(await readContent(page, "icon-cafe-xs")).toMatchObject({ getIcon: "star", icon: null });

  await update(page, "icon-cafe-l", "setIcon", "star");
  await update(page, "icon-cafe-l", "setSize", "xs");
  expect(await readContent(page, "icon-cafe-l")).toMatchObject({ getIcon: "star", icon: null });
});

//#region Screenshots

/** Screenshots one marker's element, so the drawn icon itself is compared, not only its `data-icon`. */
async function expectMarkerScreenshot(page: Page, id: string, name: string) {
  await page.evaluate((id) => {
    (window as unknown as { __markers: Record<string, Marker> }).__markers[id].getElement().dataset.testid = id;
  }, id);
  await expect(page.getByTestId(id)).toHaveScreenshot(name, { animations: "disabled" });
}

test("screenshot: setIcon() draws an icon on a marker without one", async ({ page }) => {
  await loadFixture(page);

  await update(page, "circle-m", "setIcon", "star");
  await expectMarkerScreenshot(page, "circle-m", "marker-icon-set.png");
});

test("screenshot: setIcon() replaces another icon", async ({ page }) => {
  await loadFixture(page, { view: "icons" });

  await update(page, "icon-cafe-l", "setIcon", "star");
  await expectMarkerScreenshot(page, "icon-cafe-l", "marker-icon-replaces-icon.png");
});

test("screenshot: setIcon() replaces text and image content", async ({ page }) => {
  await loadFixture(page);

  await update(page, "circle-text", "setIcon", "star");
  await expectMarkerScreenshot(page, "circle-text", "marker-icon-replaces-text.png");

  await update(page, "circle-image", "setIcon", "star");
  await expectMarkerScreenshot(page, "circle-image", "marker-icon-replaces-image.png");
});

test("screenshot: clearing the icon brings back the default icon of the maptiler shape", async ({ page }) => {
  await loadFixture(page, { view: "icons" });

  await update(page, "icon-cafe-maptiler", "setIcon", undefined);
  await expectMarkerScreenshot(page, "icon-cafe-maptiler", "marker-icon-cleared-maptiler.png");
});

test("screenshot: the icon follows a content colour change", async ({ page }) => {
  await loadFixture(page, { view: "icons" });

  await update(page, "icon-cafe-custom", "setIcon", "star");
  await update(page, "icon-cafe-custom", "setContentColor", "#118ab2");
  await expectMarkerScreenshot(page, "icon-cafe-custom", "marker-icon-content-color.png");
});

test("screenshot: the icon is drawn at each size", async ({ page }) => {
  await loadFixture(page, { view: "icons" });

  for (const size of ["l", "m", "s"] as const) {
    const id = `icon-cafe-${size}`;
    await update(page, id, "setIcon", "star");
    await expectMarkerScreenshot(page, id, `marker-icon-size-${size}.png`);
  }
});

//#endregion
