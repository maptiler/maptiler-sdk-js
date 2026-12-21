import { expect, test, type Page } from "@playwright/test";
import loadFixtureAndGetMapHandle from "./helpers/loadFixtureAndGetMapHandle";
import type { Marker, Popup } from "../../src/index";

type FixtureWindow = { __markers: Record<string, Marker>; __events: string[]; __popup: Popup };

async function loadFixture(page: Page) {
  await loadFixtureAndGetMapHandle({ fixture: "markerVisibilityEffects", page, lazy: true });

  expect(await page.title()).toBe("MapTiler E2E Marker Visibility Effects");
  await page.waitForFunction(() => document.body.dataset.ready === "true");
}

async function setVisible(page: Page, id: string, visible: boolean) {
  await page.evaluate(
    ([id, visible]) => {
      (window as unknown as FixtureWindow).__markers[id].setVisible(visible);
    },
    [id, visible] as const,
  );
}

/** Waits until the map holds `count` ground lines. The line follows the altitude render loop, so a repaint is asked for. */
async function waitForGroundLines(page: Page, count: number) {
  await page.waitForFunction((count) => {
    window.__map.triggerRepaint();
    return document.querySelectorAll(".maptiler-marker-groundline").length === count;
  }, count);
}

async function readEvents(page: Page): Promise<string[]> {
  return page.evaluate(() => [...(window as unknown as FixtureWindow).__events]);
}

test("a hidden marker draws no ground line, and draws it again when shown", async ({ page }) => {
  await loadFixture(page);

  // only `lined`: `linedHidden` is created hidden
  await waitForGroundLines(page, 1);

  await setVisible(page, "lined", false);
  await waitForGroundLines(page, 0);

  await setVisible(page, "linedHidden", true);
  await waitForGroundLines(page, 1);

  await setVisible(page, "lined", true);
  await waitForGroundLines(page, 2);
});

test("a marker added hidden plays its enter animation when first shown, and stops its idle animation while hidden", async ({ page }) => {
  await loadFixture(page);

  expect(await readEvents(page)).toEqual([]);

  await setVisible(page, "animated", true);
  await page.waitForFunction(() => (window as unknown as FixtureWindow).__events.includes("idleanimationstart"));
  const shown = await readEvents(page);
  expect(shown.slice(0, 3)).toEqual(["enteranimationstart", "enteranimationend", "idleanimationstart"]);

  await setVisible(page, "animated", false);
  expect(await readEvents(page)).toContain("idleanimationend");

  // no idle loop runs while hidden
  const hidden = (await readEvents(page)).length;
  await page.waitForTimeout(500);
  expect((await readEvents(page)).length).toBe(hidden);
});

test("a hidden marker is removed at once, without its exit animation", async ({ page }) => {
  await loadFixture(page);

  const connected = await page.evaluate(() => {
    const marker = (window as unknown as FixtureWindow).__markers.animated;
    marker.remove();
    return marker.getElement().isConnected;
  });

  expect(connected).toBe(false);
  expect(await readEvents(page)).not.toContain("exitanimationstart");
});

test("hiding a marker closes its popup, and showing it does not reopen it", async ({ page }) => {
  await loadFixture(page);

  await page.evaluate(() => (window as unknown as FixtureWindow).__markers.withPopup.togglePopup());
  await expect(page.locator(".maplibregl-popup")).toHaveCount(1);

  await setVisible(page, "withPopup", false);
  await expect(page.locator(".maplibregl-popup")).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as FixtureWindow).__popup.isOpen())).toBe(false);

  await setVisible(page, "withPopup", true);
  await page.waitForTimeout(300);
  await expect(page.locator(".maplibregl-popup")).toHaveCount(0);
});
