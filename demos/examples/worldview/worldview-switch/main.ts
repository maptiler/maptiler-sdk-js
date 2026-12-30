/* eslint-disable @typescript-eslint/no-non-null-assertion */
// Sets the MapLibre worker URL, as Vite users of the SDK do
import "@maptiler/sdk/vite-worker";

import { Map, MapStyle, WORLDVIEWS, config, type LngLatLike, type Worldview } from "@maptiler/sdk";
import { addPerformanceStats, setupMapTilerApiKey } from "../../../shared/demo-utils";
import { createGui } from "../../../shared/gui";

// Values likely to change. Same names in every demo, so they can be updated with grep or a script.
// The worldviews work with the styles on MapTiler Planet v4 tiles.
const MAP_STYLE = MapStyle.STREETS.DEFAULT;

// Disputed areas, with a worldview that changes how they're drawn
const PLACES: Record<string, { center: LngLatLike; zoom: number; worldview: Worldview }> = {
  // the borders, and the labels of Jammu and Kashmir and Ladakh
  Kashmir: { center: [77.5, 34.5], zoom: 5, worldview: "in" },
  // "Sea of Japan" or "East Sea"
  "Sea of Japan": { center: [134, 40], zoom: 4.3, worldview: "kr" },
  // "Persian Gulf" or "Arabian Gulf"
  "Persian Gulf": { center: [51.5, 27], zoom: 5, worldview: "ae" },
  // "Gulf of Mexico" or "Gulf of America"
  "Gulf of Mexico": { center: [-90, 25], zoom: 5, worldview: "us" },
};
const FIRST_PLACE = "Kashmir";

addPerformanceStats();
setupMapTilerApiKey({ config });

const container = document.getElementById("map")!;

/** "India (in)", from the code of a worldview. */
const countryNames = new Intl.DisplayNames(["en"], { type: "region" });
const worldviewName = (code: string) => `${countryNames.of(code.toUpperCase()) ?? code} (${code})`;

// "default": the labels of the style (Switzerland's worldview for the MapTiler maps), every disputed border drawn as disputed
const WORLDVIEW_OPTIONS: Record<string, Worldview> = {
  Default: "default",
  ...Object.fromEntries(WORLDVIEWS.map((code) => [worldviewName(code), code])),
};

async function main() {
  const { center, zoom } = PLACES[FIRST_PLACE];
  const map = new Map({
    container,
    style: MAP_STYLE,
    center,
    zoom,
    // set when the map is created, e.g. the worldview of the users of an app
    // worldview: "in",
  });

  await map.onReadyAsync();

  const params = { place: FIRST_PLACE, worldview: map.getWorldview(), current: map.getWorldview() };
  const gui = createGui("Worldviews");

  const setWorldview = (worldview: Worldview) => {
    map.setWorldview(worldview);
    params.current = map.getWorldview();
    params.worldview = map.getWorldview();
    gui.controllersRecursive().forEach((controller) => controller.updateDisplay());
  };

  const placeController = gui.add(params, "place", Object.keys(PLACES)).name("disputed area");

  gui.add(params, "worldview", WORLDVIEW_OPTIONS).onChange(setWorldview);

  // a worldview that changes how the area is drawn
  const tryController = gui.add(
    {
      tryIt: () => {
        setWorldview(PLACES[params.place].worldview);
      },
    },
    "tryIt",
  );
  const nameTryController = () => tryController.name(`try ${worldviewName(PLACES[params.place].worldview)}`);
  nameTryController();

  placeController.onChange((place: string) => {
    const { center, zoom } = PLACES[place];
    map.flyTo({ center, zoom });
    nameTryController();
  });

  gui.add(params, "current").name("map.getWorldview()").disable();
}

void main();
