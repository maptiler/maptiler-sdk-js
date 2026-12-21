import "../../dist/maptiler-sdk.css";
import { Map as MapTiler, Marker, Popup, setWorkerUrl } from "../../src/index";
import type { MapTilerMarkerSVGOptions } from "../../src/Marker/types";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";

// MapLibre v6 loads its worker as a separate module, bundlers need its URL set explicitly
setWorkerUrl(workerUrl);

// What else a hidden marker hides, placed by pixel position on a plain white style:
// - `lined`: shown, with altitude and a ground line
// - `linedHidden`: created with `visible: false`, with altitude and a ground line
// - `animated`: created with `visible: false`, with enter, idle and exit animations
// - `withPopup`: shown, with a popup
// Lifecycle events of `animated` are recorded in `window.__events`.

const map = new MapTiler({
  container: "map",
  apiKey: "DOESNT_MATTER",
  style: { version: 8, sources: {}, layers: [{ id: "background", type: "background", paint: { "background-color": "#ffffff" } }] },
  center: [0, 0],
  zoom: 2,
  pitch: 45,
  interactive: false,
  navigationControl: false,
  geolocateControl: false,
  terrainControl: false,
  scaleControl: false,
  fullscreenControl: false,
});

window.__map = map;

const markers: Record<string, Marker> = {};
const events: string[] = [];
const win = window as unknown as { __markers: Record<string, Marker>; __events: string[]; __popup: Popup };
win.__markers = markers;
win.__events = events;

async function main() {
  await map.onReadyAsync();

  const add = (id: string, point: [number, number], options: MapTilerMarkerSVGOptions) => {
    const marker = new Marker({ ...options, shape: "circle", size: "l", lngLat: map.unproject(point) });
    map.addMarker(marker);
    markers[id] = marker;
    return marker;
  };

  add("lined", [150, 300], {}).setAltitude(500_000).setGroundLine(true);
  add("linedHidden", [300, 300], { visible: false }).setAltitude(500_000).setGroundLine(true);

  const animated = new Marker({
    shape: "circle",
    size: "l",
    lngLat: map.unproject([450, 300]),
    visible: false,
    animations: { enter: { preset: "fade", duration: 100 }, idle: { preset: "pulsescale", duration: 200 }, exit: { preset: "fade", duration: 100 } },
  });
  for (const type of ["enteranimationstart", "enteranimationend", "idleanimationstart", "idleanimationend", "exitanimationstart"] as const) {
    animated.on(type, () => events.push(type));
  }
  map.addMarker(animated);
  markers.animated = animated;

  win.__popup = new Popup({ closeOnClick: false }).setText("popup");
  add("withPopup", [600, 300], {}).setPopup(win.__popup);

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
