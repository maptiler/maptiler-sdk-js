// Sets the MapLibre worker URL, as Vite users of the SDK do
import "@maptiler/sdk/vite-worker";
import { Map, MapStyle, config } from "@maptiler/sdk";
import { setupMapTilerApiKey } from "../../../shared/demo-utils";

// Values likely to change. Same names in every demo, so they can be updated with grep or a script.
const MAP_STYLE = MapStyle.STREETS;
const SATELLITE_TILES_URL = "https://api.maptiler.com/tiles/satellite-v2/tiles.json";

setupMapTilerApiKey({ config });

async function main() {
  const map = new Map({
    container: "map",
    style: MAP_STYLE,
    center: [8.54, 47.37],
    zoom: 14,
  });

  await map.onReadyAsync();

  // below the labels, so they stay readable
  const firstLabelLayerId = map.getStyleLayers({ types: ["symbol"] })[0]?.id;

  map.addSource("satellite", { type: "raster", url: SATELLITE_TILES_URL, tileSize: 512 });
  map.addLayer(
    {
      id: "satellite",
      type: "raster",
      source: "satellite",
      paint: {
        // Since MapLibre GL JS 6.18, raster, line and fill layers can blend with what is drawn under them, and 6.20
        // adds the remaining W3C blend modes (screen, overlay, darken...). "multiply" keeps the colors of the map
        // and adds the texture of the satellite imagery.
        "raster-layer-blend": "multiply",
      },
    },
    firstLabelLayerId,
  );
}

void main();
