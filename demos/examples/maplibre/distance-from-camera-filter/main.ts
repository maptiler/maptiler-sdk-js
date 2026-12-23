// Sets the MapLibre worker URL, as Vite users of the SDK do
import "@maptiler/sdk/vite-worker";
import { Map, MapStyle, config, type FilterSpecification } from "@maptiler/sdk";
import { setupMapTilerApiKey } from "../../../shared/demo-utils";

// Values likely to change. Same names in every demo, so they can be updated with grep or a script.
const MAP_STYLE = MapStyle.STREETS;

setupMapTilerApiKey({ config });

async function main() {
  const map = new Map({
    container: "map",
    style: MAP_STYLE,
    center: [8.54, 47.37],
    zoom: 14,
    pitch: 75,
    maxPitch: 85,
  });

  await map.onReadyAsync();

  // Since MapLibre GL JS 6.23, the filter of a symbol layer can read how far each symbol is from the camera:
  // 1 at the map center (and everywhere on a map without pitch), 2 twice as far. Labels more than twice as far as the
  // center are hidden, so the labels near the horizon don't pile up. It works only in the filter of symbol layers.
  const nearTheCamera: FilterSpecification = ["<", ["distance-from-camera"], 2];

  for (const { id } of map.getStyleLayers({ types: ["symbol"] })) {
    // keep the filter the layer already has (this assumes it is an expression, as in the MapTiler styles)
    const filter = map.getFilter(id);
    map.setFilter(id, filter ? (["all", filter, nearTheCamera] as FilterSpecification) : nearTheCamera);
  }
}

void main();
