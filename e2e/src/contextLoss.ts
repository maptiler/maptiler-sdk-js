import "../../dist/maptiler-sdk.css";
import { Map as MapTiler, setWorkerUrl } from "../../src/index";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";

// MapLibre v6 loads its worker as a separate module, bundlers need its URL set explicitly
setWorkerUrl(workerUrl);

// A globe with space and halo, for the tests to lose and restore its WebGL context.
// The page is ready once the map is idle.

const map = new MapTiler({
  container: "map",
  apiKey: "DOESNT_MATTER",
  style: {
    version: 8,
    projection: { type: "globe" },
    sources: {},
    layers: [{ id: "background", type: "background", paint: { "background-color": "#dfe7d8" } }],
  },
  projection: "globe",
  center: [0, 0],
  zoom: 1,
  space: { color: "#1b2a4a" },
  halo: {
    scale: 1.5,
    stops: [
      [0.2, "transparent"],
      [0.2, "#ff8c42"],
      [0.4, "#ff8c42"],
      [0.4, "transparent"],
    ],
  },
  interactive: false,
  navigationControl: false,
  geolocateControl: false,
  terrainControl: false,
  scaleControl: false,
  fullscreenControl: false,
});

window.__map = map;

async function main() {
  await map.onReadyAsync();

  map.once("idle", () => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        document.body.dataset.ready = "true";
      });
    });
  });
  map.triggerRepaint();
}

void main();
