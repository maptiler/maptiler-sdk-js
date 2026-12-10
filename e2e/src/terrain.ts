import "../../dist/maptiler-sdk.css";
import { Map as MapTiler, Marker, setWorkerUrl } from "../../src/index";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";

// MapLibre v6 loads its worker as a separate module, bundlers need its URL set explicitly
setWorkerUrl(workerUrl);

// Terrain enabled through the SDK (`terrain: true`), on a mocked flat DEM 1000 m high, with a marker at the center.
// The page is ready once the terrain has grown to its exaggeration and the map is idle.

const CENTER: [number, number] = [0, 0];

const map = new MapTiler({
  container: "map",
  apiKey: "DOESNT_MATTER",
  style: { version: 8, sources: {}, layers: [{ id: "background", type: "background", paint: { "background-color": "#dfe7d8" } }] },
  center: CENTER,
  zoom: 12,
  pitch: 60,
  terrain: true,
  terrainExaggeration: 2,
  interactive: false,
  navigationControl: false,
  geolocateControl: false,
  terrainControl: false,
  scaleControl: false,
  fullscreenControl: false,
});

window.__map = map;

const marker = new Marker({ lngLat: CENTER });
(window as unknown as { __marker: Marker }).__marker = marker;

map.once("terrainAnimationStop", () => {
  map.once("idle", () => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        document.body.dataset.ready = "true";
      });
    });
  });
  map.triggerRepaint();
});

async function main() {
  await map.onReadyAsync();
  map.addMarker(marker);
}

void main();
