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
    zoom: 16.5,
    pitch: 60,
    bearing: -20,
  });

  await map.onReadyAsync();

  // Since MapLibre GL JS 6.23, the walls of extrusions can darken near the ground: the ambient light fades out there,
  // as the ground blocks part of it. The properties are experimental in MapLibre.
  // The query sets them on every fill-extrusion layer of the style.
  const buildings = { types: ["fill-extrusion" as const] };
  // from 0, no darkening, to 1, the strongest
  map.setPaintProperty(buildings, "fill-extrusion-ambient-occlusion-wall-intensity", 0.8);
  // the distance from the ground over which the darkening fades out, in meters
  map.setPaintProperty(buildings, "fill-extrusion-ambient-occlusion-wall-radius", 8);
}

void main();
