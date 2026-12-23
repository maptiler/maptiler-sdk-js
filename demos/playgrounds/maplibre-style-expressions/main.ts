// Sets the MapLibre worker URL, as Vite users of the SDK do
import "@maptiler/sdk/vite-worker";
import { Map, MapStyle, config, type ExpressionSpecification, type FilterSpecification, type MapStyleVariant } from "@maptiler/sdk";
import type { Feature, FeatureCollection, Polygon } from "geojson";
import { addCaption, addPerformanceStats, setupMapTilerApiKey } from "../../shared/demo-utils";
import { createGui } from "../../shared/gui";

// The camera filters of symbol layers, set on the labels of the style, and the color interpolations, on rows of
// squares that go from one color to the other, a row per color space.

// Values likely to change. Same names in every demo, so they can be updated with grep or a script.
const MAP_STYLES: Record<string, MapStyleVariant> = {
  Streets: MapStyle.STREETS.DEFAULT,
  "Dataviz light": MapStyle.DATAVIZ.LIGHT,
  OpenStreetMap: MapStyle.OPENSTREETMAP.DEFAULT,
};
const MAP_STYLE = MAP_STYLES.Streets;
const CENTER: [number, number] = [8.54, 47.37];
const SQUARES_LAYER_ID = "interpolation-squares";

/** The interpolation expressions to compare, a row of squares each. */
const INTERPOLATIONS = ["interpolate", "interpolate-lab", "interpolate-hcl", "interpolate-oklab", "interpolate-oklch"] as const;
type Interpolation = (typeof INTERPOLATIONS)[number];

addPerformanceStats();
setupMapTilerApiKey({ config });

const params = {
  style: MAP_STYLE,
  // distance-from-camera: 1 at the map center, 2 twice as far
  distanceFilter: true,
  minDistance: 0,
  maxDistance: 2,
  // pitch, on the labels of the points of interest
  pitchFilter: false,
  maxPitch: 45,
  // bearing, on the road labels
  bearingFilter: false,
  maxBearing: 45,
  // readouts
  pitch: 0,
  bearing: 0,
  // interpolation
  showSquares: true,
  startColor: "#ff0000",
  endColor: "#0000ff",
};

/** The filters of the symbol layers as the style has them, by layer id, to add the camera filters to. */
let styleFilters: Record<string, FilterSpecification | undefined> = {};

function readStyleFilters(map: Map) {
  styleFilters = Object.fromEntries(map.getStyleLayers({ types: ["symbol"] }).map(({ id }) => [id, map.getFilter(id) as FilterSpecification | undefined]));
}

function applyFilters(map: Map) {
  const poiLayerIds = new Set(map.getStyleLayers({ types: ["symbol"], categories: ["poi"] }).map(({ id }) => id));
  const roadLayerIds = new Set(map.getStyleLayers({ types: ["symbol"], categories: ["roads"] }).map(({ id }) => id));

  for (const [id, styleFilter] of Object.entries(styleFilters)) {
    const conditions: FilterSpecification[] = [];
    if (params.distanceFilter) {
      conditions.push([">=", ["distance-from-camera"], params.minDistance], ["<=", ["distance-from-camera"], params.maxDistance]);
    }
    if (params.pitchFilter && poiLayerIds.has(id)) conditions.push(["<", ["pitch"], params.maxPitch]);
    if (params.bearingFilter && roadLayerIds.has(id)) conditions.push(["<", ["abs", ["bearing"]], params.maxBearing]);

    // this assumes the filters of the style are expressions: a legacy filter can't be combined with them
    const filters = styleFilter ? [styleFilter, ...conditions] : conditions;
    map.setFilter(id, filters.length === 0 ? null : filters.length === 1 ? filters[0] : (["all", ...filters] as FilterSpecification));
  }
}

/** The squares of a row, from `value` 0 to 1, a row per interpolation. */
function createSquares(): FeatureCollection<Polygon, { value: number; interpolation: Interpolation }> {
  const size = 0.003;
  const count = 12;
  const features: Feature<Polygon, { value: number; interpolation: Interpolation }>[] = [];
  INTERPOLATIONS.forEach((interpolation, row) => {
    for (let index = 0; index < count; index++) {
      const west = CENTER[0] + (index - count / 2) * size;
      const south = CENTER[1] + (INTERPOLATIONS.length / 2 - row - 1) * size * 1.5;
      features.push({
        type: "Feature",
        properties: { value: index / (count - 1), interpolation },
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [west, south],
              [west + size, south],
              [west + size, south + size],
              [west, south + size],
              [west, south],
            ],
          ],
        },
      });
    }
  });
  return { type: "FeatureCollection", features };
}

/** Picks the interpolation of each square's row. */
function squaresColor(): ExpressionSpecification {
  const byRow = INTERPOLATIONS.flatMap((interpolation) => [
    ["==", ["get", "interpolation"], interpolation],
    [interpolation, ["linear"], ["get", "value"], 0, params.startColor, 1, params.endColor],
  ]);
  return ["case", ...byRow, "#000000"] as ExpressionSpecification;
}

function applySquares(map: Map) {
  if (!params.showSquares) {
    if (map.getLayer(SQUARES_LAYER_ID)) map.removeLayer(SQUARES_LAYER_ID);
    if (map.getSource(SQUARES_LAYER_ID)) map.removeSource(SQUARES_LAYER_ID);
    return;
  }
  if (!map.getSource(SQUARES_LAYER_ID)) map.addSource(SQUARES_LAYER_ID, { type: "geojson", data: createSquares() });
  if (!map.getLayer(SQUARES_LAYER_ID)) {
    map.addLayer({ id: SQUARES_LAYER_ID, type: "fill", source: SQUARES_LAYER_ID, paint: { "fill-color": squaresColor() } });
  } else {
    map.setPaintProperty(SQUARES_LAYER_ID, "fill-color", squaresColor());
  }
}

/** Everything the style resets when it changes. */
function applyAll(map: Map) {
  readStyleFilters(map);
  applyFilters(map);
  applySquares(map);
}

async function main() {
  const map = new Map({
    container: "map",
    style: MAP_STYLE,
    hash: true,
    center: CENTER,
    zoom: 13,
    maxPitch: 85,
  });

  await map.onReadyAsync();

  // a caption at the west end of each row
  INTERPOLATIONS.forEach((interpolation, row) => {
    const size = 0.003;
    addCaption(map, [CENTER[0] - 6 * size - size, CENTER[1] + (INTERPOLATIONS.length / 2 - row - 1) * size * 1.5 + size], interpolation);
  });

  const gui = createGui("MapLibre: Style expressions");
  gui.add(params, "style", MAP_STYLES).onChange((style: MapStyleVariant) => {
    map.setStyle(style);
  });

  const filtersFolder = gui.addFolder("Label filters");
  filtersFolder.add(params, "distanceFilter").name("distance from camera (6.23)");
  filtersFolder.add(params, "minDistance", 0, 4, 0.05).name("min distance");
  filtersFolder.add(params, "maxDistance", 0, 4, 0.05).name("max distance");
  filtersFolder.add(params, "pitchFilter").name("POI: pitch (6.21)");
  filtersFolder.add(params, "maxPitch", 0, 85, 1).name("POI: max pitch");
  filtersFolder.add(params, "bearingFilter").name("roads: bearing (6.21)");
  filtersFolder.add(params, "maxBearing", 0, 180, 1).name("roads: max |bearing|");
  filtersFolder.add(params, "pitch").disable().listen();
  filtersFolder.add(params, "bearing").disable().listen();
  filtersFolder.onChange(() => {
    applyFilters(map);
  });

  const colorsFolder = gui.addFolder("Color interpolation (6.19)");
  colorsFolder.add(params, "showSquares").name("show squares");
  colorsFolder.addColor(params, "startColor").name("start color");
  colorsFolder.addColor(params, "endColor").name("end color");
  colorsFolder.onChange(() => {
    applySquares(map);
  });

  map.on("move", () => {
    params.pitch = Math.round(map.getPitch());
    params.bearing = Math.round(map.getBearing());
  });

  applyAll(map);
  map.on("style.load", () => {
    applyAll(map);
  });
}

void main();
