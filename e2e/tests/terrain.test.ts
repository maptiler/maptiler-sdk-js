import { expect, test, type Page } from "@playwright/test";
import path from "path";
import loadFixtureAndGetMapHandle from "./helpers/loadFixtureAndGetMapHandle";

// The mocked DEM is flat, at this height. The fixture enables terrain with an exaggeration of 2.
const DEM_HEIGHT = 1000;
const EXAGGERATION = 2;
const CENTER: [number, number] = [0, 0];

/** Serves the terrain source's TileJSON and every DEM tile from the flat mock. */
async function mockTerrain(page: Page) {
  await page.route("https://api.maptiler.com/tiles/terrain-rgb-v2/tiles.json*", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        tilejson: "2.2.0",
        tiles: ["https://api.maptiler.com/tiles/terrain-rgb-v2/{z}/{x}/{y}.png"],
        minzoom: 0,
        maxzoom: 12,
        tileSize: 512,
        encoding: "mapbox",
      }),
    }),
  );

  await page.route("https://api.maptiler.com/tiles/terrain-rgb-v2/*/*/*.png*", (route) =>
    route.fulfill({
      status: 200,
      contentType: "image/png",
      path: path.resolve(import.meta.dirname, "./mocks/terrain-dem-1000m.png"),
    }),
  );
}

async function loadFixture(page: Page) {
  await mockTerrain(page);
  await loadFixtureAndGetMapHandle({ fixture: "terrain", page, lazy: true });

  expect(await page.title()).toBe("MapTiler E2E Terrain");
  await page.waitForFunction(() => document.body.dataset.ready === "true");
}

/** Reads the elevation lookups at the center and whether the terrain covers the marker. */
async function readTerrainState(page: Page) {
  return page.evaluate((center) => {
    const map = window.__map;
    const marker = (window as unknown as { __marker: import("../../src/index").Marker }).__marker;
    return {
      elevation: map.queryTerrainElevation(center),
      exaggeration: map.getTerrain()?.exaggeration,
      covered: marker.getElement().classList.contains("maplibregl-marker-covered"),
    };
  }, CENTER);
}

test("draws a marker on the terrain enabled through the SDK", async ({ page }) => {
  await loadFixture(page);

  await expect(page).toHaveScreenshot("terrain-marker.png", { animations: "disabled" });
});

test("elevation lookups and markers use the SDK terrain exaggeration", async ({ page }) => {
  await loadFixture(page);

  const state = await readTerrainState(page);
  expect.soft(state.elevation, "queryTerrainElevation() at the center").toBeCloseTo(DEM_HEIGHT * EXAGGERATION, 0);
  expect.soft(state.exaggeration, "getTerrain() exaggeration").toBe(EXAGGERATION);
  expect.soft(state.covered, "marker covered by the terrain").toBe(false);
});

test("setTerrainExaggeration without animation updates the elevation lookups", async ({ page }) => {
  await loadFixture(page);

  await page.evaluate(async () => {
    const map = window.__map;
    await new Promise<void>((resolve) => {
      map.once("idle", () => {
        resolve();
      });
      map.setTerrainExaggeration(3, false);
    });
  });

  const state = await readTerrainState(page);
  expect.soft(state.elevation, "queryTerrainElevation() at the center").toBeCloseTo(DEM_HEIGHT * 3, 0);
  expect.soft(state.exaggeration, "getTerrain() exaggeration").toBe(3);
  expect.soft(state.covered, "marker covered by the terrain").toBe(false);
});
