// Sets the MapLibre worker URL, as Vite users of the SDK do
import "@maptiler/sdk/vite-worker";
import { Map, MapStyle, config } from "@maptiler/sdk";
import type { FeatureCollection, Polygon } from "geojson";
import { setupMapTilerApiKey } from "../../../shared/demo-utils";

// Values likely to change. Same names in every demo, so they can be updated with grep or a script.
const MAP_STYLE = MapStyle.STREETS;
const CENTER: [number, number] = [8.54, 47.37];

setupMapTilerApiKey({ config });

/** A grid of square blocks around the center, each with a `height` in meters that grows towards the middle. */
function createBlocks(): FeatureCollection<Polygon, { height: number }> {
  const size = 0.0006;
  const gap = 0.0003;
  const count = 7;
  const features = [];
  for (let row = 0; row < count; row++) {
    for (let column = 0; column < count; column++) {
      const west = CENTER[0] + (column - count / 2) * (size + gap);
      const south = CENTER[1] + (row - count / 2) * (size + gap);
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

async function main() {
  const map = new Map({
    container: "map",
    style: MAP_STYLE,
    center: CENTER,
    zoom: 15.5,
    pitch: 55,
    bearing: -20,
  });

  await map.onReadyAsync();

  map.addSource("blocks", { type: "geojson", data: createBlocks() });
  map.addLayer({
    id: "blocks",
    type: "fill-extrusion",
    source: "blocks",
    paint: {
      "fill-extrusion-color": "#3a7bd5",
      "fill-extrusion-height": ["get", "height"],
      // Since MapLibre GL JS 6.20, the opacity can be read from each feature: the taller blocks are the more
      // transparent, and the map shows through them. Blocks don't show through each other, only the closest is drawn.
      "fill-extrusion-opacity": ["interpolate", ["linear"], ["get", "height"], 50, 1, 200, 0.4],
    },
  });
}

void main();
