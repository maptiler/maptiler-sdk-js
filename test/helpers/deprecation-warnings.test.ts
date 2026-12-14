/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unsafe-return, @typescript-eslint/no-deprecated -- calls the deprecated helpers to check their warnings */
import { describe, it, expect, beforeEach, afterEach, vi, type MockInstance } from "vitest";
import type { FeatureCollection } from "geojson";
import type { Map as SDKMap } from "../../src/Map";

type Helpers = typeof import("../../src/helpers/vectorlayerhelpers");

const data: FeatureCollection = { type: "FeatureCollection", features: [] };

/** A map whose every method is a mock, as the helpers go on to add sources and layers after warning. */
function createMapMock(): SDKMap {
  const methods: Record<string | symbol, unknown> = {};
  return new Proxy(methods, { get: (target, key) => (target[key] ??= vi.fn()) }) as any;
}

/** The helpers module afresh, so no helper has warned yet. */
async function importHelpers(): Promise<Helpers> {
  vi.resetModules();
  return import("../../src/helpers/vectorlayerhelpers");
}

const CASES = [
  { helper: "addPolyline", replacement: "LineLayer", call: (h: Helpers, map: SDKMap) => h.addPolyline(map, { data }) },
  { helper: "addPolygon", replacement: "PolygonLayer", call: (h: Helpers, map: SDKMap) => h.addPolygon(map, { data, outlinePosition: "center" }) },
  { helper: "addPoint", replacement: "PointLayer", call: (h: Helpers, map: SDKMap) => h.addPoint(map, { data }) },
  { helper: "addHeatmap", replacement: "HeatmapLayer", call: (h: Helpers, map: SDKMap) => h.addHeatmap(map, { data }) },
] as const;

describe("vector layer helper deprecation warnings", () => {
  let warn: MockInstance<typeof console.warn>;

  beforeEach(() => {
    warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
  });

  afterEach(() => {
    warn.mockRestore();
  });

  it.each(CASES)("$helper warns that it's deprecated in favour of $replacement", async ({ helper, replacement, call }) => {
    const helpers = await importHelpers();

    await call(helpers, createMapMock());

    expect(warn).toHaveBeenCalledExactlyOnceWith(
      `[MapTiler][WARN][helpers]: \`helpers.${helper}\` is deprecated and will be removed in a future major version. Use \`${replacement}\` instead.`,
    );
  });

  it.each(CASES)("$helper warns only once per session", async ({ call }) => {
    const helpers = await importHelpers();

    await call(helpers, createMapMock());
    await call(helpers, createMapMock());

    expect(warn).toHaveBeenCalledOnce();
  });

  it("warns once for each helper used", async () => {
    const helpers = await importHelpers();

    for (const { call } of CASES) await call(helpers, createMapMock());

    expect(warn).toHaveBeenCalledTimes(CASES.length);
  });
});
