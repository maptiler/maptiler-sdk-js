// Sets the MapLibre worker URL, as Vite users of the SDK do
import "@maptiler/sdk/vite-worker";
import { Map, MapStyle, config, type LightSpecification, type MapStyleVariant } from "@maptiler/sdk";
import type { FeatureCollection, Polygon } from "geojson";
import { addPerformanceStats, setupMapTilerApiKey } from "../../shared/demo-utils";
import { createGui } from "../../shared/gui";

// The light of fill-extrusion layers, on the 3D buildings of the style and on blocks of known heights over the Hudson,
// which test the data-driven opacity, as the height attribute of the buildings differs between styles.

// Values likely to change. Same names in every demo, so they can be updated with grep or a script.
const MAP_STYLES: Record<string, MapStyleVariant> = {
  Streets: MapStyle.STREETS.DEFAULT,
  "Streets dark": MapStyle.STREETS.DARK,
  Basic: MapStyle.BASIC.DEFAULT,
  OpenStreetMap: MapStyle.OPENSTREETMAP.DEFAULT,
};
const MAP_STYLE = MAP_STYLES.Streets;
const BUILDINGS_CENTER: [number, number] = [-74.0066, 40.7135];
const BLOCKS_CENTER: [number, number] = [-74.0215, 40.7135];
const BLOCKS_LAYER_ID = "blocks";

addPerformanceStats();
setupMapTilerApiKey({ config });

/** A grid of square blocks, each with a `height` in meters that grows towards the middle. */
function createBlocks(): FeatureCollection<Polygon, { height: number }> {
  const size = 0.0006;
  const gap = 0.0003;
  const count = 7;
  const features = [];
  for (let row = 0; row < count; row++) {
    for (let column = 0; column < count; column++) {
      const west = BLOCKS_CENTER[0] + (column - count / 2) * (size + gap);
      const south = BLOCKS_CENTER[1] + (row - count / 2) * (size + gap);
      const fromMiddle = Math.max(Math.abs(row - (count - 1) / 2), Math.abs(column - (count - 1) / 2));
      features.push({
        type: "Feature" as const,
        properties: { height: 200 - fromMiddle * 50 },
        geometry: {
          type: "Polygon" as const,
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
  }
  return { type: "FeatureCollection", features };
}

const params = {
  style: MAP_STYLE,
  // light
  anchor: "viewport" as LightSpecification["anchor"],
  color: "#ffffff",
  intensity: 0.5,
  azimuth: 210,
  polar: 30,
  // when off, MapLibre's defaults apply: the ambient color is `color` and the ambient intensity is `1 - intensity`
  setAmbient: true,
  ambientColor: "#3a4a7a",
  ambientIntensity: 0.5,
  // wall ambient occlusion, on every fill-extrusion layer
  aoWallIntensity: 0,
  aoWallRadius: 3,
  // opacity
  buildingsOpacity: 1,
  showBlocks: true,
  blocksOpacityByHeight: true,
  blocksOpacity: 1,
  // readout
  styleExtrusionLayers: "",
};

/** The fill-extrusion layers of the style, without the blocks. */
function getStyleBuildingLayerIds(map: Map) {
  return map
    .getStyleLayers({ types: ["fill-extrusion"] })
    .map(({ id }) => id)
    .filter((id) => id !== BLOCKS_LAYER_ID);
}

function applyLight(map: Map) {
  const light: LightSpecification = {
    anchor: params.anchor,
    color: params.color,
    intensity: params.intensity,
    position: [1.15, params.azimuth, params.polar],
  };
  if (params.setAmbient) {
    light["ambient-color"] = params.ambientColor;
    light["ambient-intensity"] = params.ambientIntensity;
  }
  map.setLight(light);
}

function applyAmbientOcclusion(map: Map) {
  map.setPaintProperty({ types: ["fill-extrusion"] }, "fill-extrusion-ambient-occlusion-wall-intensity", params.aoWallIntensity);
  map.setPaintProperty({ types: ["fill-extrusion"] }, "fill-extrusion-ambient-occlusion-wall-radius", params.aoWallRadius);
}

function applyOpacity(map: Map) {
  for (const id of getStyleBuildingLayerIds(map)) map.setPaintProperty(id, "fill-extrusion-opacity", params.buildingsOpacity);
  if (!map.getLayer(BLOCKS_LAYER_ID)) return;
  map.setPaintProperty(
    BLOCKS_LAYER_ID,
    "fill-extrusion-opacity",
    // data-driven since MapLibre GL JS 6.20: the taller blocks are the more transparent
    params.blocksOpacityByHeight ? ["interpolate", ["linear"], ["get", "height"], 50, params.blocksOpacity, 200, params.blocksOpacity * 0.3] : params.blocksOpacity,
  );
}

function applyBlocks(map: Map) {
  if (!params.showBlocks) {
    if (map.getLayer(BLOCKS_LAYER_ID)) map.removeLayer(BLOCKS_LAYER_ID);
    if (map.getSource(BLOCKS_LAYER_ID)) map.removeSource(BLOCKS_LAYER_ID);
    return;
  }
  if (!map.getSource(BLOCKS_LAYER_ID)) map.addSource(BLOCKS_LAYER_ID, { type: "geojson", data: createBlocks() });
  if (!map.getLayer(BLOCKS_LAYER_ID)) {
    map.addLayer({
      id: BLOCKS_LAYER_ID,
      type: "fill-extrusion",
      source: BLOCKS_LAYER_ID,
      paint: {
        "fill-extrusion-color": "#3a7bd5",
        "fill-extrusion-height": ["get", "height"],
      },
    });
  }
  applyAmbientOcclusion(map);
  applyOpacity(map);
}

/** Everything the style resets when it changes. */
function applyAll(map: Map) {
  applyBlocks(map);
  applyLight(map);
  applyAmbientOcclusion(map);
  applyOpacity(map);
  const ids = getStyleBuildingLayerIds(map);
  params.styleExtrusionLayers = ids.length > 0 ? ids.join(", ") : "none";
}

async function main() {
  const map = new Map({
    container: "map",
    style: MAP_STYLE,
    hash: true,
    center: BUILDINGS_CENTER,
    zoom: 15.5,
    pitch: 60,
    bearing: -20,
  });

  await map.onReadyAsync();

  const gui = createGui("MapLibre: 3D lighting");

  gui.add(params, "style", MAP_STYLES).onChange((style: MapStyleVariant) => map.setStyle(style));
  gui.add(params, "styleExtrusionLayers").name("style extrusion layers").disable().listen();
  gui.add({ buildings: () => map.flyTo({ center: BUILDINGS_CENTER, zoom: 15.5 }) }, "buildings").name("go to the buildings");
  gui.add({ blocks: () => map.flyTo({ center: BLOCKS_CENTER, zoom: 15.5 }) }, "blocks").name("go to the blocks");

  const lightFolder = gui.addFolder("Light");
  lightFolder.add(params, "anchor", ["viewport", "map"]);
  lightFolder.addColor(params, "color");
  lightFolder.add(params, "intensity", 0, 1, 0.01);
  lightFolder.add(params, "azimuth", 0, 360, 1);
  lightFolder.add(params, "polar", 0, 180, 1);
  lightFolder.add(params, "setAmbient").name("set ambient (6.23)");
  lightFolder.addColor(params, "ambientColor").name("ambient color");
  lightFolder.add(params, "ambientIntensity", 0, 1, 0.01).name("ambient intensity");
  lightFolder.onChange(() => {
    applyLight(map);
  });

  const aoFolder = gui.addFolder("Wall ambient occlusion (6.23)");
  aoFolder.add(params, "aoWallIntensity", 0, 1, 0.01).name("intensity");
  aoFolder.add(params, "aoWallRadius", 0, 50, 0.5).name("radius (m)");
  aoFolder.onChange(() => {
    applyAmbientOcclusion(map);
  });

  const opacityFolder = gui.addFolder("Opacity");
  opacityFolder.add(params, "buildingsOpacity", 0, 1, 0.01).name("style buildings");
  opacityFolder
    .add(params, "showBlocks")
    .name("show blocks")
    .onChange(() => {
      applyBlocks(map);
    });
  opacityFolder.add(params, "blocksOpacity", 0, 1, 0.01).name("blocks");
  opacityFolder.add(params, "blocksOpacityByHeight").name("blocks by height (6.20)");
  opacityFolder.onChange(() => {
    applyOpacity(map);
  });

  applyAll(map);
  map.on("style.load", () => {
    applyAll(map);
  });
}

void main();
