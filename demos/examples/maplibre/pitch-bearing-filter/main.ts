// Sets the MapLibre worker URL, as Vite users of the SDK do
import "@maptiler/sdk/vite-worker";
import { Map, MapStyle, config, type FilterSpecification, type LayerQuery } from "@maptiler/sdk";
import { setupMapTilerApiKey } from "../../../shared/demo-utils";

// Values likely to change. Same names in every demo, so they can be updated with grep or a script.
const MAP_STYLE = MapStyle.STREETS;

setupMapTilerApiKey({ config });

/** Adds a condition to the filter of the symbol layers that match the query, keeping the filter they already have. */
function addFilter(map: Map, query: LayerQuery, condition: FilterSpecification) {
  for (const { id } of map.getStyleLayers({ ...query, types: ["symbol"] })) {
    // this assumes the filter is an expression, as in the MapTiler styles
    const filter = map.getFilter(id);
    map.setFilter(id, filter ? (["all", filter, condition] as FilterSpecification) : condition);
  }
}

async function main() {
  const map = new Map({
    container: "map",
    style: MAP_STYLE,
    center: [8.54, 47.37],
    zoom: 16,
  });

  await map.onReadyAsync();

  // Since MapLibre GL JS 6.21, the filter of a symbol layer can read the pitch and the bearing of the map, in degrees.
  // They work only in the filter of symbol layers, which is evaluated again as the camera moves.
  // Tilt the map (right-click and drag, or two fingers) past 45 degrees: the labels of the points of interest go.
  addFilter(map, { categories: ["poi"] }, ["<", ["pitch"], 45]);
  // Rotate the map more than 45 degrees away from north: the road labels go.
  addFilter(map, { categories: ["roads"] }, ["<", ["abs", ["bearing"]], 45]);
}

void main();
