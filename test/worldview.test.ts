/* eslint-disable @typescript-eslint/no-non-null-assertion */
import { describe, expect, it } from "vitest";
import { featureFilter } from "@maplibre/maplibre-gl-style-spec";
import type { FilterSpecification, LayerSpecification } from "maplibre-gl";
import {
  DISPUTED_BORDER_CONDITION,
  RECOGNIZED_BORDER_CONDITION,
  RECOGNIZED_BORDER_METADATA_KEY,
  WORLDVIEWS,
  prepareStyleForWorldviews,
  toWorldviewCode,
  toWorldviewStateFilter,
  withCondition,
  type WorldviewStyleLayer,
  type WorldviewStyleTarget,
} from "../src/worldview";

// The filter of the "Sea labels" layer of Streets v4, which reads the worldview of the style, Switzerland
const SEA_LABELS_FILTER: FilterSpecification = [
  "all",
  ["==", ["geometry-type"], "LineString"],
  ["match", ["get", "class"], ["bay", "lagoon", "sea", "strait"], true, false],
  ["match", ["get", "worldview:ch"], ["recognized"], true, ["!", ["has", "worldview:ch"]]],
];

const BORDER_FILTER: FilterSpecification = ["all", ["==", ["geometry-type"], "LineString"], ["==", ["get", "maritime"], false]];

/** Whether `filter` keeps a line feature with `properties`, with `worldview` in the global state (`undefined`: not set). */
function keeps(filter: FilterSpecification, properties: Record<string, unknown>, worldview?: string | null): boolean {
  const globalState = worldview === undefined ? {} : { worldview };
  const compiled = featureFilter(filter, "layers[0].filter", globalState);
  return compiled.filter({ zoom: 5, globalState }, { type: 2, properties, geometry: [] } as never);
}

describe("worldview codes", () => {
  it("are the worldviews of the MapTiler Planet v4 tiles", () => {
    expect(WORLDVIEWS).toEqual(["ae", "at", "be", "ca", "ch", "cz", "de", "es", "fi", "fr", "gb", "ie", "in", "it", "jp", "kr", "kw", "pl", "us"]);
  });

  it("toWorldviewCode accepts any two-letter code in any letter case, and gives null for the default worldview", () => {
    expect(toWorldviewCode("IN")).toBe("in");
    expect(toWorldviewCode("us")).toBe("us");
    // not in the tiles yet, or ever: drawn as the default worldview
    expect(toWorldviewCode("br")).toBe("br");
    expect(toWorldviewCode("Default")).toBeNull();
    expect(toWorldviewCode(null)).toBeNull();
    expect(toWorldviewCode(undefined)).toBeNull();
    expect(toWorldviewCode("auto")).toBeUndefined();
    expect(toWorldviewCode("usa")).toBeUndefined();
    expect(toWorldviewCode("")).toBeUndefined();
    expect(toWorldviewCode(42)).toBeUndefined();
  });
});

describe("toWorldviewStateFilter", () => {
  const setAttribute = ["concat", "worldview:", ["global-state", "worldview"]];
  const styleAttribute = ["concat", "worldview:", "ch"];
  const get = ["coalesce", ["get", setAttribute], ["get", styleAttribute]];
  const has = ["any", ["has", setAttribute], ["has", styleAttribute]];

  it("reads the worldview in the global state, falling back to the worldview of the style", () => {
    expect(toWorldviewStateFilter(SEA_LABELS_FILTER)).toEqual([
      "all",
      ["==", ["geometry-type"], "LineString"],
      ["match", ["get", "class"], ["bay", "lagoon", "sea", "strait"], true, false],
      ["match", get, ["recognized"], true, ["!", has]],
    ]);
  });

  it("converts a filter in the legacy syntax", () => {
    expect(toWorldviewStateFilter(["==", "worldview:ch", "recognized"])).toEqual(["==", get, "recognized"]);
  });

  it("leaves the filters that read no worldview attribute, and the literals", () => {
    expect(toWorldviewStateFilter(BORDER_FILTER)).toBeUndefined();
    expect(toWorldviewStateFilter(undefined)).toBeUndefined();
    expect(toWorldviewStateFilter(["in", ["get", "name"], ["literal", ["worldview:ch"]]])).toBeUndefined();
  });

  it("leaves a filter it has rewritten", () => {
    expect(toWorldviewStateFilter(toWorldviewStateFilter(SEA_LABELS_FILTER))).toBeUndefined();
  });

  it("keeps the features of the worldview set, and those of the style while none is", () => {
    const filter = toWorldviewStateFilter(SEA_LABELS_FILTER)!;
    const seaOfJapan = { class: "sea", "worldview:ch": "recognized", "worldview:kr": "unrecognized" };
    const eastSea = { class: "sea", "worldview:ch": "unrecognized", "worldview:kr": "recognized" };
    const undisputed = { class: "sea" };

    // the features of a worldview the tiles don't have are those of the style, as with the default worldview
    for (const worldview of [undefined, null, "ch", "br"]) {
      expect([keeps(filter, seaOfJapan, worldview), keeps(filter, eastSea, worldview), keeps(filter, undisputed, worldview)]).toEqual([true, false, true]);
    }
    expect([keeps(filter, seaOfJapan, "kr"), keeps(filter, eastSea, "kr"), keeps(filter, undisputed, "kr")]).toEqual([false, true, true]);
  });
});

describe("disputed border conditions", () => {
  const disputed = withCondition(BORDER_FILTER, DISPUTED_BORDER_CONDITION);
  const recognized = withCondition(BORDER_FILTER, RECOGNIZED_BORDER_CONDITION);
  const border = (inView: string) => ({ maritime: false, "worldview:in": inView, "worldview:us": "disputed" });

  it("draw every disputed border as disputed with the default worldview", () => {
    for (const worldview of [undefined, null]) {
      for (const inView of ["recognized", "unrecognized", "disputed"]) {
        expect(keeps(disputed, border(inView), worldview)).toBe(true);
        expect(keeps(recognized, border(inView), worldview)).toBe(false);
      }
    }
  });

  it("draw the borders the worldview recognizes as country borders, hide those it doesn't recognize", () => {
    expect([keeps(disputed, border("recognized"), "in"), keeps(recognized, border("recognized"), "in")]).toEqual([false, true]);
    expect([keeps(disputed, border("unrecognized"), "in"), keeps(recognized, border("unrecognized"), "in")]).toEqual([false, false]);
    expect([keeps(disputed, border("disputed"), "in"), keeps(recognized, border("disputed"), "in")]).toEqual([true, false]);
  });

  it("draw a border with no attribute for the worldview as disputed, e.g. of a worldview the tiles don't have", () => {
    expect([keeps(disputed, border("recognized"), "jp"), keeps(recognized, border("recognized"), "jp")]).toEqual([true, false]);
  });

  it("keep the conditions of the layer", () => {
    expect(keeps(disputed, { ...border("disputed"), maritime: true }, "in")).toBe(false);
    expect(keeps(recognized, { ...border("recognized"), maritime: true }, "in")).toBe(false);
  });
});

const STYLE_LAYERS: LayerSpecification[] = [
  { id: "Road", type: "line", source: "maptiler_planet", "source-layer": "road", paint: { "line-color": "#fff" } },
  { id: "Disputed border", type: "line", source: "maptiler_planet", "source-layer": "country_border_disputed", filter: BORDER_FILTER, paint: { "line-dasharray": [2, 2] } },
  {
    id: "Country border",
    type: "line",
    source: "maptiler_planet",
    "source-layer": "country_border",
    filter: BORDER_FILTER,
    layout: { "line-join": "round" },
    paint: { "line-color": "#999" },
  },
  { id: "Country border labels", type: "symbol", source: "maptiler_planet", "source-layer": "country_border", layout: { "text-field": ["get", "admin_l"] } },
  { id: "Sea labels", type: "symbol", source: "maptiler_planet", "source-layer": "water_label", filter: SEA_LABELS_FILTER, layout: { "text-field": ["get", "name"] } },
];

/** A style, changed only through the target, with its layers read back as MapLibre does. */
function createStyle(specs: LayerSpecification[] = STYLE_LAYERS) {
  const order = specs.map((spec) => spec.id);
  const layers = new Map(specs.map((spec) => [spec.id, structuredClone(spec)]));
  const calls: string[] = [];

  // like a MapLibre `StyleLayer`, a live view of the layer
  const view = (id: string): WorldviewStyleLayer => ({
    id,
    get type() {
      return layers.get(id)!.type;
    },
    get sourceLayer() {
      return (layers.get(id) as { "source-layer"?: string })["source-layer"];
    },
    get filter() {
      return (layers.get(id) as { filter?: FilterSpecification }).filter;
    },
    get metadata() {
      return layers.get(id)!.metadata;
    },
    serialize: () => structuredClone(layers.get(id)!),
  });

  const target: WorldviewStyleTarget = {
    getLayersOrder: () => [...order],
    getLayer: (id) => (layers.has(id) ? view(id) : undefined),
    setFilter: (id, filter) => {
      calls.push(`setFilter ${id}`);
      (layers.get(id) as { filter?: FilterSpecification }).filter = structuredClone(filter);
    },
    addLayer: (layer, beforeId) => {
      calls.push(`addLayer ${layer.id}`);
      layers.set(layer.id, structuredClone(layer));
      order.splice(beforeId === undefined ? order.length : order.indexOf(beforeId), 0, layer.id);
    },
    moveLayer: (id, beforeId) => {
      calls.push(`moveLayer ${id}`);
      order.splice(order.indexOf(id), 1);
      order.splice(beforeId === undefined ? order.length : order.indexOf(beforeId), 0, id);
    },
    removeLayer: (id) => {
      calls.push(`removeLayer ${id}`);
      layers.delete(id);
      order.splice(order.indexOf(id), 1);
    },
  };

  return { target, order, layers, calls };
}

describe("prepareStyleForWorldviews", () => {
  it("makes the filters read the global state, adds the disputed border condition and a layer for the recognized borders", () => {
    const { target, order, layers } = createStyle();

    prepareStyleForWorldviews(target);

    expect(layers.get("Sea labels")).toMatchObject({ filter: toWorldviewStateFilter(SEA_LABELS_FILTER) });
    expect(layers.get("Disputed border")).toMatchObject({ filter: ["all", BORDER_FILTER, DISPUTED_BORDER_CONDITION] });
    expect(layers.get("Country border (worldview)")).toEqual({
      id: "Country border (worldview)",
      type: "line",
      source: "maptiler_planet",
      "source-layer": "country_border_disputed",
      filter: ["all", BORDER_FILTER, RECOGNIZED_BORDER_CONDITION],
      layout: { "line-join": "round" },
      paint: { "line-color": "#999" },
      metadata: { [RECOGNIZED_BORDER_METADATA_KEY]: "Country border" },
    });
    // above the layer it copies, and only for the line layers
    expect(order).toEqual(["Road", "Disputed border", "Country border", "Country border (worldview)", "Country border labels", "Sea labels"]);
    expect(layers.get("Road")).toEqual(STYLE_LAYERS[0]);
  });

  it("changes nothing once done", () => {
    const { target, calls } = createStyle();
    prepareStyleForWorldviews(target);
    calls.length = 0;

    prepareStyleForWorldviews(target);

    expect(calls).toEqual([]);
  });

  it("changes nothing in a style that was prepared already, e.g. set from the style of a map", () => {
    const prepared = createStyle();
    prepareStyleForWorldviews(prepared.target);
    const { target, calls } = createStyle(prepared.order.map((id) => prepared.layers.get(id)!));

    prepareStyleForWorldviews(target);

    expect(calls).toEqual([]);
  });

  it("follows the changes of the country border layer", () => {
    const { target, layers, order } = createStyle();
    prepareStyleForWorldviews(target);

    (layers.get("Country border") as { paint: Record<string, unknown> }).paint = { "line-color": "#f00" };
    prepareStyleForWorldviews(target);
    expect(layers.get("Country border (worldview)")).toMatchObject({ paint: { "line-color": "#f00" } });
    expect(order.indexOf("Country border (worldview)")).toBe(order.indexOf("Country border") + 1);

    target.moveLayer("Country border", undefined);
    prepareStyleForWorldviews(target);
    expect(order.slice(-2)).toEqual(["Country border", "Country border (worldview)"]);

    target.removeLayer("Country border");
    prepareStyleForWorldviews(target);
    expect(layers.has("Country border (worldview)")).toBe(false);
  });

  it("leaves the borders of a style whose disputed borders already read a worldview", () => {
    const disputedForIndia: FilterSpecification = ["all", BORDER_FILTER, ["==", ["get", "worldview:in"], "disputed"]];
    const { target, layers, order } = createStyle(STYLE_LAYERS.map((layer) => (layer.id === "Disputed border" ? { ...layer, filter: disputedForIndia } : layer)));

    prepareStyleForWorldviews(target);

    expect(layers.get("Disputed border")).toMatchObject({ filter: toWorldviewStateFilter(disputedForIndia) });
    expect(order).not.toContain("Country border (worldview)");
  });

  it("leaves a disputed border layer added to the map that reads the worldview, the recognized borders stay drawn", () => {
    const { target, layers, order } = createStyle();
    prepareStyleForWorldviews(target);
    const highlight: LayerSpecification = {
      id: "Disputed border highlight",
      type: "line",
      source: "maptiler_planet",
      "source-layer": "country_border_disputed",
      filter: ["==", ["global-state", "worldview"], "in"],
    };

    target.addLayer(highlight);
    prepareStyleForWorldviews(target);

    expect(layers.get("Disputed border highlight")).toEqual(highlight);
    expect(layers.get("Disputed border")).toMatchObject({ filter: ["all", BORDER_FILTER, DISPUTED_BORDER_CONDITION] });
    expect(order).toContain("Country border (worldview)");
  });

  it("adds the disputed border condition to a disputed border layer added to the map that doesn't read the worldview", () => {
    const { target, layers } = createStyle();
    prepareStyleForWorldviews(target);

    target.addLayer({ id: "Disputed border highlight", type: "line", source: "maptiler_planet", "source-layer": "country_border_disputed", filter: BORDER_FILTER });
    prepareStyleForWorldviews(target);

    expect(layers.get("Disputed border highlight")).toMatchObject({ filter: ["all", BORDER_FILTER, DISPUTED_BORDER_CONDITION] });
  });

  it("adds no layer for the recognized borders to a style that draws no disputed borders", () => {
    const { target, order } = createStyle(STYLE_LAYERS.filter((layer) => layer.id !== "Disputed border"));

    prepareStyleForWorldviews(target);

    expect(order).not.toContain("Country border (worldview)");
  });

  it("leaves a layer of the style that has the id of an added layer", () => {
    const own: LayerSpecification = { id: "Country border (worldview)", type: "line", source: "maptiler_planet", "source-layer": "road" };
    const { target, layers, calls } = createStyle([...STYLE_LAYERS, own]);

    prepareStyleForWorldviews(target);

    expect(layers.get("Country border (worldview)")).toEqual(own);
    expect(calls).not.toContain("addLayer Country border (worldview)");
  });
});
