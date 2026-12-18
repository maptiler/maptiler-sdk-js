import "../../dist/maptiler-sdk.css";
import { Map as MapTiler, Marker, setWorkerUrl } from "../../src/index";
import type { MapTilerMarkerSVGOptions } from "../../src/Marker/types";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";

// MapLibre v6 loads its worker as a separate module, bundlers need its URL set explicitly
setWorkerUrl(workerUrl);

// Markers for the `visible` option and `setVisible()`, placed by pixel position on a plain white style:
// - `hidden`: created with `visible: false`
// - `shown`: an ordinary marker, for the tests to hide and show
// - `winner` and `loser`: an overlapping pair under `hide-by-priority`, where `winner` has the higher priority

const map = new MapTiler({
  container: "map",
  apiKey: "DOESNT_MATTER",
  style: { version: 8, sources: {}, layers: [{ id: "background", type: "background", paint: { "background-color": "#ffffff" } }] },
  center: [0, 0],
  zoom: 2,
  interactive: false,
  navigationControl: false,
  geolocateControl: false,
  terrainControl: false,
  scaleControl: false,
  fullscreenControl: false,
});

window.__map = map;

const markers: Record<string, Marker> = {};
(window as unknown as { __markers: Record<string, Marker> }).__markers = markers;

async function main() {
  await map.onReadyAsync();

  map.setMarkerCollisionOptions({ behaviour: "hide-by-priority", transitionDuration: 100 });

  const add = (id: string, point: [number, number], options: MapTilerMarkerSVGOptions) => {
    const marker = new Marker({ ...options, shape: "circle", size: "l", lngLat: map.unproject(point) });
    map.addMarker(marker);
    markers[id] = marker;
  };

  add("hidden", [100, 100], { visible: false });
  add("shown", [200, 100], {});
  add("winner", [300, 100], { priority: 2 });
  add("loser", [305, 100], { priority: 1 });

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
