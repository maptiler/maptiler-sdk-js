import type { LayerSpecification } from "maplibre-gl";
import type { LayerCategory } from "./categories";

/**
 * The type of a style layer, e.g. `"fill"`, `"line"` or `"symbol"`, or `"custom"` for a custom layer.
 */
export type StyleLayerType = LayerSpecification["type"] | "custom";

/**
 * A snapshot of a layer of the map style.
 */
export type StyleLayerInfo = {
  /** The id of the layer. */
  id: string;
  /** The type of the layer, e.g. `"fill"`. */
  type: StyleLayerType;
  /** The id of the source the layer reads from, if any. */
  source?: string;
  /** The vector tile source layer the layer reads from (e.g. `"water"`), if any. */
  sourceLayer?: string;
  /** Whether the `visibility` layout property of the layer evaluates to `"visible"`, with the current global state if it is an expression. The zoom range is not taken into account. */
  visible: boolean;
  /** The minimum zoom at which the layer is drawn, if set. */
  minzoom?: number;
  /** The maximum zoom at which the layer is drawn, if set. */
  maxzoom?: number;
};

/**
 * Selects style layers.
 *
 * A layer matches when it matches all the criteria that are set (AND).
 * A layer matches a criterion when it matches one of its values (OR).
 * An empty query matches all the layers.
 *
 * @example
 * ```ts
 * // the line layers of the water
 * const query: LayerQuery = { types: ["line"], categories: ["water"] };
 * ```
 */
export type LayerQuery = {
  /** Layer ids. */
  ids?: string[];
  /** Part of the layer id (case-insensitive). */
  idContains?: string;
  /** Layer types. */
  types?: StyleLayerType[];
  /** Source ids. */
  sources?: string[];
  /** Vector tile source layers, e.g. `"water"` or `"road"`. */
  sourceLayers?: string[];
  /** Layer categories, see {@link LayerCategory}. */
  categories?: LayerCategory[];
};

/**
 * An entry of the legend of the map style: a layer category in the style.
 */
export type LegendEntry = {
  /** The category of the entry. */
  category: LayerCategory;
  /** The English name of the category, e.g. "Land use". */
  name: string;
  /** The ids of the layers of the category, in drawing order. */
  layerIds: string[];
  /** Whether at least one layer of the category is visible. */
  visible: boolean;
  /** A color that represents the category, as written in the style (e.g. `"#aad3df"` or `"hsl(205, 56%, 73%)"`), or `null` if none is found. */
  color: string | null;
};
