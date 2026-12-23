// Sets the MapLibre worker URL, as Vite users of the SDK do
import "@maptiler/sdk/vite-worker";
import { Map, MapStyle, config } from "@maptiler/sdk";
import type { FeatureCollection, Polygon } from "geojson";
import { setupMapTilerApiKey } from "../../../shared/demo-utils";

// Values likely to change. Same names in every demo, so they can be updated with grep or a script.
const MAP_STYLE = MapStyle.DATAVIZ.LIGHT;
const CENTER: [number, number] = [8.54, 47.37];

setupMapTilerApiKey({ config });

/** A row of squares across the center, each with a `value` from 0 (west) to 1 (east). */
function createSquares(): FeatureCollection<Polygon, { value: number }> {
  const size = 0.004;
  const count = 12;
  const features = Array.from({ length: count }, (_, index) => {
    const west = CENTER[0] + (index - count / 2) * size;
    const south = CENTER[1] - size / 2;
    return {
      type: "Feature" as const,
      properties: { value: index / (count - 1) },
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
    };
  });
  return { type: "FeatureCollection", features };
}

async function main() {
  const map = new Map({
    container: "map",
    style: MAP_STYLE,
    center: CENTER,
    zoom: 13,
  });

  await map.onReadyAsync();

  map.addSource("squares", { type: "geojson", data: createSquares() });
  map.addLayer({
    id: "squares",
    type: "fill",
    source: "squares",
    paint: {
      // Since MapLibre GL JS 6.19, colors can be written as oklch(lightness chroma hue) or oklab(lightness a b), and
      // interpolated in those spaces with interpolate-oklch and interpolate-oklab. OKLCH keeps the lightness and the
      // saturation even from red to blue, where interpolate in RGB goes through a dull purple.
      "fill-color": ["interpolate-oklch", ["linear"], ["get", "value"], 0, "oklch(0.7 0.18 30)", 1, "oklch(0.7 0.18 260)"],
      "fill-outline-color": "#ffffff",
    },
  });
}

void main();
