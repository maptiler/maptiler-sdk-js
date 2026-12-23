// Sets the MapLibre worker URL, as Vite users of the SDK do
import "@maptiler/sdk/vite-worker";
import { Map, MapStyle, config } from "@maptiler/sdk";
import { setupMapTilerApiKey } from "../../../shared/demo-utils";

// Values likely to change. Same names in every demo, so they can be updated with grep or a script.
const MAP_STYLE = MapStyle.STREETS;

setupMapTilerApiKey({ config });

async function main() {
  const map = new Map({
    container: "map",
    style: MAP_STYLE,
    projection: "mercator",
    // since MapLibre GL JS 6.22, the fog is drawn without terrain too
    terrain: false,
    center: [8.54, 47.37],
    zoom: 13,
    pitch: 80,
    maxPitch: 85,
  });

  await map.onReadyAsync();

  // the fog is part of the sky: it fades the map into `fog-color` towards the horizon
  map.setSky({
    "sky-color": "#88c6fc",
    "horizon-color": "#ffffff",
    "fog-color": "#ffffff",
    // where the fog starts, from 0 at the map center to 1 at the horizon
    "fog-ground-blend": 0.3,
    "horizon-fog-blend": 0.8,
    "sky-horizon-blend": 0.5,
    "atmosphere-blend": 0.5,
  });
}

void main();
