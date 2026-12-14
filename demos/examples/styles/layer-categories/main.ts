// Sets the MapLibre worker URL, as Vite users of the SDK do
import "@maptiler/sdk/vite-worker";

import { Map, MapStyle, config } from "@maptiler/sdk";
import { addPerformanceStats, setupMapTilerApiKey } from "../../../shared/demo-utils";
import { createGui } from "../../../shared/gui";

// Values likely to change. Same names in every demo, so they can be updated with grep or a script.
// Streets v4 uses the MapTiler Planet v4 tile schema, OpenStreetMap the OpenMapTiles one: the categories work with both.
const MAP_STYLES = {
  "Streets v4": MapStyle.STREETS.DEFAULT,
  OpenStreetMap: MapStyle.OPENSTREETMAP,
  Dataviz: MapStyle.DATAVIZ.DEFAULT,
};
const MAP_STYLE = MAP_STYLES["Streets v4"];

addPerformanceStats();
setupMapTilerApiKey({ config });

const container = document.getElementById("map")!;
const legendElement = document.getElementById("legend")!;

/** Draws the legend of the current style: a row per category, with its swatch, which toggles the category. */
function renderLegend(map: Map) {
  legendElement.replaceChildren(
    ...map.getLegend().map(({ category, name, color, visible }) => {
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = visible;
      checkbox.addEventListener("change", () => {
        map.toggleVisibility(category);
        renderLegend(map);
      });

      const swatch = document.createElement("span");
      swatch.className = "swatch";
      swatch.style.background = color ?? "transparent";

      const label = document.createElement("label");
      label.append(checkbox, swatch, name);
      return label;
    }),
  );
}

async function main() {
  const map = new Map({
    container,
    style: MAP_STYLE,
    hash: true,
    zoom: 13,
    center: [2.3488, 48.8534],
  });

  await map.onReadyAsync();
  renderLegend(map);

  // the visibility and colors are part of the style, so they are reset when the style changes
  map.on("style.load", () => {
    renderLegend(map);
  });

  const params = { style: MAP_STYLE, waterColor: "#1e5aa8" };
  const gui = createGui("Layer categories");

  gui.add(params, "style", MAP_STYLES).onChange((style: typeof MAP_STYLE) => {
    map.setStyle(style);
  });

  gui
    .addColor(params, "waterColor")
    .name("water color")
    .onChange((color: string) => {
      // the fills of the water only: the "line" layers of the rivers have no "fill-color" and are skipped
      map.setPaintProperty({ categories: ["water"] }, "fill-color", color);
      renderLegend(map);
    });

  gui
    .add(
      {
        hideLabels: () => {
          map.setVisibility(false, { types: ["symbol"] });
          renderLegend(map);
        },
      },
      "hideLabels",
    )
    .name("hide all labels");
}

void main();
