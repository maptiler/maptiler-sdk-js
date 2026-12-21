import { latest as styleSpec } from "@maplibre/maplibre-gl-style-spec";
import { isLayerCategory, isLayerInCategory, type LayerCategory } from "./categories";
import type { LayerQuery, StyleLayerInfo, StyleLayerType } from "./types";

/**
 * The criteria of a {@link LayerQuery}, with whether each takes a list of values.
 */
const LAYER_QUERY_KEYS: Record<keyof LayerQuery, "list" | "string"> = {
  ids: "list",
  idContains: "string",
  types: "list",
  sources: "list",
  sourceLayers: "list",
  categories: "list",
};

/**
 * The problems that stop `target` from being used as a layer query or a layer category:
 * an unknown category, an unknown criterion (e.g. `category` in place of `categories`) or a value of the wrong type.
 * A query with problems must match no layer: an unknown criterion that is ignored would match all the layers.
 * @returns The messages that explain the problems, empty when `target` can be used.
 */
export function getLayerQueryErrors(target: unknown): string[] {
  if (typeof target === "string") {
    return isLayerCategory(target) ? [] : [`Unknown layer category "${target}".`];
  }

  if (typeof target !== "object" || target === null || Array.isArray(target)) {
    return ["The layer query must be an object or a layer category."];
  }

  const errors: string[] = [];

  for (const [key, value] of Object.entries(target)) {
    if (value === undefined) continue;

    if (!Object.prototype.hasOwnProperty.call(LAYER_QUERY_KEYS, key)) {
      errors.push(`Unknown layer query criterion "${key}".`);
      continue;
    }

    if (LAYER_QUERY_KEYS[key as keyof LayerQuery] === "string") {
      if (typeof value !== "string") errors.push(`The layer query criterion "${key}" must be a string.`);
      continue;
    }

    if (!Array.isArray(value)) {
      errors.push(`The layer query criterion "${key}" must be an array.`);
      continue;
    }

    if (key === "categories") {
      for (const category of value) {
        if (!isLayerCategory(category)) errors.push(`Unknown layer category "${String(category)}".`);
      }
    }
  }

  return errors;
}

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
