import { describe, it, expect } from "vitest";
import { layerTypeHasProperty, matchesLayerQuery, toLayerQuery } from "../../src/style-layers";
import type { StyleLayerInfo } from "../../src/style-layers";

const waterFill: StyleLayerInfo = { id: "Water", type: "fill", source: "maptiler_planet", sourceLayer: "water", visible: true };
const riverLine: StyleLayerInfo = { id: "River", type: "line", source: "maptiler_planet", sourceLayer: "waterway", visible: true };
const roadLine: StyleLayerInfo = { id: "Road primary", type: "line", source: "maptiler_planet", sourceLayer: "road", visible: true };
const background: StyleLayerInfo = { id: "Background", type: "background", visible: true };

const layers = [waterFill, riverLine, roadLine, background];

function idsMatching(query: Parameters<typeof matchesLayerQuery>[1]): string[] {
  return layers.filter((layer) => matchesLayerQuery(layer, query)).map((layer) => layer.id);
}

describe("matchesLayerQuery", () => {
  it("matches all the layers with an empty query", () => {
    expect(idsMatching({})).toEqual(["Water", "River", "Road primary", "Background"]);
  });

  it("matches any of the values of a criterion", () => {
    expect(idsMatching({ ids: ["Water", "Background"] })).toEqual(["Water", "Background"]);
    expect(idsMatching({ types: ["fill", "background"] })).toEqual(["Water", "Background"]);
    expect(idsMatching({ sourceLayers: ["water", "road"] })).toEqual(["Water", "Road primary"]);
    expect(idsMatching({ categories: ["water", "roads"] })).toEqual(["Water", "River", "Road primary"]);
  });

  it("matches all the criteria that are set", () => {
    expect(idsMatching({ types: ["line"], categories: ["water"] })).toEqual(["River"]);
    expect(idsMatching({ sources: ["maptiler_planet"], types: ["fill"] })).toEqual(["Water"]);
  });

  it("matches a part of the id, whatever the case", () => {
    expect(idsMatching({ idContains: "ROAD" })).toEqual(["Road primary"]);
  });

  it("does not match a source or source layer criterion for the layers with no source", () => {
    expect(idsMatching({ sources: ["maptiler_planet"] })).not.toContain("Background");
    expect(idsMatching({ sourceLayers: ["water"] })).not.toContain("Background");
  });
});

describe("toLayerQuery", () => {
  it("turns a category into the query of its layers, and keeps a query", () => {
    expect(toLayerQuery("water")).toEqual({ categories: ["water"] });
    const query = { types: ["fill" as const] };
    expect(toLayerQuery(query)).toBe(query);
  });
});

describe("layerTypeHasProperty", () => {
  it("follows the style specification", () => {
    expect(layerTypeHasProperty("fill", "paint", "fill-color")).toBe(true);
    expect(layerTypeHasProperty("line", "paint", "fill-color")).toBe(false);
    expect(layerTypeHasProperty("fill-extrusion", "paint", "fill-extrusion-color")).toBe(true);
    expect(layerTypeHasProperty("line", "layout", "line-cap")).toBe(true);
    expect(layerTypeHasProperty("fill", "layout", "visibility")).toBe(true);
    expect(layerTypeHasProperty("custom", "paint", "fill-color")).toBe(false);
  });
});
