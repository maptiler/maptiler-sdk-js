import { getLayerCategoryName, isLayerInCategory, type LayerCategory } from "./categories";
import type { LegendEntry, StyleLayerInfo, StyleLayerType } from "./types";

/**
 * The layer types that can give the color of a legend swatch, most preferred first, with their color paint property.
 */
const SWATCH_PAINT_PROPERTIES: readonly (readonly [StyleLayerType, string])[] = [
  ["fill", "fill-color"],
  ["line", "line-color"],
  ["fill-extrusion", "fill-extrusion-color"],
  ["circle", "circle-color"],
  ["hillshade", "hillshade-shadow-color"],
  ["symbol", "text-color"],
];

/**
 * The source layers that best show a category, most representative first (e.g. wood rather than ice for nature).
 */
const PREFERRED_SOURCE_LAYERS: Partial<Record<LayerCategory, readonly string[]>> = {
  water: ["water"],
  nature: ["wood", "forest", "park", "grass", "landcover", "globallandcover"],
  landuse: ["residential", "landuse"],
  roads: ["road", "transportation"],
  transit: ["railway"],
  boundaries: ["country_border", "boundary"],
};

const COLOR_PREFIXES = ["#", "rgb(", "rgba(", "hsl(", "hsla("];

/**
 * The first color string in a paint property value: the value itself if it is a color,
 * else the first color in an expression (e.g. `interpolate`, `step`, `match`) or in legacy `stops`.
 */
export function findFirstColor(value: unknown): string | null {
  if (typeof value === "string") {
    const lowerCase = value.trim().toLowerCase();
    return COLOR_PREFIXES.some((prefix) => lowerCase.startsWith(prefix)) ? value : null;
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      const color = findFirstColor(item);
      if (color !== null) return color;
    }
    return null;
  }

  if (typeof value === "object" && value !== null) {
    const object = value as Record<string, unknown>;
    const colorInStops = findFirstColor(object.stops);
    if (colorInStops !== null) return colorInStops;

    for (const key of Object.keys(object).sort()) {
      const color = findFirstColor(object[key]);
      if (color !== null) return color;
    }
  }

  return null;
}

/**
 * The layers and color paint properties that can give the swatch color of `category`, best first:
 * by layer type preference, then by how representative the source layer is, then in drawing order.
 */
export function getSwatchCandidates(category: LayerCategory, layers: StyleLayerInfo[]): { layer: StyleLayerInfo; property: string }[] {
  const preferred = PREFERRED_SOURCE_LAYERS[category] ?? [];
  const rank = (layer: StyleLayerInfo) => {
    const index = layer.sourceLayer === undefined ? -1 : preferred.indexOf(layer.sourceLayer);
    return index === -1 ? preferred.length : index;
  };

  return SWATCH_PAINT_PROPERTIES.flatMap(([type, property]) =>
    layers
      .filter((layer) => layer.type === type)
      // a stable sort, so the layers of the same rank stay in drawing order
      .sort((a, b) => rank(a) - rank(b))
      .map((layer) => ({ layer, property })),
  );
}

/**
 * The legend entries of `categories` for the style layers `layers` (in drawing order), skipping the categories with no layer.
 * @param getPaintProperty Reads a paint property of a layer of the style.
 */
export function buildLegend(layers: StyleLayerInfo[], categories: readonly LayerCategory[], getPaintProperty: (layerId: string, name: string) => unknown): LegendEntry[] {
  const entries: LegendEntry[] = [];

  for (const category of categories) {
    const categoryLayers = layers.filter((layer) => isLayerInCategory(layer, category));
    if (categoryLayers.length === 0) continue;

    let color: string | null = null;
    // the next candidate is tried when a layer has no color, e.g. a fill with only a pattern
    for (const { layer, property } of getSwatchCandidates(category, categoryLayers)) {
      color = findFirstColor(getPaintProperty(layer.id, property));
      if (color !== null) break;
    }

    entries.push({
      category,
      name: getLayerCategoryName(category),
      layerIds: categoryLayers.map((layer) => layer.id),
      visible: categoryLayers.some((layer) => layer.visible),
      color,
    });
  }

  return entries;
}
