import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Map as MapMLGL } from "maplibre-gl";
import { Map } from "../src/Map";
import { config } from "../src/config";
import { resetLogCounts } from "../src/utils/Logger";
import type { Worldview } from "../src/worldview";

type MapInternals = {
  applyWorldview: () => void;
  minimap?: { map: { setWorldview: (worldview: Worldview) => void } };
};

/** An SDK Map with no WebGL behind it, recording when the worldview would be applied to the style. */
function createMap() {
  const map = Object.create(Map.prototype) as Map;
  const minimapWorldviews: Worldview[] = [];
  // class field initialisers do not exist without the constructor
  Object.assign(map, {
    worldview: null,
    worldviewEnabled: false,
    minimap: { map: { setWorldview: (worldview: Worldview) => minimapWorldviews.push(worldview) } },
  });

  const applyWorldview = vi.spyOn(map as unknown as MapInternals, "applyWorldview").mockImplementation(() => undefined);

  return { map, applyWorldview, minimapWorldviews };
}

describe("Map.setWorldview", () => {
  let warn: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    resetLogCounts();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    config.logLevel = undefined;
  });

  it("is the default worldview until one is set", () => {
    const { map } = createMap();

    expect(map.getWorldview()).toBe("default");
  });

  it("sets the worldview, in any letter case, passes it on to the minimap and applies it", () => {
    const { map, applyWorldview, minimapWorldviews } = createMap();

    map.setWorldview("IN" as Worldview);

    expect(map.getWorldview()).toBe("in");
    expect(minimapWorldviews).toEqual(["in"]);
    expect(applyWorldview).toHaveBeenCalledTimes(1);

    map.setWorldview("default");

    expect(map.getWorldview()).toBe("default");
    expect(minimapWorldviews).toEqual(["in", "default"]);
  });

  it("sets a two-letter code that isn't a known worldview, as it may be one added to the tiles, with an info message once", () => {
    const { map, applyWorldview, minimapWorldviews } = createMap();
    config.logLevel = "info";
    const info = vi.spyOn(console, "info").mockImplementation(() => undefined);

    map.setWorldview("BR" as Worldview);
    map.setWorldview("br" as Worldview);

    expect(map.getWorldview()).toBe("br");
    expect(minimapWorldviews).toEqual(["br", "br"]);
    expect(applyWorldview).toHaveBeenCalledTimes(2);
    expect(info).toHaveBeenCalledTimes(1);
    expect(info).toHaveBeenCalledWith(expect.stringContaining('The worldview "br" is not one of the worldviews known to this version of the SDK'));
    expect(warn).not.toHaveBeenCalled();
  });

  it("ignores a value that isn't a two-letter code, with a warning", () => {
    const { map, applyWorldview, minimapWorldviews } = createMap();
    map.setWorldview("in");

    map.setWorldview("usa" as Worldview);

    expect(map.getWorldview()).toBe("in");
    expect(minimapWorldviews).toEqual(["in"]);
    expect(applyWorldview).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('The worldview "usa" is not valid'));
  });

  it("is what setting the worldview global state property does", () => {
    const { map } = createMap();
    const setGlobalStateProperty = vi.spyOn(MapMLGL.prototype, "setGlobalStateProperty").mockImplementation(function (this: MapMLGL) {
      return this;
    });

    map.setGlobalStateProperty("worldview", "us");
    expect(map.getWorldview()).toBe("us");

    map.setGlobalStateProperty("worldview", null);
    expect(map.getWorldview()).toBe("default");

    expect(setGlobalStateProperty).not.toHaveBeenCalled();

    // the other properties are MapLibre's
    map.setGlobalStateProperty("theme", "dark");
    expect(setGlobalStateProperty).toHaveBeenCalledWith("theme", "dark");
  });

  it("passes the worldview global state property as it is to a style that has a worldview global state of its own", () => {
    const { map, applyWorldview } = createMap();
    Object.assign(map, { style: { stylesheet: { state: { worldview: { default: "CH" } } } } });
    const setGlobalStateProperty = vi.spyOn(MapMLGL.prototype, "setGlobalStateProperty").mockImplementation(function (this: MapMLGL) {
      return this;
    });

    map.setGlobalStateProperty("worldview", "IN-alt");

    expect(setGlobalStateProperty).toHaveBeenCalledWith("worldview", "IN-alt");
    expect(map.getWorldview()).toBe("default");
    expect(applyWorldview).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });
});
