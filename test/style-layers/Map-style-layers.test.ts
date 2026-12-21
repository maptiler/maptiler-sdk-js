import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Map as MapMLGL } from "maplibre-gl";
import { Map } from "../../src/Map";
import { registerDataLayer } from "../../src/data-layers/registry";

type FakeLayer = {
  id: string;
  type: string;
  source?: string;
  sourceLayer?: string;
  minzoom?: number;
  layout: Record<string, unknown>;
  paint: Record<string, unknown>;
};

/** Layers of a MapTiler Planet v4 style, in drawing order. */
function createLayers(): FakeLayer[] {
  return [
    { id: "Background", type: "background", layout: {}, paint: { "background-color": "#f8f4f0" } },
    { id: "Wood", type: "fill", source: "maptiler_planet", sourceLayer: "wood", layout: {}, paint: { "fill-color": "#add19e" } },
    { id: "Water", type: "fill", source: "maptiler_planet", sourceLayer: "water", layout: {}, paint: { "fill-color": "hsl(205, 56%, 73%)" } },
    { id: "River", type: "line", source: "maptiler_planet", sourceLayer: "waterway", layout: { visibility: "none" }, paint: { "line-color": "#a0c8f0" } },
    { id: "Road", type: "line", source: "maptiler_planet", sourceLayer: "road", minzoom: 5, layout: {}, paint: { "line-color": "#fff" } },
    { id: "Road labels", type: "symbol", source: "maptiler_planet", sourceLayer: "road_label", layout: {}, paint: { "text-color": "#666" } },
    { id: "Points", type: "circle", source: "points", layout: {}, paint: {} },
    { id: "City labels", type: "symbol", source: "maptiler_planet", sourceLayer: "city_label", layout: {}, paint: { "text-color": "#333" } },
  ];
}

/** An SDK Map with no WebGL behind it, reading its layers from `layers`. */
function createMap(layers: FakeLayer[]) {
  const map = Object.create(Map.prototype) as Map;
  // class field initialisers and the style do not exist without the constructor
  Object.assign(map, { style: {} });

  const find = (id: string) => layers.find((layer) => layer.id === id);

  vi.spyOn(map, "getLayersOrder").mockImplementation(() => layers.map((layer) => layer.id));
  vi.spyOn(map, "getLayer").mockImplementation(((id: string) => {
    const layer = find(id);
    return layer && { ...layer, isHidden: () => layer.layout.visibility === "none" };
  }) as never);
  vi.spyOn(map, "getLayoutProperty").mockImplementation(((id: string, name: string) => find(id)?.layout[name]) as never);
  vi.spyOn(map, "getPaintProperty").mockImplementation(((id: string, name: string) => find(id)?.paint[name]) as never);

  // the MapLibre setters, which the SDK ones call
  const setPaint = vi.spyOn(MapMLGL.prototype, "setPaintProperty").mockImplementation(function (this: MapMLGL, id: string, name: string, value: unknown) {
    const layer = find(id);
    if (layer) layer.paint[name] = value;
    return this;
  } as never);
  const setLayout = vi.spyOn(MapMLGL.prototype, "setLayoutProperty").mockImplementation(function (this: MapMLGL, id: string, name: string, value: unknown) {
    const layer = find(id);
    if (layer) layer.layout[name] = value;
    return this;
  } as never);

  return { map, setPaint, setLayout };
}

describe("Map style layers", () => {
  let layers: FakeLayer[];
  let setup: ReturnType<typeof createMap>;

  beforeEach(() => {
    layers = createLayers();
    setup = createMap(layers);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const visibleIds = () =>
    setup.map
      .getStyleLayers()
      .filter((layer) => layer.visible)
      .map((layer) => layer.id);

  describe("getStyleLayers", () => {
    it("returns snapshots of all the layers, in drawing order", () => {
      const result = setup.map.getStyleLayers();

      expect(result.map((layer) => layer.id)).toEqual(layers.map((layer) => layer.id));
      expect(result[0]).toEqual({ id: "Background", type: "background", visible: true });
      expect(result[3]).toEqual({ id: "River", type: "line", source: "maptiler_planet", sourceLayer: "waterway", visible: false });
      expect(result[4]).toMatchObject({ id: "Road", minzoom: 5 });
    });

    it("returns the layers that match the query", () => {
      expect(setup.map.getStyleLayers({ categories: ["water"] }).map((layer) => layer.id)).toEqual(["Water", "River"]);
      expect(setup.map.getStyleLayers({ categories: ["roads"], types: ["symbol"] }).map((layer) => layer.id)).toEqual(["Road labels"]);
    });

    it("leaves out the sublayers of the data layers", () => {
      registerDataLayer(setup.map, "points", { getSublayerIds: () => ["Points"], onMove: () => undefined, rememberPosition: () => undefined, restoreBeneath: () => undefined });

      expect(setup.map.getStyleLayers().map((layer) => layer.id)).not.toContain("Points");
    });

    it("returns no layer when the map has no style yet", () => {
      Object.assign(setup.map, { style: undefined });
      expect(setup.map.getStyleLayers()).toEqual([]);
    });
  });

  describe("setPaintProperty", () => {
    it("still sets a property of one layer by id", () => {
      setup.map.setPaintProperty("Road", "line-color", "#f00");
      expect(setup.setPaint).toHaveBeenCalledExactlyOnceWith("Road", "line-color", "#f00", undefined);
    });

    it("sets a property of all the matching layers whose type has it", () => {
      const result = setup.map.setPaintProperty({ categories: ["water"] }, "fill-color", "#00f");

      expect(result).toBe(setup.map);
      // "River" is a line, so it has no fill color
      expect(setup.setPaint).toHaveBeenCalledExactlyOnceWith("Water", "fill-color", "#00f", undefined);
    });
  });

  describe("setLayoutProperty", () => {
    it("sets a property of all the matching layers whose type has it", () => {
      setup.map.setLayoutProperty({ sources: ["maptiler_planet"] }, "text-size", 16);

      expect(setup.setLayout.mock.calls.map(([id]) => id)).toEqual(["Road labels", "City labels"]);
    });
  });

  describe("setVisibility", () => {
    it("hides and shows the layers of a category", () => {
      setup.map.setVisibility(false, "water");
      expect(visibleIds()).not.toContain("Water");

      setup.map.setVisibility(true, "water");
      expect(visibleIds()).toEqual(expect.arrayContaining(["Water", "River"]));
    });

    it("hides the layers that match a query", () => {
      expect(setup.map.setVisibility(false, { types: ["symbol"] })).toBe(setup.map);
      expect(visibleIds()).toEqual(["Background", "Wood", "Water", "Road", "Points"]);
    });
  });

  describe("toggleVisibility", () => {
    it("hides all the layers when at least one is visible, else shows them all", () => {
      // "Water" is visible, "River" is not
      setup.map.toggleVisibility("water");
      expect(visibleIds()).not.toContain("Water");
      expect(visibleIds()).not.toContain("River");

      setup.map.toggleVisibility("water");
      expect(visibleIds()).toEqual(expect.arrayContaining(["Water", "River"]));
    });

    it("does nothing when no layer matches", () => {
      setup.map.toggleVisibility("buildings");
      expect(setup.setLayout).not.toHaveBeenCalled();
    });
  });

  describe("getLegend", () => {
    it("makes an entry for each category in the style", () => {
      const legend = setup.map.getLegend();

      expect(legend.map((entry) => entry.category)).toEqual(["water", "nature", "roads", "places"]);
      expect(legend[0]).toEqual({ category: "water", name: "Water", layerIds: ["Water", "River"], visible: true, color: "hsl(205, 56%, 73%)" });
      expect(legend[2]).toMatchObject({ category: "roads", color: "#fff" });
    });

    it("follows the visibility of the layers", () => {
      setup.map.setVisibility(false, "places");
      expect(setup.map.getLegend(["places"])).toEqual([expect.objectContaining({ category: "places", visible: false })]);
    });
  });
});
