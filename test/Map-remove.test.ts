import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Map as MapLibreMap } from "maplibre-gl";
import { Map } from "../src/Map";
import { Telemetry } from "../src/Telemetry";
import { config } from "../src/config";

// MapLibre's `remove()` calls `this.setStyle(null)`, which lands in the SDK override.

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Map.setStyle(null)", () => {
  it("is passed on to MapLibre instead of falling back to the default style", () => {
    const superSetStyle = vi.spyOn(MapLibreMap.prototype, "setStyle").mockReturnThis();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    // an SDK Map with no WebGL behind it
    const map = Object.create(Map.prototype) as Map;

    expect(map.setStyle(null)).toBe(map);

    expect(superSetStyle).toHaveBeenCalledExactlyOnceWith(null, undefined);
    expect(warn).not.toHaveBeenCalled();
  });
});

describe("Telemetry", () => {
  const telemetry = config.telemetry;

  beforeEach(() => {
    vi.useFakeTimers();
    config.telemetry = true;
  });

  afterEach(() => {
    vi.useRealTimers();
    config.telemetry = telemetry;
  });

  function createMap(removed: boolean) {
    return {
      _removed: removed,
      isLanguageUpdated: () => false,
      getTerrain: () => null,
      isGlobeProjection: () => false,
    } as unknown as Map;
  }

  it.each([
    { removed: false, calls: 1 },
    { removed: true, calls: 0 },
  ])("sends $calls request(s) when removed is $removed", async ({ removed, calls }) => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response());

    new Telemetry(createMap(removed));
    await vi.runAllTimersAsync();

    expect(fetchSpy).toHaveBeenCalledTimes(calls);
  });
});
