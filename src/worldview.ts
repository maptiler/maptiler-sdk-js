import { convertFilter, expression } from "@maplibre/maplibre-gl-style-spec";
import type { ExpressionSpecification, FilterSpecification, LayerSpecification } from "maplibre-gl";

/**
 * Worldviews: the borders and names of disputed areas as a country recognizes them.
 *
 * The MapTiler Planet v4 tiles have a `worldview:<code>` attribute on the disputed features of
 * some source layers (labels, sub-borders, disputed country borders), with the value
 * `recognized` or `unrecognized`, and on `country_border_disputed` also `disputed`.
 * A MapTiler style reads the attribute of a single worldview, written in its filters,
 * e.g. `["get", "worldview:ch"]`, and draws every disputed country border as disputed.
 *
 * To switch worldviews, the map rewrites those filters once, after the style loads, to read
 * the attribute of the worldview in the `worldview` global state, and adds the disputed border
 * conditions. Switching worldviews is then a change of the global state.
 *
 * The worldview set isn't checked against the worldviews of the tiles, so a worldview added to the
 * tiles works without an update of the SDK. Each disputed feature has the attribute of every worldview
 * of the tiles, so a feature without the attribute of the worldview set is read with the worldview of
 * the style instead: a worldview the tiles don't have is drawn as the default one.
 */

/**
 * The worldviews in the MapTiler Planet v4 tiles when this version of the SDK was released,
 * as lowercase ISO 3166-1 alpha-2 country codes. A worldview added to the tiles since then works too.
 */
export const WORLDVIEWS = ["ae", "at", "be", "ca", "ch", "cz", "de", "es", "fi", "fr", "gb", "ie", "in", "it", "jp", "kr", "kw", "pl", "us"] as const;

/**
 * A worldview of the MapTiler Planet v4 tiles, see {@link WORLDVIEWS}.
 */
export type WorldviewCode = (typeof WORLDVIEWS)[number];

/**
 * A worldview of the map: one of the worldviews of the tiles, see {@link WORLDVIEWS},
 * or `"default"`, where the labels are those the style was made with
 * and every disputed country border is drawn as disputed.
 *
 * A worldview added to the tiles after this version of the SDK, or a country code from elsewhere,
 * can be set with a cast: `code as Worldview`.
 * A worldview the tiles don't have is drawn as the default one.
 */
export type Worldview = WorldviewCode | "default";

/**
 * The global state property that holds the worldview of the map.
 */
export const WORLDVIEW_STATE_KEY = "worldview";

const WORLDVIEW_CODE_PATTERN = /^[a-z]{2}$/;

/**
 * The worldview code of `value`, in any letter case. Any two-letter code is one:
 * it may be a worldview added to the tiles after {@link WORLDVIEWS}.
 * @returns The lowercase code, `null` for `"default"`, `null` and `undefined`,
 * or `undefined` when `value` isn't a two-letter code.
 */
export function toWorldviewCode(value: unknown): string | null | undefined {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") return undefined;

  const code = value.toLowerCase();
  if (code === "default") return null;
  return WORLDVIEW_CODE_PATTERN.test(code) ? code : undefined;
}

/** The source layer of the disputed country borders. */
export const DISPUTED_BORDER_SOURCE_LAYER = "country_border_disputed";

/** The source layer of the country borders. */
export const COUNTRY_BORDER_SOURCE_LAYER = "country_border";

/** The metadata of a layer added for the recognized borders, with the id of the country border layer it copies. */
export const RECOGNIZED_BORDER_METADATA_KEY = "maptiler:worldview-recognized-border-of";

const WORLDVIEW_ATTRIBUTE_PATTERN = /^worldview:([a-z]{2})$/;

const WORLDVIEW_STATE: ExpressionSpecification = ["global-state", WORLDVIEW_STATE_KEY];

/** Whether a worldview is set: the global state is `null` for the default worldview. */
const IS_WORLDVIEW_SET: ExpressionSpecification = ["to-boolean", WORLDVIEW_STATE];

/** The attribute of the worldview set. While none is, it's `"worldview:"`, which no feature has. */
const SET_WORLDVIEW_ATTRIBUTE: ExpressionSpecification = ["concat", "worldview:", WORLDVIEW_STATE];

/**
 * A disputed country border is drawn as disputed, unless the worldview set recognizes it as
 * a country border or doesn't recognize it at all. With the default worldview, every disputed border is,
 * and so is a border without the attribute of the worldview set, e.g. of a worldview the tiles don't have.
 */
export const DISPUTED_BORDER_CONDITION: ExpressionSpecification = [
  "any",
  ["!", IS_WORLDVIEW_SET],
  ["match", ["get", SET_WORLDVIEW_ATTRIBUTE], ["recognized", "unrecognized"], false, true],
];

/**
 * A disputed country border that the worldview set recognizes is drawn as a country border.
 * With the default worldview, none is.
 */
export const RECOGNIZED_BORDER_CONDITION: ExpressionSpecification = ["all", IS_WORLDVIEW_SET, ["==", ["get", SET_WORLDVIEW_ATTRIBUTE], "recognized"]];

/**
 * The attribute of `code`, the worldview the style was made for. It's built rather than written,
 * so a rewritten filter names no worldview attribute and isn't rewritten again.
 */
function styleWorldviewAttribute(code: string): ExpressionSpecification {
  return ["concat", "worldview:", code];
}

/**
 * `["get", "worldview:<code>"]` or `["has", "worldview:<code>"]` reading the attribute of the worldview set,
 * or that of `code`, the worldview of the style, where a feature doesn't have it: with the default worldview,
 * or a worldview the tiles don't have.
 */
function readWorldviewAttribute(operator: "get" | "has", code: string): ExpressionSpecification {
  const styleAttribute = styleWorldviewAttribute(code);
  return operator === "get" ? ["coalesce", ["get", SET_WORLDVIEW_ATTRIBUTE], ["get", styleAttribute]] : ["any", ["has", SET_WORLDVIEW_ATTRIBUTE], ["has", styleAttribute]];
}

function toExpressionFilter(filter: FilterSpecification): FilterSpecification {
  return expression.isExpressionFilter(filter) ? filter : (convertFilter(filter) as FilterSpecification);
}

/** Whether `value` names the attribute of a worldview, outside of literals. */
function hasWorldviewAttribute(value: unknown): boolean {
  if (typeof value === "string") return WORLDVIEW_ATTRIBUTE_PATTERN.test(value);
  if (!Array.isArray(value) || value[0] === "literal") return false;
  return value.some(hasWorldviewAttribute);
}

function rewriteWorldviewAttributes(value: unknown): unknown {
  if (!Array.isArray(value) || value[0] === "literal") return value;

  const [operator, attribute] = value as unknown[];
  if ((operator === "get" || operator === "has") && value.length === 2 && typeof attribute === "string") {
    const match = WORLDVIEW_ATTRIBUTE_PATTERN.exec(attribute);
    if (match) return readWorldviewAttribute(operator, match[1]);
  }

  return value.map(rewriteWorldviewAttributes);
}

/**
 * `filter` reading the attribute of the worldview in the global state where it reads the attribute
 * of a single worldview, e.g. `["get", "worldview:ch"]`. Where a feature doesn't have the attribute of
 * the worldview set, or none is, it reads the same attribute as before.
 * A filter in the legacy syntax is converted to an expression.
 * @returns The new filter, or `undefined` when `filter` reads no worldview attribute.
 */
export function toWorldviewStateFilter(filter: FilterSpecification | null | undefined): FilterSpecification | undefined {
  if (filter === null || filter === undefined || !hasWorldviewAttribute(filter)) return undefined;
  return rewriteWorldviewAttributes(toExpressionFilter(filter)) as FilterSpecification;
}

/** `filter` with `condition` added. */
export function withCondition(filter: FilterSpecification | null | undefined, condition: ExpressionSpecification): FilterSpecification {
  if (filter === null || filter === undefined) return condition as FilterSpecification;
  return ["all", toExpressionFilter(filter), condition] as FilterSpecification;
}

function contains(filter: unknown, part: unknown): boolean {
  return filter !== null && filter !== undefined && JSON.stringify(filter).includes(JSON.stringify(part));
}

/** Whether `filter` reads a worldview attribute or the worldview global state. */
function readsWorldview(filter: unknown): boolean {
  return hasWorldviewAttribute(filter) || contains(filter, WORLDVIEW_STATE);
}

function isDeepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;

  const aKeys = Object.keys(a).filter((key) => (a as Record<string, unknown>)[key] !== undefined);
  const bKeys = Object.keys(b).filter((key) => (b as Record<string, unknown>)[key] !== undefined);
  if (aKeys.length !== bKeys.length) return false;

  return aKeys.every((key) => isDeepEqual((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]));
}

/** What {@link prepareStyleForWorldviews} needs of a style layer — a MapLibre `StyleLayer` has it all. */
export type WorldviewStyleLayer = {
  id: string;
  type: string;
  sourceLayer?: string;
  /** A `FilterSpecification`, or nothing. */
  filter?: unknown;
  metadata?: unknown;
  serialize(): LayerSpecification;
};

/** The style changes {@link prepareStyleForWorldviews} makes, without going through the SDK map's own overrides. */
export type WorldviewStyleTarget = {
  getLayersOrder(): string[];
  getLayer(id: string): WorldviewStyleLayer | undefined;
  setFilter(id: string, filter: FilterSpecification): void;
  addLayer(layer: LayerSpecification, beforeId?: string): void;
  moveLayer(id: string, beforeId?: string): void;
  removeLayer(id: string): void;
};

/** The id of the country border layer that `layer` was added for, if it was. */
function recognizedBorderParentId(layer: WorldviewStyleLayer): string | undefined {
  const metadata = layer.metadata as Record<string, unknown> | undefined;
  const parentId = metadata?.[RECOGNIZED_BORDER_METADATA_KEY];
  return typeof parentId === "string" ? parentId : undefined;
}

/**
 * The layer that draws the disputed borders recognized by the worldview set like `countryBorder`,
 * a layer of the country borders.
 */
export function recognizedBorderLayer(countryBorder: LayerSpecification): LayerSpecification {
  const metadata = typeof countryBorder.metadata === "object" && countryBorder.metadata !== null ? countryBorder.metadata : {};

  return {
    ...countryBorder,
    id: `${countryBorder.id} (worldview)`,
    "source-layer": DISPUTED_BORDER_SOURCE_LAYER,
    filter: withCondition((countryBorder as { filter?: FilterSpecification }).filter, RECOGNIZED_BORDER_CONDITION),
    metadata: { ...metadata, [RECOGNIZED_BORDER_METADATA_KEY]: countryBorder.id },
  } as LayerSpecification;
}

/**
 * Makes the layers of the style follow the worldview in the global state. Changes only what isn't
 * already done, so it can run after every style change, e.g. on each `styledata`:
 * - the filters that read the attribute of a single worldview read that of the worldview in the global state instead,
 *   see {@link toWorldviewStateFilter};
 * - the layers of the disputed country borders get {@link DISPUTED_BORDER_CONDITION}, except those that already
 *   read a worldview themselves;
 * - while a layer of the disputed country borders has the condition, each line layer of the country borders gets
 *   a copy drawn above it, for the disputed borders that the worldview set recognizes, see {@link recognizedBorderLayer}.
 *   The copy is updated when the country border layer changes, and removed with it.
 *
 * Only the filters are changed: a worldview attribute read in a paint or layout property keeps reading
 * the worldview of the style. Let us know if you need these to change too.
 */
export function prepareStyleForWorldviews(target: WorldviewStyleTarget): void {
  const layers = target
    .getLayersOrder()
    .map((id) => target.getLayer(id))
    .filter((layer): layer is WorldviewStyleLayer => layer !== undefined);

  const addedLayers = layers.filter((layer) => recognizedBorderParentId(layer) !== undefined);
  const styleLayers = layers.filter((layer) => recognizedBorderParentId(layer) === undefined);

  for (const layer of styleLayers) {
    const filter = toWorldviewStateFilter(layer.filter as FilterSpecification | undefined);
    if (filter) target.setFilter(layer.id, filter);
  }

  let hidesRecognizedBorders = false;
  for (const layer of styleLayers.filter((layer) => layer.sourceLayer === DISPUTED_BORDER_SOURCE_LAYER)) {
    if (contains(layer.filter, DISPUTED_BORDER_CONDITION)) {
      hidesRecognizedBorders = true;
    } else if (!readsWorldview(layer.filter)) {
      target.setFilter(layer.id, withCondition(layer.filter as FilterSpecification | undefined, DISPUTED_BORDER_CONDITION));
      hidesRecognizedBorders = true;
    }
    // else the layer reads a worldview itself, e.g. a layer of a style made for a worldview, or one added to the map: it's left as it is
  }

  const countryBorders = hidesRecognizedBorders ? styleLayers.filter((layer) => layer.type === "line" && layer.sourceLayer === COUNTRY_BORDER_SOURCE_LAYER) : [];
  const wanted = new Map(countryBorders.map((layer) => [layer.id, recognizedBorderLayer(layer.serialize())]));

  // the added layers whose country border layer is gone or has changed
  for (const layer of addedLayers) {
    const parentId = recognizedBorderParentId(layer);
    const spec = parentId === undefined ? undefined : wanted.get(parentId);
    if (!spec || spec.id !== layer.id || !isDeepEqual(layer.serialize(), spec)) target.removeLayer(layer.id);
  }

  for (const [parentId, spec] of wanted) {
    const order = target.getLayersOrder();
    const beforeId = order[order.indexOf(parentId) + 1] as string | undefined;

    const existing = target.getLayer(spec.id);
    if (!existing) {
      target.addLayer(spec, beforeId);
    } else if (recognizedBorderParentId(existing) === parentId && beforeId !== spec.id) {
      target.moveLayer(spec.id, beforeId);
    }
    // else a layer of the style already has the id: it's left as it is
  }
}
