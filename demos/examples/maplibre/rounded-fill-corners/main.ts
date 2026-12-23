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
    center: [8.54, 47.37],
    zoom: 16,
  });

  await map.onReadyAsync();

  // Since MapLibre GL JS 6.21, the corners of fills can be rounded: each corner is replaced by an arc that starts
  // this distance along the edges, in meters. The query sets it on every fill layer of the style (parks, water,
  // buildings...), and skips the layers of other types, which don't have the property.
  map.setPaintProperty({ types: ["fill"] }, "fill-rounded-corner-distance", 10);
}

void main();
