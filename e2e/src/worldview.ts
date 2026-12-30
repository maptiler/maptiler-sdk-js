import "../../dist/maptiler-sdk.css";
import { config, Map as MapTiler, setWorkerUrl, type Worldview } from "../../src/index";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";

// MapLibre v6 loads its worker as a separate module, bundlers need its URL set explicitly
setWorkerUrl(workerUrl);

// the metrics request is not mocked
config.telemetry = false;

// Errors emitted by the map, e.g. when a filter set for the worldview is invalid
const errors: string[] = [];

// `?worldview=in` sets the worldview when the map is created
const worldview = new URLSearchParams(location.search).get("worldview") as Worldview | null;

const map = new MapTiler({
  container: "map",
  apiKey: "DOESNT_MATTER",
  // Served from mocks/maptiler-style-worldview.json
  style: "https://api.maptiler.com/maps/worldview/style.json",
  zoom: 2,
  center: [0, 0],
  terrain: false,
  ...(worldview ? { worldview } : {}),
});

map.on("error", (e) => {
  errors.push(e.error.message);
});

window.__map = map;
window.__pageObjects = {
  ...window.__pageObjects,
  errors,
};
