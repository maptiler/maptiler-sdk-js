import { latest as styleSpec } from "@maplibre/maplibre-gl-style-spec";
import { isLayerInCategory, type LayerCategory } from "./categories";
import type { LayerQuery, StyleLayerInfo, StyleLayerType } from "./types";

/**
 * The query that matches `target`: the query itself, or all the layers of a category.
 */
export function toLayerQuery(target: LayerQuery | LayerCategory): LayerQuery {
  return typeof target === "string" ? { categories: [target] } : target;
}

/**
 * Whether `layer` matches `query`. See {@link LayerQuery}.
 */
export function matchesLayerQuery(layer: StyleLayerInfo, query: LayerQuery): boolean {
  const { ids, idContains, types, sources, sourceLayers, categories } = query;

  if (ids && !ids.includes(layer.id)) return false;
  if (idContains !== undefined && !layer.id.toLowerCase().includes(idContains.toLowerCase())) return false;
  if (types && !types.includes(layer.type)) return false;
  if (sources && (layer.source === undefined || !sources.includes(layer.source))) return false;
  if (sourceLayers && (layer.sourceLayer === undefined || !sourceLayers.includes(layer.sourceLayer))) return false;
  if (categories && !categories.some((category) => isLayerInCategory(layer, category))) return false;

  return true;
}

/**
 * Whether the layers of type `type` have the `kind` property `name`, according to the MapLibre style specification.
 * For example, the `"line"` layers have no `"fill-color"` paint property.
 */
export function layerTypeHasProperty(type: StyleLayerType, kind: "paint" | "layout", name: string): boolean {
  const properties = (styleSpec as unknown as Record<string, Record<string, unknown> | undefined>)[`${kind}_${type}`];
  return properties !== undefined && name in properties;
}
