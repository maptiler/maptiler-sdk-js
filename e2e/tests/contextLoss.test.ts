import { expect, test, type Page } from "@playwright/test";
import loadFixtureAndGetMapHandle from "./helpers/loadFixtureAndGetMapHandle";

// Space and halo are custom WebGL layers. Added while the map's WebGL context is lost (as when a
// style loads at that moment), they threw "Cannot compile shader" (RD-2528). They must be added
// quietly, and be drawn again once the context is restored.

async function loadFixture(page: Page) {
  await loadFixtureAndGetMapHandle({ fixture: "contextLoss", page, lazy: true });

  expect(await page.title()).toBe("MapTiler E2E Context Loss");
  await page.waitForFunction(() => document.body.dataset.ready === "true");
}

/** Collects the shader errors the page logs or throws. */
function collectShaderErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" && /shader/i.test(message.text())) errors.push(message.text());
  });
  page.on("pageerror", (error) => {
    if (/shader/i.test(error.message)) errors.push(error.message);
  });
  return errors;
}

/**
 * Loses the map's WebGL context, and in the same task adds space and halo back, before the map
 * handles the loss: their setup runs on the lost context. Returns the error the adding threw, if any.
 */
async function addSpaceAndHaloOnLostContext(page: Page): Promise<string | null> {
  return page.evaluate(async () => {
    const map = window.__map;
    const space = map.getSpace();
    const halo = map.getHalo();
    if (!space || !halo) throw new Error("No space or halo on the map");

    const canvas = map.getCanvas();
    const gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
    const loseContext = gl?.getExtension("WEBGL_lose_context");
    if (!loseContext) throw new Error("WEBGL_lose_context is not available");
    (window as unknown as { __loseContext: WEBGL_lose_context }).__loseContext = loseContext;

    map.removeLayer(halo.id);
    map.removeLayer(space.id);

    const lost = new Promise<void>((resolve) => {
      map.once("webglcontextlost", () => {
        resolve();
      });
    });

    loseContext.loseContext();

    let error: string | null = null;
    try {
      map.addLayer(space);
      map.addLayer(halo);
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    }

    await lost;
    return error;
  });
}

/** Restores the lost context, and waits for space and halo to be back on the map and drawn. */
async function restoreContext(page: Page) {
  await page.evaluate(() => {
    (window as unknown as { __loseContext: WEBGL_lose_context }).__loseContext.restoreContext();
  });

  await page.waitForFunction(() => {
    const map = window.__map;
    const space = map.getSpace();
    const halo = map.getHalo();
    return Boolean(space && halo && map.getLayer(space.id) && map.getLayer(halo.id));
  });

  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const map = window.__map;
        map.once("idle", () => {
          requestAnimationFrame(() =>
            requestAnimationFrame(() => {
              resolve();
            }),
          );
        });
        map.triggerRepaint();
      }),
  );
}

test("adds space and halo on a lost WebGL context without shader errors", async ({ page }) => {
  const shaderErrors = collectShaderErrors(page);
  await loadFixture(page);

  const error = await addSpaceAndHaloOnLostContext(page);

  expect.soft(error, "error thrown by adding space and halo").toBeNull();
  expect.soft(shaderErrors, "shader errors logged").toEqual([]);
});

test("draws space and halo again once the WebGL context is restored", async ({ page }) => {
  const shaderErrors = collectShaderErrors(page);
  await loadFixture(page);

  await addSpaceAndHaloOnLostContext(page);
  await restoreContext(page);

  expect.soft(shaderErrors, "shader errors logged").toEqual([]);
  await expect(page).toHaveScreenshot("context-restored-space-halo.png", { animations: "disabled" });
});
