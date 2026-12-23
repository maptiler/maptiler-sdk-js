// Sets the MapLibre worker URL, as Vite users of the SDK do
import "@maptiler/sdk/vite-worker";
import { Map, MapStyle, config, type MapStyleVariant, type SkySpecification } from "@maptiler/sdk";
import { addPerformanceStats, setupMapTilerApiKey } from "../../shared/demo-utils";
import { createGui } from "../../shared/gui";

// The fog of the sky in the four cases MapLibre GL JS draws it since 6.23: mercator and globe, with and without
// terrain (before 6.22, only with terrain). The SDK space and halo are drawn with the sky on the globe, so they can be
// turned on to check how they combine. Changing the space or the halo creates the map again, at the same camera.

// Values likely to change. Same names in every demo, so they can be updated with grep or a script.
const MAP_STYLES: Record<string, MapStyleVariant> = {
  Outdoor: MapStyle.OUTDOOR.DEFAULT,
  Streets: MapStyle.STREETS.DEFAULT,
  Satellite: MapStyle.SATELLITE.DEFAULT,
};
const MAP_STYLE = MAP_STYLES.Outdoor;

addPerformanceStats();
setupMapTilerApiKey({ config });

const params = {
  style: MAP_STYLE,
  projection: "mercator" as "mercator" | "globe",
  terrain: false,
  space: false,
  halo: false,
};

const sky: SkySpecification = {
  "sky-color": "#88c6fc",
  "horizon-color": "#ffffff",
  "fog-color": "#ffffff",
  "fog-ground-blend": 0.3,
  "horizon-fog-blend": 0.8,
  "sky-horizon-blend": 0.5,
  "atmosphere-blend": 0.5,
};

let camera = {
  center: [7.8097, 46.0739] as [number, number],
  zoom: 11.5,
  pitch: 75,
  bearing: 32.8,
};

let map: Map;

function applySky() {
  map.setSky(sky);
}

function applyTerrain() {
  if (params.terrain) map.enableTerrain();
  else map.disableTerrain();
}

async function createMap() {
  map = new Map({
    container: "map",
    style: params.style,
    ...camera,
    maxPitch: 85,
    projection: params.projection,
    terrain: params.terrain,
    space: params.space,
    halo: params.halo,
  });

  await map.onReadyAsync();
  applySky();

  // the sky is part of the style, so it is set again when the style changes
  map.on("style.load", () => {
    applySky();
  });
}

/** Creates the map again at the same camera, for the options that are only read when the map is created. */
async function recreateMap() {
  camera = {
    center: map.getCenter().toArray() as [number, number],
    zoom: map.getZoom(),
    pitch: map.getPitch(),
    bearing: map.getBearing(),
  };
  map.remove();
  await createMap();
}

async function main() {
  await createMap();

  const gui = createGui("MapLibre: Fog");

  const mapFolder = gui.addFolder("Map");
  mapFolder.add(params, "style", MAP_STYLES).onChange((style: MapStyleVariant) => {
    map.setStyle(style);
  });
  mapFolder.add(params, "projection", ["mercator", "globe"]).onChange((projection: "mercator" | "globe") => {
    map.setProjection({ type: projection });
  });
  mapFolder.add(params, "terrain").onChange(applyTerrain);
  mapFolder.add(params, "space").name("space (recreates the map)").onChange(recreateMap);
  mapFolder.add(params, "halo").name("halo (recreates the map)").onChange(recreateMap);

  const skyFolder = gui.addFolder("Sky");
  skyFolder.addColor(sky, "sky-color");
  skyFolder.addColor(sky, "horizon-color");
  skyFolder.addColor(sky, "fog-color");
  skyFolder.add(sky, "fog-ground-blend", 0, 1, 0.01);
  skyFolder.add(sky, "horizon-fog-blend", 0, 1, 0.01);
  skyFolder.add(sky, "sky-horizon-blend", 0, 1, 0.01);
  skyFolder.add(sky, "atmosphere-blend", 0, 1, 0.01);
  skyFolder.onChange(applySky);
}

void main();
