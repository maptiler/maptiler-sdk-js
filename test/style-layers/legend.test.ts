import { describe, it, expect } from "vitest";
import { buildLegend, findFirstColor } from "../../src/style-layers";
import type { StyleLayerInfo } from "../../src/style-layers";

describe("findFirstColor", () => {
  it.each([
    ["#aad3df", "#aad3df"],
    ["rgb(1, 2, 3)", "rgb(1, 2, 3)"],
    ["RGBA(1, 2, 3, 0.5)", "RGBA(1, 2, 3, 0.5)"],
    ["hsl(205, 56%, 73%)", "hsl(205, 56%, 73%)"],
    ["hsla(205, 56%, 73%, 0.5)", "hsla(205, 56%, 73%, 0.5)"],
  ])("reads the color %s", (value, expected) => {
    expect(findFirstColor(value)).toBe(expected);
  });

  it("reads the first color of an expression", () => {
    expect(findFirstColor(["interpolate", ["linear"], ["zoom"], 4, "hsl(0, 0%, 90%)", 12, "#fff"])).toBe("hsl(0, 0%, 90%)");
    expect(findFirstColor(["match", ["get", "class"], "river", "#00f", "#0ff"])).toBe("#00f");
  });

  it("reads the first color of legacy stops", () => {
    expect(
      findFirstColor({
        base: 1,
        stops: [
          [4, "#111"],
          [12, "#222"],
        ],
      }),
    ).toBe("#111");
  });

  it("returns null when there is no color", () => {
    expect(findFirstColor(undefined)).toBeNull();
    expect(findFirstColor("red")).toBeNull();
    expect(findFirstColor(["get", "color"])).toBeNull();
    expect(findFirstColor(3)).toBeNull();
  });
});

describe("buildLegend", () => {
  const layers: StyleLayerInfo[] = [
    { id: "Ice", type: "fill", sourceLayer: "ice", visible: true },
    { id: "Wood", type: "fill", sourceLayer: "wood", visible: false },
    { id: "Water line", type: "line", sourceLayer: "waterway", visible: false },
    { id: "Water pattern", type: "fill", sourceLayer: "water", visible: false },
    { id: "Water", type: "fill", sourceLayer: "water", visible: false },
    { id: "City", type: "symbol", sourceLayer: "city_label", visible: true },
  ];

  const paint: Record<string, Record<string, unknown>> = {
    Ice: { "fill-color": "#fff" },
    Wood: { "fill-color": ["interpolate", ["linear"], ["zoom"], 8, "#8c8", 14, "#6a6"] },
    "Water line": { "line-color": "#00f" },
    "Water pattern": { "fill-pattern": "waves" },
    Water: { "fill-color": "hsl(205, 56%, 73%)" },
    City: { "text-color": "#333" },
  };

  const getPaintProperty = (layerId: string, name: string) => paint[layerId]?.[name];

  it("makes an entry for each category in the style, in the order asked", () => {
    const legend = buildLegend(layers, ["places", "roads", "water", "nature"], getPaintProperty);

    expect(legend.map((entry) => entry.category)).toEqual(["places", "water", "nature"]);
    expect(legend[1]).toEqual({
      category: "water",
      name: "Water",
      layerIds: ["Water line", "Water pattern", "Water"],
      visible: false,
      // a fill before a line, and the next fill when the first has no color
      color: "hsl(205, 56%, 73%)",
    });
  });

  it("takes the swatch from the most representative source layer, and is visible when a layer is", () => {
    const [nature] = buildLegend(layers, ["nature"], getPaintProperty);

    expect(nature.color).toBe("#8c8");
    expect(nature.visible).toBe(true);
  });

  it("takes the text color of the labels when there is nothing else", () => {
    const [places] = buildLegend(layers, ["places"], getPaintProperty);
    expect(places.color).toBe("#333");
  });

  it("has a null color when no layer has one", () => {
    const [water] = buildLegend([{ id: "Water pattern", type: "fill", sourceLayer: "water", visible: true }], ["water"], getPaintProperty);
    expect(water.color).toBeNull();
  });
});
