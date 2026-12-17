import { expect, test, type Page } from "@playwright/test";
import loadFixtureAndGetMapHandle from "./helpers/loadFixtureAndGetMapHandle";

type MarkerState = { isVisible: boolean; collisionState: string; display: string; opacity: string };

async function loadFixture(page: Page) {
  await loadFixtureAndGetMapHandle({ fixture: "markerVisibility", page, lazy: true });

  expect(await page.title()).toBe("MapTiler E2E Marker Visibility");
  await page.waitForFunction(() => document.body.dataset.ready === "true");
}

/** Reads a marker's visibility as the SDK reports it and as the browser renders it. */
async function readState(page: Page, id: string): Promise<MarkerState> {
  return page.evaluate((id) => {
    const marker = (window as unknown as { __markers: Record<string, import("../../src/index").Marker> }).__markers[id];
    if (!marker) throw new Error(`No marker "${id}"`);
    const style = getComputedStyle(marker.getElement());
    return { isVisible: marker.isVisible(), collisionState: marker.getCollisionDisplayState(), display: style.display, opacity: style.opacity };
  }, id);
}

async function setVisible(page: Page, id: string, visible: boolean) {
  await page.evaluate(
    ([id, visible]) => {
      (window as unknown as { __markers: Record<string, import("../../src/index").Marker> }).__markers[id].setVisible(visible);
    },
    [id, visible] as const,
  );
}

/** Waits until a marker is fully hidden (faded and culled) or fully shown (faded in). */
async function waitForRendered(page: Page, id: string, shown: boolean) {
  await page.waitForFunction(
    ([id, shown]) => {
      const marker = (window as unknown as { __markers: Record<string, import("../../src/index").Marker> }).__markers[id];
      const style = getComputedStyle(marker.getElement());
      return shown ? style.display !== "none" && style.opacity === "1" : style.display === "none";
    },
    [id, shown] as const,
  );
}

test("a marker created with visible: false is added to the map but not rendered", async ({ page }) => {
  await loadFixture(page);

  const state = await readState(page, "hidden");
  expect(state.isVisible).toBe(false);
  expect(state.collisionState).toBe("hidden");
  expect(state.display).toBe("none");
  expect(await page.evaluate(() => window.__map.getMarkers().length)).toBe(4);
});

test("an ordinary marker is visible by default", async ({ page }) => {
  await loadFixture(page);

  const state = await readState(page, "shown");
  expect(state.isVisible).toBe(true);
  expect(state.collisionState).toBe("visible");
  expect(state.display).not.toBe("none");
});

test("setVisible(false) fades a marker out and stops rendering it; setVisible(true) brings it back", async ({ page }) => {
  await loadFixture(page);

  await setVisible(page, "shown", false);
  await waitForRendered(page, "shown", false);
  expect(await readState(page, "shown")).toMatchObject({ isVisible: false, collisionState: "hidden", display: "none" });

  await setVisible(page, "shown", true);
  await waitForRendered(page, "shown", true);
  expect(await readState(page, "shown")).toMatchObject({ isVisible: true, collisionState: "visible", opacity: "1" });
});

test("setVisible(true) shows a marker created hidden", async ({ page }) => {
  await loadFixture(page);

  await setVisible(page, "hidden", true);
  await waitForRendered(page, "hidden", true);
  expect(await readState(page, "hidden")).toMatchObject({ isVisible: true, collisionState: "visible" });
});

test("a hidden marker takes no part in collisions", async ({ page }) => {
  await loadFixture(page);

  // the overlapping pair: the lower-priority marker loses
  expect((await readState(page, "winner")).collisionState).toBe("visible");
  expect((await readState(page, "loser")).collisionState).toBe("hidden");

  // hiding the winner frees the loser
  await setVisible(page, "winner", false);
  await waitForRendered(page, "loser", true);
  expect((await readState(page, "winner")).collisionState).toBe("hidden");
  expect((await readState(page, "loser")).collisionState).toBe("visible");

  // showing it again hides the loser again
  await setVisible(page, "winner", true);
  await waitForRendered(page, "loser", false);
  expect((await readState(page, "winner")).collisionState).toBe("visible");
  expect((await readState(page, "loser")).collisionState).toBe("hidden");
});
