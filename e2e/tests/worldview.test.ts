import { expect, test, type Page } from "@playwright/test";
import path from "path";
import loadFixtureAndGetMapHandle from "./helpers/loadFixtureAndGetMapHandle";
import worldviewStyle from "./mocks/maptiler-style-worldview.json" assert { type: "json" };
import { DISPUTED_BORDER_CONDITION, RECOGNIZED_BORDER_CONDITION, toWorldviewStateFilter } from "../../src/worldview";
import type { FilterSpecification, StyleSpecification } from "../../src";

const STYLE_URL = "https://api.maptiler.com/maps/worldview/style.json";

// The filters as they are in mocks/maptiler-style-worldview.json
const ORIGINAL_FILTERS = Object.fromEntries(worldviewStyle.layers.map((layer) => [layer.id, ((layer as { filter?: unknown }).filter ?? null) as FilterSpecification | null]));
const ORIGINAL_ORDER = worldviewStyle.layers.map((layer) => layer.id);

// The filters once the style follows the worldview in the global state
const PREPARED_FILTERS = {
  ...ORIGINAL_FILTERS,
  "Other border": toWorldviewStateFilter(ORIGINAL_FILTERS["Other border"]),
  "Sea labels": toWorldviewStateFilter(ORIGINAL_FILTERS["Sea labels"]),
  "Disputed border": ["all", ORIGINAL_FILTERS["Disputed border"], DISPUTED_BORDER_CONDITION],
  // the disputed borders the worldview recognizes, drawn like the country borders
  "Country border (worldview)": ["all", ORIGINAL_FILTERS["Country border"], RECOGNIZED_BORDER_CONDITION],
};
const PREPARED_ORDER = ["background", "Other border", "Disputed border", "Country border", "Country border (worldview)", "Sea labels"];

async function loadFixture(page: Page, queryParams?: Record<string, string>) {
  // The vector source of the style, without any feature: the style is checked, not its rendering
  await page.route("https://api.maptiler.com/tiles/v3/*/*/*.pbf*", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/x-protobuf",
      body: Buffer.alloc(0),
    }),
  );

  await page.route("https://api.maptiler.com/tiles/v3/tiles.json*", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      path: path.resolve(import.meta.dirname, "mocks/maptiler-tilejson-vector.json"),
    }),
  );

  const { mapHandle } = await loadFixtureAndGetMapHandle({
    fixture: "worldview",
    page,
    mockStyle: "maptiler-style-worldview.json",
    mockTiles: false,
    queryParams,
  });

  expect(mapHandle).not.toBeNull();
  expect(await page.title()).toBe("MapTiler E2E Worldview");
}

/** The worldview of the map and its style, once the map is idle again. */
async function getWorldviewState(page: Page) {
  return page.evaluate(async () => {
    const map = window.__map;

    // a change of the style is rendered before the map is idle again
    if (!map.loaded()) await new Promise((resolve) => map.once("idle", resolve));

    // the style must then stay as it is, not be changed again on each "styledata"
    let styledataEvents = 0;
    const countStyledata = () => styledataEvents++;
    map.on("styledata", countStyledata);
    await new Promise((resolve) => setTimeout(resolve, 500));
    map.off("styledata", countStyledata);

    return {
      worldview: map.getWorldview(),
      globalState: (map.getGlobalState().worldview as string | null | undefined) ?? null,
      order: map.getLayersOrder(),
      // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
      filters: Object.fromEntries(map.getLayersOrder().map((id) => [id, map.getFilter(id) ?? null])),
      styledataEvents,
      errors: [...(window.__pageObjects.errors as string[])],
    };
  });
}

test.describe("worldview", () => {
  test("the style isn't modified while no worldview is set", async ({ page }) => {
    await loadFixture(page);

    const state = await getWorldviewState(page);

    expect(state).toMatchObject({ worldview: "default", globalState: null, order: ORIGINAL_ORDER, filters: ORIGINAL_FILTERS, errors: [] });
  });

  test("setting a worldview makes the style follow it", async ({ page }) => {
    await loadFixture(page);

    await page.evaluate(() => window.__map.setWorldview("in"));
    const state = await getWorldviewState(page);

    expect(state).toEqual({ worldview: "in", globalState: "in", order: PREPARED_ORDER, filters: PREPARED_FILTERS, styledataEvents: 0, errors: [] });
  });

  test("the default worldview resets the global state, the style stays ready for another worldview", async ({ page }) => {
    await loadFixture(page);
    await page.evaluate(() => window.__map.setWorldview("in"));
    await getWorldviewState(page);

    await page.evaluate(() => window.__map.setWorldview("default"));
    const state = await getWorldviewState(page);

    expect(state).toEqual({ worldview: "default", globalState: null, order: PREPARED_ORDER, filters: PREPARED_FILTERS, styledataEvents: 0, errors: [] });
  });

  test("a two-letter code that isn't a known worldview is set, as it may be one added to the tiles", async ({ page }) => {
    await loadFixture(page);

    await page.evaluate(() => window.__map.setWorldview("br" as "default"));
    const state = await getWorldviewState(page);

    expect(state).toEqual({ worldview: "br", globalState: "br", order: PREPARED_ORDER, filters: PREPARED_FILTERS, styledataEvents: 0, errors: [] });
  });

  test("the worldview global state property sets the worldview", async ({ page }) => {
    await loadFixture(page);

    await page.evaluate(() => window.__map.setGlobalStateProperty("worldview", "US"));
    const state = await getWorldviewState(page);

    expect(state).toMatchObject({ worldview: "us", globalState: "us", order: PREPARED_ORDER, filters: PREPARED_FILTERS, errors: [] });
  });

  test("the worldview option sets the worldview when the map is created", async ({ page }) => {
    await loadFixture(page, { worldview: "in" });

    const state = await getWorldviewState(page);

    expect(state).toEqual({ worldview: "in", globalState: "in", order: PREPARED_ORDER, filters: PREPARED_FILTERS, styledataEvents: 0, errors: [] });
  });

  test("the worldview is kept when the style changes", async ({ page }) => {
    await loadFixture(page);
    await page.evaluate(() => window.__map.setWorldview("in"));
    await getWorldviewState(page);

    // a style URL is loaded anew, not diffed: the layers and the global state are those of the new style
    await page.evaluate(
      (url) =>
        new Promise<void>((resolve) => {
          window.__map.once("style.load", () => {
            resolve();
          });
          window.__map.setStyle(url);
        }),
      STYLE_URL,
    );
    const state = await getWorldviewState(page);

    expect(state).toEqual({ worldview: "in", globalState: "in", order: PREPARED_ORDER, filters: PREPARED_FILTERS, styledataEvents: 0, errors: [] });
  });

  test("a style with a worldview global state of its own is left as it is, and gets the global state property as it is", async ({ page }) => {
    await loadFixture(page);
    await page.evaluate(() => window.__map.setWorldview("in"));
    await getWorldviewState(page);

    // e.g. a style that reads uppercase codes
    const styleWithState: unknown = { ...worldviewStyle, state: { worldview: { default: "CH" } } };
    await page.evaluate(
      (style) =>
        new Promise<void>((resolve) => {
          window.__map.once("style.load", () => {
            resolve();
          });
          window.__map.setStyle(style as StyleSpecification, { diff: false });
        }),
      styleWithState,
    );

    // the worldview set is set on the new style
    expect(await getWorldviewState(page)).toEqual({ worldview: "in", globalState: "in", order: ORIGINAL_ORDER, filters: ORIGINAL_FILTERS, styledataEvents: 0, errors: [] });

    await page.evaluate(() => {
      window.__map.setGlobalStateProperty("worldview", "US");
      // a change of the style doesn't set the worldview back
      window.__map.setPaintProperty("background", "background-color", "#fff");
    });
    const state = await getWorldviewState(page);

    expect(state).toEqual({ worldview: "in", globalState: "US", order: ORIGINAL_ORDER, filters: ORIGINAL_FILTERS, styledataEvents: 0, errors: [] });
  });
});
