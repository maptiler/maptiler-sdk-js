import { describe, it, expect } from "vitest";
import { LAYER_CATEGORIES, getLayerCategoryName, isLayerInCategory, type LayerCategory } from "../../src/style-layers";
import type { StyleLayerInfo } from "../../src/style-layers";

function layer(props: Partial<StyleLayerInfo>): StyleLayerInfo {
  return { id: "layer", type: "fill", visible: true, ...props };
}

function categoriesOf(props: Partial<StyleLayerInfo>): LayerCategory[] {
  return LAYER_CATEGORIES.filter((category) => isLayerInCategory(layer(props), category));
}

describe("layer categories", () => {
  it("has 11 categories, each with an English name", () => {
    expect(LAYER_CATEGORIES).toHaveLength(11);
    expect(getLayerCategoryName("landuse")).toBe("Land use");
    expect(getLayerCategoryName("poi")).toBe("Points of interest");
  });

  it.each([
    // MapTiler Planet v4
    ["water", "water"],
    ["forest", "nature"],
    ["residential", "landuse"],
    ["road", "roads"],
    ["railway", "transit"],
    ["building", "buildings"],
    ["aviation", "aeroways"],
    ["country_border", "boundaries"],
    ["city_label", "places"],
    ["poi_shop", "poi"],
    ["mountain_peak", "terrain"],
    // OpenMapTiles
    ["waterway", "water"],
    ["landcover", "nature"],
    ["landuse", "landuse"],
    ["transportation", "roads"],
    ["housenumber", "buildings"],
    ["aeroway", "aeroways"],
    ["boundary", "boundaries"],
    ["place", "places"],
    ["poi", "poi"],
    ["contour", "terrain"],
  ] as const)("puts the %s source layer in %s", (sourceLayer, category) => {
    expect(categoriesOf({ sourceLayer })).toEqual([category]);
  });

  it("puts the hillshade layers, and the layers of a hillshade source, in terrain", () => {
    expect(categoriesOf({ type: "hillshade", source: "dem" })).toEqual(["terrain"]);
    expect(categoriesOf({ type: "raster", source: "MapTiler-Hillshade" })).toEqual(["terrain"]);
  });

  it("puts the layers with no known source layer in no category", () => {
    expect(categoriesOf({ sourceLayer: "unknown" })).toEqual([]);
    expect(categoriesOf({ type: "background" })).toEqual([]);
    expect(categoriesOf({ type: "circle", source: "my-geojson" })).toEqual([]);
  });
});
