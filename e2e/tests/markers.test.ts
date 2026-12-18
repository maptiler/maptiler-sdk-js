import { expect, test, type Page } from "@playwright/test";
import loadFixtureAndGetMapHandle from "./helpers/loadFixtureAndGetMapHandle";

// Expected colours are spelled out rather than read from the SDK, so these tests check the SDK's output, not its own tables.
const STREETS = { accent: "#0060E5", surface: "#FFFFFF" };
const STREETS_DARK = { accent: "#4D97FF", surface: "#292929" };
const CUSTOM = { outer: "#ffd166", inner: "#ef476f", content: "#073b4c" };

type MarkerColors = {
  getters: { inner: string; outer: string; content: string };
  variables: { inner: string; outer: string; content: string };
  fills: { inner: string | null; outer: string | null };
};

async function loadFixture(page: Page, queryParams?: { style?: "streets"; view?: "icons" | "transforms" }) {
  await loadFixtureAndGetMapHandle({
    fixture: "markers",
    page,
    lazy: true,
    queryParams,
  });

  expect(await page.title()).toBe("MapTiler E2E Markers");
  await page.waitForFunction(() => document.body.dataset.ready === "true");
}

/** Reads a marker's colours three ways: its getters, the CSS variables it sets, and the computed fills of its SVG parts. */
async function readColors(page: Page, id: string): Promise<MarkerColors> {
  return page.evaluate((id) => {
    const marker = (window as unknown as { __markers: Record<string, import("../../src/index").Marker> }).__markers[id];
    if (!marker) throw new Error(`No marker "${id}"`);

    const element = marker.getElement();
    // the variables live on the inner transform wrapper for built-in shapes, and on the element itself for custom elements
    const holder = element.querySelector<HTMLElement>(".marker-transform-wrapper") ?? element;
    const variables = getComputedStyle(holder);
    const fill = (selector: string) => {
      const part = element.querySelector(selector);
      return part ? getComputedStyle(part).fill : null;
    };

    return {
      getters: { inner: marker.getInnerColor(), outer: marker.getOuterColor(), content: marker.getContentColor() },
      variables: {
        inner: variables.getPropertyValue("--marker-inner-color").trim(),
        outer: variables.getPropertyValue("--marker-outer-color").trim(),
        content: variables.getPropertyValue("--marker-content-color").trim(),
      },
      fills: { inner: fill(".marker-shape .marker-inner"), outer: fill(".marker-shape .marker-outer") },
    };
  }, id);
}

function rgb(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${String((n >> 16) & 255)}, ${String((n >> 8) & 255)}, ${String(n & 255)})`;
}

/** Asserts a built-in shape marker's colours agree across getters, CSS variables and rendered fills. */
async function expectShapeColors(page: Page, id: string, expected: { inner: string; outer: string; content: string }) {
  const colors = await readColors(page, id);
  expect.soft(colors.getters, `${id} getters`).toEqual(expected);
  expect.soft(colors.variables, `${id} CSS variables`).toEqual(expected);
  expect.soft(colors.fills, `${id} rendered fills`).toEqual({ inner: rgb(expected.inner), outer: rgb(expected.outer) });
}

/** Asserts a custom element marker's colours: getters and the CSS variables set on the element (no SVG parts to read). */
async function expectElementColors(page: Page, id: string, expected: { inner: string; outer: string; content: string }) {
  const colors = await readColors(page, id);
  expect.soft(colors.getters, `${id} getters`).toEqual(expected);
  expect.soft(colors.variables, `${id} CSS variables`).toEqual(expected);
}

async function setStyleAndSettle(page: Page, style: "streets" | "streets-dark") {
  await page.evaluate(async (style) => {
    const map = window.__map;
    const styles = (window as unknown as { __mapStyles: Record<string, Parameters<typeof map.setStyle>[0]> }).__mapStyles;
    await new Promise<void>((resolve) => {
      map.once("idle", () => {
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            resolve();
          }),
        );
      });
      map.setStyle(styles[style]);
    });
  }, style);
}

//#region Screenshots

test("renders every marker type", async ({ page }) => {
  await loadFixture(page);

  await expect(page).toHaveScreenshot("markers.png", { animations: "disabled" });
});

test("renders every marker type in the streets colours", async ({ page }) => {
  await loadFixture(page, { style: "streets" });

  await expect(page).toHaveScreenshot("markers-streets.png", { animations: "disabled" });
});

//#endregion

//#region Colours

test("ordinary shapes use the style's accent inside and its surface colour on the body", async ({ page }) => {
  await loadFixture(page, { style: "streets" });

  for (const shape of ["circle", "square", "bubble-circle", "bubble-square", "maptiler-full"]) {
    await expectShapeColors(page, `${shape}-m`, { inner: STREETS.accent, outer: STREETS.surface, content: STREETS.surface });
  }
});

test("the maptiler shape, and the default marker, swap them: the accent on the body and the mark", async ({ page }) => {
  await loadFixture(page, { style: "streets" });

  await expectShapeColors(page, "maptiler-m", { inner: STREETS.surface, outer: STREETS.accent, content: STREETS.accent });
  await expectShapeColors(page, "default", { inner: STREETS.surface, outer: STREETS.accent, content: STREETS.accent });
});

test("custom element markers get the ordinary (non-inverted) colours", async ({ page }) => {
  await loadFixture(page, { style: "streets" });

  await expectElementColors(page, "element-default", { inner: STREETS.accent, outer: STREETS.surface, content: STREETS.surface });
});

test("explicit colours are kept", async ({ page }) => {
  await loadFixture(page, { style: "streets" });

  await expectShapeColors(page, "circle-custom-colors", CUSTOM);
  await expectShapeColors(page, "maptiler-custom-colors", CUSTOM);
  await expectElementColors(page, "element-custom-colors", CUSTOM);
});

test("default colours follow a style change; explicit ones stay", async ({ page }) => {
  await loadFixture(page, { style: "streets" });
  await setStyleAndSettle(page, "streets-dark");

  await expectShapeColors(page, "circle-m", { inner: STREETS_DARK.accent, outer: STREETS_DARK.surface, content: STREETS_DARK.surface });
  await expectShapeColors(page, "maptiler-m", { inner: STREETS_DARK.surface, outer: STREETS_DARK.accent, content: STREETS_DARK.accent });
  await expectElementColors(page, "element-default", { inner: STREETS_DARK.accent, outer: STREETS_DARK.surface, content: STREETS_DARK.surface });
  await expectShapeColors(page, "circle-custom-colors", CUSTOM);
});

test("unsetting an explicit colour returns it to the style's", async ({ page }) => {
  await loadFixture(page, { style: "streets" });

  await page.evaluate(() => {
    const markers = (window as unknown as { __markers: Record<string, import("../../src/index").Marker> }).__markers;
    markers["circle-custom-colors"].setInnerColor(undefined);
    markers["maptiler-custom-colors"].setInnerColor(undefined);
  });
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));

  await expectShapeColors(page, "circle-custom-colors", { ...CUSTOM, inner: STREETS.accent });
  await expectShapeColors(page, "maptiler-custom-colors", { ...CUSTOM, inner: STREETS.surface });
});

//#endregion

//#region Icons

const ICONS = [
  "attraction",
  "bar",
  "cafe",
  "car",
  "circle",
  "clothes",
  "diamond",
  "flag",
  "heart",
  "hospital",
  "lodging",
  "mall",
  "maptiler",
  "park",
  "restaurant",
  "shop",
  "square",
  "star",
  "triangle",
  "water",
];

type IconInfo = { present: boolean; pathLength: number; fill: string | null; width: number; height: number };

/** Reads the icon content of a marker: whether it's drawn, its path, its rendered fill and its on-screen size. */
async function readIcon(page: Page, id: string): Promise<IconInfo> {
  return page.evaluate((id) => {
    const marker = (window as unknown as { __markers: Record<string, import("../../src/index").Marker> }).__markers[id];
    if (!marker) throw new Error(`No marker "${id}"`);
    const path = marker.getElement().querySelector(".marker-shape [data-icon] path");
    if (!path) return { present: false, pathLength: 0, fill: null, width: 0, height: 0 };
    const box = path.getBoundingClientRect();
    return { present: true, pathLength: (path.getAttribute("d") ?? "").length, fill: getComputedStyle(path).fill, width: box.width, height: box.height };
  }, id);
}

test("renders every built-in icon", async ({ page }) => {
  await loadFixture(page, { view: "icons" });

  await expect(page).toHaveScreenshot("markers-icons.png", { animations: "disabled" });
});

test("draws every built-in icon at l, m and s sizes, and none at xs", async ({ page }) => {
  await loadFixture(page, { view: "icons" });

  for (const icon of ICONS) {
    for (const size of ["l", "m", "s"]) {
      const info = await readIcon(page, `icon-${icon}-${size}`);
      expect.soft(info.present, `${icon} at ${size} is drawn`).toBe(true);
      expect.soft(info.pathLength, `${icon} at ${size} has a path`).toBeGreaterThan(0);
    }
    expect.soft((await readIcon(page, `icon-${icon}-xs`)).present, `${icon} at xs is not drawn`).toBe(false);
  }
});

test("scales icons to the marker size: 16, 12 and 8 px boxes for l, m and s", async ({ page }) => {
  await loadFixture(page, { view: "icons" });

  // the square icon's path spans 14 of its 16 units, so it measures 14/16 of the icon box
  for (const [size, box] of [
    ["l", 16],
    ["m", 12],
    ["s", 8],
  ] as const) {
    const info = await readIcon(page, `icon-square-${size}`);
    expect.soft(info.width, `square icon width at ${size}`).toBeCloseTo((box * 14) / 16, 0);
    expect.soft(info.height, `square icon height at ${size}`).toBeCloseTo((box * 14) / 16, 0);
  }
});

test("draws icons in the content colour", async ({ page }) => {
  await loadFixture(page, { view: "icons", style: "streets" });

  for (const icon of ICONS) {
    // ordinary shape: content in the surface colour, on the accent fill
    expect.soft((await readIcon(page, `icon-${icon}-l`)).fill, `${icon} on a circle`).toBe(rgb(STREETS.surface));
    // maptiler shape: content in the accent colour, on the surface fill
    expect.soft((await readIcon(page, `icon-${icon}-maptiler`)).fill, `${icon} on the maptiler shape`).toBe(rgb(STREETS.accent));
    // explicit content colour
    expect.soft((await readIcon(page, `icon-${icon}-custom`)).fill, `${icon} with a custom content colour`).toBe(rgb("#ef476f"));
  }
});

//#endregion

//#region Custom element transforms

// the fixture's custom element is a 32px box
const ELEMENT_SIZE = 32;

type ElementTransform = {
  dataset: { scaleX?: string; scaleY?: string; rotation?: string };
  variables: { scaleX: string; scaleY: string; rotation: string; lift: string };
};

/** Reads the transform data attributes and CSS custom properties the SDK sets on a custom element marker. */
async function readElementTransform(page: Page, id: string): Promise<ElementTransform> {
  return page.evaluate((id) => {
    const marker = (window as unknown as { __markers: Record<string, import("../../src/index").Marker> }).__markers[id];
    if (!marker) throw new Error(`No marker "${id}"`);
    const element = marker.getElement();
    const { scaleX, scaleY, rotation } = element.dataset;
    const read = (name: string) => element.style.getPropertyValue(name);
    return {
      dataset: { scaleX, scaleY, rotation },
      variables: { scaleX: read("--marker-scale-x"), scaleY: read("--marker-scale-y"), rotation: read("--marker-rotation"), lift: read("--marker-lift") },
    };
  }, id);
}

/** Reads the on-screen size of a custom element marker: the element itself, the marker's root. */
async function readRenderedSize(page: Page, id: string): Promise<{ width: number; height: number }> {
  return page.evaluate((id) => {
    const marker = (window as unknown as { __markers: Record<string, import("../../src/index").Marker> }).__markers[id];
    if (!marker) throw new Error(`No marker "${id}"`);
    const box = marker.getElement().getBoundingClientRect();
    return { width: box.width, height: box.height };
  }, id);
}

test("keeps the custom element as the marker's root, without an SDK wrapper, and appends rotation and scale to MapLibre's transform", async ({ page }) => {
  await loadFixture(page, { view: "transforms" });

  const result = await page.evaluate(() => {
    const markers = (window as unknown as { __markers: Record<string, import("../../src/index").Marker> }).__markers;
    const marker = markers["element-rotation-and-scale-option"];
    const element = marker.getElement();
    return {
      isCustomElement: element.classList.contains("element-marker"),
      hasWrapper: element.classList.contains("marker-transform-wrapper") || element.querySelector(".marker-transform-wrapper") !== null,
      transform: element.style.transform,
    };
  });

  expect(result.isCustomElement, "getElement() returns the custom element").toBe(true);
  expect(result.hasWrapper, "no SDK transform wrapper").toBe(false);
  // MapLibre's positioning transform comes first, the SDK's lift, scale and rotation follow it
  expect(result.transform).toMatch(/^translate\(/);
  expect(result.transform).toMatch(/ translateY\(0px\) scale\(1\.5, 1\.5\) rotate\(45deg\)$/);
});

test("renders custom element markers rotated and scaled, from options and from setters", async ({ page }) => {
  await loadFixture(page, { view: "transforms" });

  const rotated = ELEMENT_SIZE * Math.SQRT2;
  const scaled = ELEMENT_SIZE * 1.5;
  const expected: Record<string, number> = {
    "element-plain": ELEMENT_SIZE,
    "element-rotation-option": rotated,
    "element-scale-option": scaled,
    "element-rotation-and-scale-option": rotated * 1.5,
    "element-set-rotation": rotated,
    "element-set-scale": scaled,
    "element-set-rotation-and-scale": rotated * 1.5,
  };

  for (const [id, size] of Object.entries(expected)) {
    const box = await readRenderedSize(page, id);
    expect.soft(box.width, `${id} width`).toBeCloseTo(size, 0);
    expect.soft(box.height, `${id} height`).toBeCloseTo(size, 0);
  }
});

test("sets rotation and scale on custom element markers as data attributes and CSS custom properties, from options and from setters", async ({ page }) => {
  await loadFixture(page, { view: "transforms" });

  const expected: Record<string, { rotation: string; scale: string }> = {
    "element-plain": { rotation: "0", scale: "1" },
    "element-rotation-option": { rotation: "45", scale: "1" },
    "element-scale-option": { rotation: "0", scale: "1.5" },
    "element-rotation-and-scale-option": { rotation: "45", scale: "1.5" },
    "element-set-rotation": { rotation: "45", scale: "1" },
    "element-set-scale": { rotation: "0", scale: "1.5" },
    "element-set-rotation-and-scale": { rotation: "45", scale: "1.5" },
  };

  for (const [id, { rotation, scale }] of Object.entries(expected)) {
    const { dataset, variables } = await readElementTransform(page, id);
    expect.soft(dataset, `${id} data attributes`).toEqual({ scaleX: scale, scaleY: scale, rotation });
    expect.soft(variables, `${id} CSS custom properties`).toEqual({ scaleX: scale, scaleY: scale, rotation: `${rotation}deg`, lift: "0px" });
  }
});

//#endregion
