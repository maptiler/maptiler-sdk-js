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
    center: [-74.0066, 40.7135],
    zoom: 16,
    pitch: 60,
    bearing: -20,
  });

  await map.onReadyAsync();

  // The light of the 3D buildings (fill-extrusion layers) has a directional part, which lights the sides facing it,
  // and since MapLibre GL JS 6.23 an ambient part, which lights all sides alike. A blue ambient light and a low
  // directional light give the shaded sides a blue tint, as at dusk.
  map.setLight({
    anchor: "viewport",
    color: "#ffd9a8",
    intensity: 0.3,
    "ambient-color": "#3a4a7a",
    "ambient-intensity": 0.6,
  });
}

void main();
