import "../../dist/maptiler-sdk.css";
import { Map as MapTiler, MapStyle, Marker, setWorkerUrl } from "../../src/index";
import type { MapTilerMarkerElementOptions, MapTilerMarkerOptions, MapTilerMarkerSVGOptions, MapTilerMarkerShape, MapTilerMarkerSize } from "../../src/Marker/types";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";

// MapLibre v6 loads its worker as a separate module, bundlers need its URL set explicitly
setWorkerUrl(workerUrl);

// Every marker type on a grid, placed by pixel position so the layout doesn't depend on the projection.
// `?style=streets` uses the (mocked) MapTiler Streets style, so markers get the streets colours;
// otherwise a plain white style with no MapTiler style id, so markers get the `base` colours.
// `?view=icons` shows every built-in icon instead.
// `?view=transforms` shows custom element markers with rotation and scale set, next to a rotated built-in shape for reference.

const SHAPES: MapTilerMarkerShape[] = ["circle", "square", "bubble-circle", "bubble-square", "maptiler", "maptiler-full"];
const SIZES: MapTilerMarkerSize[] = ["l", "m", "s", "xs"];

const IMAGE_URL = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path d="M8 1 15 15H1z" fill="#ef476f"/></svg>')}`;

const VARIANTS: Record<string, MapTilerMarkerOptions> = {
  text: { size: "m", content: "AB" },
  icon: { size: "m", icon: "cafe" },
  image: { size: "m", url: IMAGE_URL },
  outline: { size: "m", outline: 2, outlineColor: "#118ab2" },
  "custom-colors": { size: "m", outerColor: "#ffd166", innerColor: "#ef476f", contentColor: "#073b4c", content: "C" },
  "no-shadow": { size: "l", shadow: "none" },
};

// spelled out rather than imported, so a missing or renamed icon shows up as a failure
const ICONS = [
  "attraction",
  "bar",
  "cafe",
  "car",
  "circle",
  "clothes",
  "diamond",
  "flag",
  "heart",
  "hospital",
  "lodging",
  "mall",
  "maptiler",
  "park",
  "restaurant",
  "shop",
  "square",
  "star",
  "triangle",
  "water",
] as const;

const ORIGIN: [number, number] = [70, 60];
const SPACING = 100;
const ICON_ORIGIN: [number, number] = [40, 50];
const ICON_SPACING = 60;

type MarkerCase = { id: string; options: MapTilerMarkerOptions };

function elementMarker(label: string): HTMLDivElement {
  const el = document.createElement("div");
  el.className = "element-marker";
  el.textContent = label;
  return el;
}

function buildRows(): MarkerCase[][] {
  const rows: MarkerCase[][] = SHAPES.map((shape) => [
    ...SIZES.map((size) => ({ id: `${shape}-${size}`, options: { shape, size } })),
    ...Object.entries(VARIANTS).map(([name, variant]) => ({ id: `${shape}-${name}`, options: { shape, ...variant } })),
  ]);

  rows.push([
    { id: "default", options: {} },
    { id: "element-default", options: { element: elementMarker("E") } },
    { id: "element-custom-colors", options: { element: elementMarker("E"), outerColor: "#ffd166", innerColor: "#ef476f", contentColor: "#073b4c" } },
  ]);

  return rows;
}

function buildIconRows(): MarkerCase[][] {
  return [
    ...(["l", "m", "s", "xs"] as const).map((size) => ICONS.map((icon) => ({ id: `icon-${icon}-${size}`, options: { shape: "circle", size, icon } as MapTilerMarkerOptions }))),
    ICONS.map((icon) => ({ id: `icon-${icon}-maptiler`, options: { shape: "maptiler", size: "l", icon } as MapTilerMarkerOptions })),
    ICONS.map((icon) => ({ id: `icon-${icon}-custom`, options: { shape: "square", size: "l", icon, contentColor: "#ef476f" } as MapTilerMarkerOptions })),
  ];
}

// rotation and scale given to the constructor, or set once the marker is on the map
type TransformCase = MarkerCase & { rotation?: number; scale?: [number, number] };

function buildTransformRows(): TransformCase[][] {
  return [
    [
      { id: "element-plain", options: { element: elementMarker("E") } },
      { id: "element-rotation-option", options: { element: elementMarker("R"), rotation: 45 } },
      { id: "element-scale-option", options: { element: elementMarker("S"), scale: [1.5, 1.5] } },
      { id: "element-rotation-and-scale-option", options: { element: elementMarker("B"), rotation: 45, scale: [1.5, 1.5] } },
    ],
    [
      { id: "shape-rotation", options: { shape: "square", size: "m" }, rotation: 45 },
      { id: "element-set-rotation", options: { element: elementMarker("R") }, rotation: 45 },
      { id: "element-set-scale", options: { element: elementMarker("S") }, scale: [1.5, 1.5] },
      { id: "element-set-rotation-and-scale", options: { element: elementMarker("B") }, rotation: 45, scale: [1.5, 1.5] },
    ],
  ];
}

const params = new URLSearchParams(window.location.search);

const map = new MapTiler({
  container: "map",
  apiKey: "DOESNT_MATTER",
  style:
    params.get("style") === "streets"
      ? MapStyle.STREETS
      : { version: 8, sources: {}, layers: [{ id: "background", type: "background", paint: { "background-color": "#ffffff" } }] },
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

// for the tests to switch styles without importing the SDK into the page
(window as unknown as { __mapStyles: Record<string, unknown> }).__mapStyles = { streets: MapStyle.STREETS, "streets-dark": MapStyle.STREETS.DARK };

const markers: Record<string, Marker> = {};
(window as unknown as { __markers: Record<string, Marker> }).__markers = markers;

async function main() {
  // load the marker font first, so text markers are laid out once, with the real font
  try {
    await document.fonts.load('600 16px "MapTiler Inter"');
  } catch {
    // fall back to the system font
  }

  await map.onReadyAsync();

  const view = params.get("view");
  const icons = view === "icons";
  const [origin, spacing] = icons ? [ICON_ORIGIN, ICON_SPACING] : [ORIGIN, SPACING];
  const rows: TransformCase[][] = icons ? buildIconRows() : view === "transforms" ? buildTransformRows() : buildRows();

  rows.forEach((row, rowIndex) => {
    row.forEach(({ id, options, rotation, scale }, colIndex) => {
      const lngLat = map.unproject([origin[0] + colIndex * spacing, origin[1] + rowIndex * spacing]);
      // the constructor overloads take element and SVG options separately, not their union
      const marker = options.element ? new Marker({ ...options, lngLat } as MapTilerMarkerElementOptions) : new Marker({ ...options, lngLat } as MapTilerMarkerSVGOptions);
      map.addMarker(marker);
      if (rotation !== undefined) marker.setRotation(rotation);
      if (scale) marker.setScale(scale);
      markers[id] = marker;
    });
  });

  await document.fonts.ready;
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
