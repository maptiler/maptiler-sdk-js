// Sets the MapLibre worker URL, as Vite users of the SDK do
import "@maptiler/sdk/vite-worker";
import { Map, MapStyle, config, type FillLayerSpecification, type LayerCategory, type MapStyleVariant } from "@maptiler/sdk";
import { latest as styleSpec } from "@maplibre/maplibre-gl-style-spec";
import { addPerformanceStats, setupMapTilerApiKey } from "../../shared/demo-utils";
import { createGui } from "../../shared/gui";

// Rounded corners and blend modes, set with layer queries on the fills and the road lines of the style, and on a
// satellite raster added above them.

// Values likely to change. Same names in every demo, so they can be updated with grep or a script.
const MAP_STYLES: Record<string, MapStyleVariant> = {
  Streets: MapStyle.STREETS.DEFAULT,
  "Streets dark": MapStyle.STREETS.DARK,
  "Dataviz light": MapStyle.DATAVIZ.LIGHT,
  OpenStreetMap: MapStyle.OPENSTREETMAP.DEFAULT,
};
const MAP_STYLE = MAP_STYLES.Streets;
const SATELLITE_TILES_URL = "https://api.maptiler.com/tiles/satellite-v2/tiles.json";
const SATELLITE_LAYER_ID = "satellite";

type BlendMode = NonNullable<NonNullable<FillLayerSpecification["paint"]>["fill-layer-blend"]>;

/** The blend modes, as the style specification lists them. */
const BLEND_MODES = Object.keys(styleSpec.paint_fill["fill-layer-blend"].values as Record<string, unknown>) as BlendMode[];

/** The fills to round and blend: all of them, or a category. */
const FILL_TARGETS: Record<string, LayerCategory | "all"> = {
  "all fills": "all",
  buildings: "buildings",
  water: "water",
  "land use": "landuse",
  nature: "nature",
};

addPerformanceStats();
setupMapTilerApiKey({ config });

const params = {
  style: MAP_STYLE,
  fillTarget: "all" as LayerCategory | "all",
  roundedCornerDistance: 10,
  fillBlend: "normal" as BlendMode,
  roadLineBlend: "normal" as BlendMode,
  showSatellite: false,
  satelliteBlend: "multiply" as BlendMode,
};

function fillQuery(target: LayerCategory | "all") {
  return target === "all" ? { types: ["fill" as const] } : { types: ["fill" as const], categories: [target] };
}

function applyFills(map: Map) {
  // back to the defaults on every fill, then the values on the target fills only
  map.setPaintProperty(fillQuery("all"), "fill-rounded-corner-distance", 0);
  map.setPaintProperty(fillQuery("all"), "fill-layer-blend", "normal");
  map.setPaintProperty(fillQuery(params.fillTarget), "fill-rounded-corner-distance", params.roundedCornerDistance);
  map.setPaintProperty(fillQuery(params.fillTarget), "fill-layer-blend", params.fillBlend);
}

function applyRoadLines(map: Map) {
  map.setPaintProperty({ types: ["line"], categories: ["roads"] }, "line-layer-blend", params.roadLineBlend);
}

function applySatellite(map: Map) {
  if (!params.showSatellite) {
    if (map.getLayer(SATELLITE_LAYER_ID)) map.removeLayer(SATELLITE_LAYER_ID);
    if (map.getSource(SATELLITE_LAYER_ID)) map.removeSource(SATELLITE_LAYER_ID);
    return;
  }
  if (!map.getSource(SATELLITE_LAYER_ID)) {
    map.addSource(SATELLITE_LAYER_ID, { type: "raster", url: SATELLITE_TILES_URL, tileSize: 512 });
  }
  if (!map.getLayer(SATELLITE_LAYER_ID)) {
    // below the labels, so they stay readable
    const firstLabelLayerId = map.getStyleLayers({ types: ["symbol"] })[0]?.id;
    map.addLayer({ id: SATELLITE_LAYER_ID, type: "raster", source: SATELLITE_LAYER_ID }, firstLabelLayerId);
  }
  map.setPaintProperty(SATELLITE_LAYER_ID, "raster-layer-blend", params.satelliteBlend);
}

/** Everything the style resets when it changes. */
function applyAll(map: Map) {
  applyFills(map);
  applyRoadLines(map);
  applySatellite(map);
}

async function main() {
  const map = new Map({
    container: "map",
    style: MAP_STYLE,
    hash: true,
    center: [8.54, 47.37],
    zoom: 15,
  });

  await map.onReadyAsync();

  const gui = createGui("MapLibre: Fill styling");
  gui.add(params, "style", MAP_STYLES).onChange((style: MapStyleVariant) => {
    map.setStyle(style);
  });

  const fillsFolder = gui.addFolder("Fills");
  fillsFolder.add(params, "fillTarget", FILL_TARGETS).name("target");
  fillsFolder.add(params, "roundedCornerDistance", 0, 100, 1).name("rounded corners, m (6.21)");
  fillsFolder.add(params, "fillBlend", BLEND_MODES).name("blend (6.18)");
  fillsFolder.onChange(() => {
    applyFills(map);
  });

  gui
    .addFolder("Road lines")
    .add(params, "roadLineBlend", BLEND_MODES)
    .name("blend (6.18)")
    .onChange(() => {
      applyRoadLines(map);
    });

  const satelliteFolder = gui.addFolder("Satellite raster");
  satelliteFolder.add(params, "showSatellite").name("show");
  satelliteFolder.add(params, "satelliteBlend", BLEND_MODES).name("blend (6.18)");
  satelliteFolder.onChange(() => {
    applySatellite(map);
  });

  applyAll(map);
  map.on("style.load", () => {
    applyAll(map);
  });
}

void main();
