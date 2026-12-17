import type { StyleLayerInfo } from "./types";

/**
 * The semantic groups of the style layers, which do not depend on the style in use.
 *
 * Layers are put in a category by their vector tile source layer, not by their id, so a category works in all the
 * MapTiler styles and their variants. The MapTiler styles read two kinds of vector tiles, with different source layers,
 * and both are supported: MapTiler Planet v4 (e.g. Streets, Outdoor, Winter, Base, Topo) and OpenMapTiles
 * (e.g. OpenStreetMap, Dataviz, Backdrop, Aquarelle, Landscape, Ocean, Satellite hybrid).
 *
 * - `water`: oceans, lakes, rivers, streams, dams and their labels.
 * - `nature`: forests, woods, grass, scrub, farmland, sand, ice, parks and protected areas.
 * - `landuse`: residential, commercial, industrial, education, hospital, leisure, military and similar areas.
 * - `roads`: roads, paths, trails, bridges and their labels.
 * - `transit`: railways, subways, ferries and aerial lifts. In the OpenMapTiles tiles, these share the
 *   `transportation` source layer with the roads, so they are in `roads` and `transit` is empty.
 * - `buildings`: building footprints, 3D buildings and house numbers.
 * - `aeroways`: airport areas, runways and taxiways.
 * - `boundaries`: country, state and other administrative boundaries.
 * - `places`: labels of continents, countries, states, cities, towns, villages and islands.
 * - `poi`: points of interest, transit stations and street furniture.
 * - `terrain`: hillshading, contour lines, landforms, peaks and other relief features.
 */
export type LayerCategory = "water" | "nature" | "landuse" | "roads" | "transit" | "buildings" | "aeroways" | "boundaries" | "places" | "poi" | "terrain";

/**
 * All the layer categories, in the order of the default legend.
 */
export const LAYER_CATEGORIES: readonly LayerCategory[] = ["water", "nature", "landuse", "roads", "transit", "buildings", "aeroways", "boundaries", "places", "poi", "terrain"];

type CategoryDefinition = {
  /** English name, for a legend. */
  name: string;
  /** The source layers of the category. */
  sourceLayers: ReadonlySet<string>;
  /** The source layers that start with one of these are in the category too. */
  sourceLayerPrefixes?: readonly string[];
  /** The layers of these types are in the category too. */
  layerTypes?: readonly string[];
  /** The layers whose source id contains one of these (case-insensitive) are in the category too. */
  sourceIdHints?: readonly string[];
};

const CATEGORY_DEFINITIONS: Record<LayerCategory, CategoryDefinition> = {
  water: {
    name: "Water",
    sourceLayers: new Set(["water", "waterway", "water_name", "water_label", "water_centroid", "dam"]),
  },
  nature: {
    name: "Nature",
    sourceLayers: new Set([
      "landcover",
      "globallandcover",
      "park",
      "forest",
      "wood",
      "grass",
      "scrub",
      "vegetation",
      "farmland",
      "sand",
      "ice",
      "tree",
      "protected_area_major_label",
      "protected_area_minor_label",
    ]),
  },
  landuse: {
    name: "Land use",
    sourceLayers: new Set([
      "landuse",
      "residential",
      "commercial",
      "industrial",
      "construction",
      "cemetery",
      "education",
      "hospital",
      "leisure",
      "military",
      "military_label",
      "parking",
      "pedestrian",
      "ski",
    ]),
  },
  roads: {
    name: "Roads",
    sourceLayers: new Set(["transportation", "transportation_name", "road", "road_label", "road_exit", "bridge", "pier", "pathway", "pathway_label", "trail"]),
  },
  transit: {
    name: "Transit",
    sourceLayers: new Set(["railway", "railway_label", "subway", "subway_label", "ferry", "ferry_label", "aerialway", "aerialway_label"]),
  },
  buildings: {
    name: "Buildings",
    sourceLayers: new Set(["building", "housenumber", "building_number"]),
  },
  aeroways: {
    name: "Aeroways",
    sourceLayers: new Set(["aeroway", "aerodrome_label", "aviation", "aviation_line"]),
  },
  boundaries: {
    name: "Boundaries",
    sourceLayers: new Set(["boundary", "country_border", "country_border_disputed", "sub_border"]),
  },
  places: {
    name: "Places",
    sourceLayers: new Set([
      "place",
      "continent_label",
      "country_label",
      "country_disputed_label",
      "state_label",
      "city_label",
      "town_label",
      "place_label",
      "island_label",
      "archipelago_label",
    ]),
  },
  poi: {
    name: "Points of interest",
    sourceLayers: new Set(["poi", "outdoor_poi", "street_furniture"]),
    sourceLayerPrefixes: ["poi_"],
  },
  terrain: {
    name: "Terrain",
    sourceLayers: new Set(["contour", "contour_ft", "contour_line", "landform", "mountain_peak", "peak", "volcano", "saddle", "ridge_label", "cliff", "cliff_label"]),
    layerTypes: ["hillshade"],
    sourceIdHints: ["hillshade"],
  },
};

/**
 * The English name of `category`, e.g. "Land use" for `landuse`.
 */
export function getLayerCategoryName(category: LayerCategory): string {
  return CATEGORY_DEFINITIONS[category].name;
}

/**
 * Whether `value` is one of the layer categories, see {@link LAYER_CATEGORIES}.
 */
export function isLayerCategory(value: unknown): value is LayerCategory {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(CATEGORY_DEFINITIONS, value);
}

/**
 * Whether `layer` is in `category`. Always `false` when `category` is not a layer category.
 */
export function isLayerInCategory(layer: Pick<StyleLayerInfo, "type" | "source" | "sourceLayer">, category: LayerCategory): boolean {
  if (!isLayerCategory(category)) return false;

  const { sourceLayers, sourceLayerPrefixes = [], layerTypes = [], sourceIdHints = [] } = CATEGORY_DEFINITIONS[category];
  const { type, source, sourceLayer } = layer;

  if (sourceLayer !== undefined) {
    if (sourceLayers.has(sourceLayer)) return true;
    if (sourceLayerPrefixes.some((prefix) => sourceLayer.startsWith(prefix))) return true;
  }

  if (layerTypes.includes(type)) return true;

  if (source === undefined) return false;
  const lowerCaseSource = source.toLowerCase();
  return sourceIdHints.some((hint) => lowerCaseSource.includes(hint));
}
