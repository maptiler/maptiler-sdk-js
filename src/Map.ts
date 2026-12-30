import { Map as MapMLGL, AJAXError, LngLat, ScaleControl, FullscreenControl } from "maplibre-gl";
import { Base64 } from "js-base64";
import type {
  StyleSpecification,
  MapOptions as MapOptionsML,
  ControlPosition,
  StyleSwapOptions,
  StyleOptions,
  MapSourceDataEvent,
  MapStyleDataEvent,
  // Tile,
  RequestTransformFunction,
  Source,
  LayerSpecification,
  SourceSpecification,
  CustomLayerInterface,
  FilterSpecification,
  StyleSetterOptions,
  ExpressionSpecification,
  MissingStyleImageResolver,
  SymbolLayerSpecification,
  ProjectionSpecification,
  FlyToOptions,
  EaseToOptions,
  FitBoundsOptions,
  AnimationOptions,
  LngLatBoundsLike,
  LngLatLike,
  AllPaintProperties,
  AllLayoutProperties,
  MapEventType,
  MapLayerEventType,
  MapTerrainEvent,
  Listener,
  Subscription,
  TerrainSpecification,
  CameraOptions,
  MapStyleLoadEvent,
  VectorTileSource,
  Event as EventML,
} from "maplibre-gl";
import type { ReferenceMapStyle, MapStyleVariant } from "@maptiler/client";
import { config, MAPTILER_SESSION_ID, type SdkConfig } from "./config";
import { defaults } from "./constants/defaults";
import { MaptilerLogoControl } from "./controls/MaptilerLogoControl";
import { checkNamePattern, combineTransformRequest, computeLabelsLocalizationMetrics, displayNoWebGlWarning, replaceLanguage, replaceLanguageInExpression } from "./tools";
import { getBrowserLanguage, Language, type LanguageInfo } from "./language";
import { styleToStyle, styleToStyleId } from "./mapstyle";
import { getAdaptiveColorsForStyle, type AdaptiveColorSet } from "./adaptive-colors";
import { MaptilerTerrainControl } from "./controls/MaptilerTerrainControl";
import { MaptilerNavigationControl } from "./controls/MaptilerNavigationControl";
import { defaultMapStyle, geolocation, getLanguageInfoFromFlag, toLanguageInfo } from "@maptiler/client";
import { MaptilerGeolocateControl } from "./controls/MaptilerGeolocateControl";
import { MaptilerExternalControlType, MaptilerExternalControl } from "./controls/MaptilerExternalControl";

import Minimap from "./controls/Minimap";
import type { MinimapOptionsInput } from "./controls/Minimap";
import { CACHE_API_AVAILABLE, registerLocalCacheProtocol } from "./caching";
import { TilePreloader } from "./tile-preloading/TilePreloader";
import type { CameraPosition, PreloadTilesForBoundsOptions, PreloadTilesForCameraPositionsOptions, PreloadTilesOptions, WithTilePreload } from "./tile-preloading/types";
import { MaptilerProjectionControl } from "./controls/MaptilerProjectionControl";
import { Telemetry } from "./Telemetry";
import { CubemapDefinition, CubemapLayer, CubemapLayerConstructorOptions } from "./custom-layers/CubemapLayer";
import { GradientDefinition, RadialGradientLayer, RadialGradientLayerConstructorOptions } from "./custom-layers/RadialGradientLayer";
import { StyleSpecificationWithMetaData } from "./custom-layers/extractCustomLayerStyle";
import { logSDKVersion } from "./utils/logSDKVersion";
import { setDefaultWorkerUrl } from "./utils/defaultWorkerUrl";
import { MapTilerMarkerOptions, Marker, MarkerCollisionOptions, RemoveMarkerOptions, setWorkerCount } from ".";
import { MarkerManager } from "./Marker/MarkerManager";
import { getAllSublayerIds, moveLayerWithSublayers, prepareDataLayersForStyleChange, resolveBeforeId } from "./data-layers/registry";
import { buildLegend, getLayerQueryErrors, isLayerCategory, LAYER_CATEGORIES, layerTypeHasProperty, matchesLayerQuery, toLayerQuery } from "./style-layers";
import type { LayerCategory, LayerQuery, LegendEntry, StyleLayerInfo } from "./style-layers";
import { DataLayer } from "./data-layers/DataLayer";
import { EXPERIMENTAL_TILE_PRELOADING_VERSION } from "./tile-preloading/version";
import { Logger } from "./utils/Logger";
import { prepareStyleForWorldviews, toWorldviewCode, WORLDVIEW_STATE_KEY, WORLDVIEWS, type Worldview } from "./worldview";

const logger = new Logger("Map");

export type LoadWithTerrainEvent = {
  type: "loadWithTerrain";
  target: Map;
  terrain: {
    source: string;
    exaggeration: number;
  };
};

/**
 * Shape of an event fired by the SDK on top of the MapLibre events,
 * with the properties passed to `fire(type, properties)` merged in.
 */
type SDKMapEvent<TType extends string, TProps extends object = object> = EventML<TType> & { target: Map } & TProps;

/**
 * Events fired by the MapTiler SDK `Map` in addition to the MapLibre ones.
 */
export type MaptilerMapEventType = {
  /** Fired once the map style and the SDK controls are ready */
  ready: SDKMapEvent<"ready">;
  /** Fired once the map is loaded and the terrain (if any) is ready */
  loadWithTerrain: LoadWithTerrainEvent;
  /** Fired when the WebGL context is lost unexpectedly (i.e. not after `map.remove()`) */
  webglContextLost: SDKMapEvent<"webglContextLost">;
  terrainAnimationStart: SDKMapEvent<"terrainAnimationStart", { terrain: TerrainSpecification | null }>;
  terrainAnimationStop: SDKMapEvent<"terrainAnimationStop", { terrain: TerrainSpecification | null }>;
  "projection.change": SDKMapEvent<"projection.change", { projection: ProjectionSpecification }>;
  "cubemaplayer:animateindone": SDKMapEvent<"cubemaplayer:animateindone", Partial<CubemapLayer>>;
  "cubemaplayer:animateoutdone": SDKMapEvent<"cubemaplayer:animateoutdone", Partial<CubemapLayer>>;
  "cubemaplayer:onremove": SDKMapEvent<"cubemaplayer:onremove", Partial<CubemapLayer>>;
  "radialgradientlayer:animateindone": SDKMapEvent<"radialgradientlayer:animateindone", Partial<RadialGradientLayer>>;
  "radialgradientlayer:animateoutdone": SDKMapEvent<"radialgradientlayer:animateoutdone", Partial<RadialGradientLayer>>;
  "radialgradientlayer:onremove": SDKMapEvent<"radialgradientlayer:onremove", Partial<RadialGradientLayer>>;
};

/**
 * All the events that can be listened to on a MapTiler SDK `Map`: the MapLibre ones plus the SDK ones.
 * Since MapLibre v6.3, `on`/`once`/`off`/`fire` only accept the keys of `MapEventType`,
 * so the SDK `Map` overrides them to accept its own events as well.
 */
export type MapEventTypeSDK = MapEventType & MaptilerMapEventType;

/**
 * An event as an SDK `Map` listener receives it. MapLibre types its events' target as its
 * own `Map`, which lacks the SDK members, but the target is always the SDK `Map` that fired it.
 *
 * The target is intersected in, rather than remapped over every event, so the SDK `Map`'s
 * `on`/`once`/`off` stay assignable to MapLibre's — the SDK `Map` is passed to MapLibre controls and layers.
 * @example
 * ```ts
 * const onClick = (e: MapEventSDK<"click">) => console.log(e.lngLat, e.target.getSpace());
 * map.on("click", onClick);
 * ```
 */
export type MapEventSDK<T extends keyof MapEventTypeSDK> = MapEventTypeSDK[T] & object & { target: Map };

/** A layer event as an SDK `Map` listener receives it — see {@link MapEventSDK}. */
export type MapLayerEventSDK<T extends keyof MapLayerEventType> = MapLayerEventType[T] & object & { target: Map };

export const GeolocationType: {
  POINT: "POINT";
  COUNTRY: "COUNTRY";
} = {
  POINT: "POINT",
  COUNTRY: "COUNTRY",
} as const;

/**
 * The type of projection, `undefined` means it's decided by the style and if the style does not contain any projection info,
 * if falls back to the default Mercator
 */
export type ProjectionTypes = "mercator" | "globe" | undefined;

/**
 * Default zoom at/above which a `"globe"` projection request switches to flat mercator — see
 * {@link MapOptions.globeMercatorSwitchZoom}.
 */
export const DEFAULT_GLOBE_MERCATOR_SWITCH_ZOOM = 11;

/**
 * The {@link AttributionControl} options object
 */
export interface AttributionControlOptions {
  /**
   * If `true`, the attribution control will always collapse when moving the map.
   * If `false` (default), use expanded attribution control that is always visible.
   * If `"auto"` or `undefined`, use responsive attribution that collapses when the user moves the map on maps less than 640 pixels wide.
   * **Attribution should not be collapsed if it can comfortably fit on the map. `compact` should only be used to modify default attribution when map size makes it impossible to fit default attribution. Always prefer `"auto"` to `true` to show the attribution uncollapsed on large maps.**
   */
  compact?: boolean | "auto";

  /**
   * Attributions to show in addition to any other attributions.
   */
  customAttribution?: string | Array<string>;
}

/**
 * Options to provide to the `Map` constructor
 */
export type MapOptions = Omit<MapOptionsML, "style" | "maplibreLogo" | "attributionControl"> & {
  /**
   * Style of the map. Can be:
   * - a full style URL (possibly with API key)
   * - a shorthand with only the MapTIler style name (eg. `"streets-v4"`)
   * - a longer form with the prefix `"maptiler://"` (eg. `"maptiler://streets-v4"`)
   */
  style?: ReferenceMapStyle | MapStyleVariant | StyleSpecification | string;

  /**
   * Define the language of the map. This can be done directly with a language ISO code (eg. "en"),
   * the ISO code prepended with the OSM flag (eg. "name:en" or even just "name"),
   * or with a built-in shorthand (eg. Language.ENGLISH).
   * Note that this is equivalent to setting the `config.primaryLanguage` and will overwrite it.
   */
  language?: LanguageInfo | string;

  /**
   * The worldview of the map: the borders and names of disputed areas as a country recognizes them,
   * e.g. `"in"` for India. See {@link Map.setWorldview}.
   * If not set, the map is drawn as the style is, and the style isn't modified.
   */
  worldview?: Worldview;

  /**
   * Define the MapTiler Cloud API key to be used. This is strictly equivalent to setting
   * `config.apiKey` and will overwrite it.
   */
  apiKey?: string;

  /**
   * Shows or hides the MapTiler logo in the bottom left corner (only for paid plans).
   * Default is `false` for paid plans.
   *
   * For free plans the MapTiler logo is always visible, and cannot be disabled.
   * @example
   * ```ts
   * mapTilerLogo: false // hides the logo
   * ```
   * @example
   * ```ts
   * mapTilerLogo: true // shows the logo
   * ```
   */
  maptilerLogo?: boolean;

  /**
   * Options for an {@link AttributionControl}.
   */
  attributionControl?: AttributionControlOptions;

  /**
   * Attributions to show in addition to any other attributions in an {@link AttributionControl}.
   */
  customAttribution?: string | Array<string>;

  /**
   * Enables 3D terrain if `true`. (default: `false`)
   */
  terrain?: boolean;

  /**
   * Exaggeration factor of the terrain. (default: `1`, no exaggeration)
   */
  terrainExaggeration?: number;

  /**
   * Show the navigation control. (default: `true`, will hide if `false`)
   */
  navigationControl?: boolean | ControlPosition;

  /**
   * Show the terrain control. (default: `false`, will show if `true`)
   */
  terrainControl?: boolean | ControlPosition;

  /**
   * Show the geolocate control. (default: `true`, will hide if `false`)
   */
  geolocateControl?: boolean | ControlPosition;

  /**
   * Show the scale control. (default: `false`, will show if `true`)
   */
  scaleControl?: boolean | ControlPosition;

  /**
   * Show the full screen control. (default: `false`, will show if `true`)
   */
  fullscreenControl?: boolean | ControlPosition;

  /**
   * Detect custom external controls. (default: `false`, will detect automatically if `true`)
   */
  customControls?: boolean | string;

  /**
   * Display a minimap in a user defined corner of the map. (default: `bottom-left` corner)
   * If set to true, the map will assume it is a minimap and forego the attribution control.
   */
  minimap?: boolean | ControlPosition | MinimapOptionsInput;

  /**
   * attributionControl
   */
  forceNoAttributionControl?: boolean;

  /**
   * Method to position the map at a given geolocation. Only if:
   * - `hash` is `false`
   * - `center` is not provided
   *
   * If the value is `true` of `"POINT"` (given by `GeolocationType.POINT`) then the positionning uses the MapTiler Cloud
   * Geolocation to find the non-GPS location point.
   * The zoom level can be provided in the `Map` constructor with the `zoom` option or will be `13` if not provided.
   *
   * If the value is `"COUNTRY"` (given by `GeolocationType.COUNTRY`) then the map is centered around the bounding box of the country.
   * In this case, the `zoom` option will be ignored.
   *
   * If the value is `false`, no geolocation is performed and the map centering and zooming depends on other options or on
   * the built-in defaults.
   *
   * If this option is non-false and the options `center` is also provided, then `center` prevails.
   *
   * Default: `false`
   */
  geolocate?: (typeof GeolocationType)[keyof typeof GeolocationType] | boolean;

  /**
   * Show the projection control. (default: `false`, will show if `true`)
   */
  projectionControl?: boolean | ControlPosition;

  /**
   * Whether the projection should be "mercator" or "globe".
   * If not provided, the style takes precedence. If provided, overwrite the style.
   */
  projection?: ProjectionTypes;

  /**
   * MapLibre's plain `type: "globe"` already resolves to
   * `["interpolate", ["linear"], ["zoom"], 11, "vertical-perspective", 12, "mercator"]` —
   * vertical-perspective below zoom 11, linearly blended into flat mercator between 11 and 12.
   * That blend is a MapLibre bug for anything that places objects via its per-projection model
   * matrix (marker altitude, `maptiler-3d-js`): the matrix isn't well-defined mid-blend, only
   * once it's settled fully at one end, so objects placed while zooming through 11-12 jump
   * around.
   *
   * Whenever a projection change resolves to `"globe"` (constructor option, `setProjection`, or
   * the {@link MaptilerProjectionControl}), the SDK requests
   * `{ type: ["step", ["zoom"], "vertical-perspective", globeMercatorSwitchZoom, "mercator"] }`
   * instead of the literal string — spherical below this zoom, flat mercator at and above it,
   * snapping instantly at the threshold instead of blending across that zoom band.
   *
   * Set to `false` to request MapLibre's own `"globe"` literally instead, blend bug and all.
   *
   * Default: `11`
   */
  globeMercatorSwitchZoom?: number | false;

  /**
   * Turn on/off spacebox.
   *
   * Default: { color: "#1D29F1" }
   */
  space?: CubemapLayerConstructorOptions | boolean;
  halo?: RadialGradientLayerConstructorOptions | boolean;

  /**
   * Whether to log the SDK version to the console.
   * Default: Unless this is set explicitly to false, the SDK version will be logged to the console.
   */
  logSDKVersion?: boolean;

  /**
   * Whether to enable the experimental tile preloading feature.
   * Default is false.
   * @experimental
   * @remarks
   * **API Key Usage**: Each tile request counts against your MapTiler Cloud API key quota. Use with caution.
   */
  useExperimentalTilePreloading?: boolean;
};

/**
 * Options to provide to the {@link Map.setProjection} method
 */
export interface ProjectionChangeOptions {
  /**
   * Whether the new projection should be persisted for any future style changes.
   *
   * If `true`, the new projection is persisted and is applied after all future style changes.
   * If `false` or not specified, the new projection will be used only until the next style change, when it will get replaced with the first applicable value from this list:
   * - a previously persisted projection
   * - a projection specified in {@link Map} constructor options ({@link MapOptions})
   * - a projection specified in `projection` property of the style itself
   * - the Mercator projection
   */
  persist?: boolean;
}

/**
 * The Map class can be instanciated to display a map in a `<div>`
 */
export class Map extends MapMLGL {
  public readonly telemetry: Telemetry;

  /**
   * Adds a listener for events of a specified type, optionally limited to features in one or more layers.
   * Accepts the MapLibre events as well as the SDK events (see {@link MaptilerMapEventType}).
   */
  override on<T extends keyof MapLayerEventType>(type: T, layerIds: string | string[], listener: (ev: MapLayerEventSDK<T>) => void): Subscription;
  override on<T extends keyof MapEventTypeSDK>(type: T, listener: (ev: MapEventSDK<T>) => void): Subscription;
  override on(type: keyof MapEventTypeSDK, listener: Listener): Subscription;
  override on(type: keyof MapEventTypeSDK, layerIdsOrListener: string | string[] | Listener, listener?: Listener): Subscription {
    // The SDK event names are not part of MapLibre's `MapEventType`, but MapLibre's `Evented` handles any string at runtime
    return (super.on as (...args: unknown[]) => Subscription).call(this, type, layerIdsOrListener, listener);
  }

  /**
   * Adds a listener that will be called only once to a specified event type, optionally limited to features in one or more layers.
   * Accepts the MapLibre events as well as the SDK events (see {@link MaptilerMapEventType}).
   */
  override once<T extends keyof MapLayerEventType>(type: T, layerIds: string | string[], listener: (ev: MapLayerEventSDK<T>) => void): this;
  override once<T extends keyof MapLayerEventType>(type: T, layerIds: string | string[]): Promise<MapLayerEventSDK<T>>;
  override once<T extends keyof MapEventTypeSDK>(type: T, listener: (ev: MapEventSDK<T>) => void): this;
  override once<T extends keyof MapEventTypeSDK>(type: T): Promise<MapEventSDK<T>>;
  override once(type: keyof MapEventTypeSDK, listener?: Listener): this | Promise<any>;
  override once(type: keyof MapEventTypeSDK, layerIdsOrListener?: string | string[] | Listener, listener?: Listener): this | Promise<any> {
    return (super.once as (...args: unknown[]) => this | Promise<any>).call(this, type, layerIdsOrListener, listener);
  }

  /**
   * Removes an event listener previously added with {@link Map.on} or {@link Map.once}.
   * Accepts the MapLibre events as well as the SDK events (see {@link MaptilerMapEventType}).
   */
  override off<T extends keyof MapLayerEventType>(type: T, layerIds: string | string[], listener: (ev: MapLayerEventSDK<T>) => void): this;
  override off<T extends keyof MapEventTypeSDK>(type: T, listener: (ev: MapEventSDK<T>) => void): this;
  override off(type: keyof MapEventTypeSDK, listener: Listener): this;
  override off(type: keyof MapEventTypeSDK, layerIdsOrListener: string | string[] | Listener, listener?: Listener): this {
    return (super.off as (...args: unknown[]) => this).call(this, type, layerIdsOrListener, listener);
  }

  /**
   * Fires an event. Accepts the MapLibre events as well as the SDK events (see {@link MaptilerMapEventType}).
   */
  override fire(event: MapEventTypeSDK[keyof MapEventTypeSDK]): this;
  override fire(type: keyof MapEventTypeSDK, properties?: object): this;
  override fire(typeOrEvent: keyof MapEventTypeSDK | MapEventTypeSDK[keyof MapEventTypeSDK], properties?: object): this {
    return super.fire(typeOrEvent as never, properties);
  }

  private space?: CubemapLayer;
  private halo?: RadialGradientLayer;

  public getSpace(): CubemapLayer | undefined {
    return this.space;
  }

  /**
   * Sets the space for the map.
   * @param {CubemapDefinition} space the `CubemapDefinition` options to set.
   * @remarks This method, at present, ** overwrites ** the current config.
   * If an option is not set it will internally revert to the default option
   * unless explicitly set when calling.
   */
  public setSpace(space: CubemapDefinition | boolean, updateOptions = true) {
    if (updateOptions) {
      this.options.space = space;
    }

    if (space === false) {
      this.space = undefined;
      return;
    }

    if (this.space) {
      void this.space.setCubemap(space);
      if (!this.getLayer(this.space.id)) {
        this.addLayer(this.space, this.getLayersOrder()[0]);
      }
      return;
    }

    this.space = new CubemapLayer(space);

    void this.once("load", () => {
      const firstLayer = this.getLayersOrder()[0];
      if (this.space) {
        this.addLayer(this.space, firstLayer);
      }
    });
  }

  /**
   * Enables the animations for the space layer.
   */
  public enableSpaceAnimations() {
    this.setSpaceAnimationActive(true);
  }

  /**
   * Disables the animations for the space layer.
   */
  public disableSpaceAnimations() {
    this.setSpaceAnimationActive(false);
  }

  /**
   * Enables the animations for the halo layer.
   */
  public enableHaloAnimations() {
    this.setHaloAnimationActive(true);
  }

  /**
   * Disables the animations for the halo layer.
   */
  public disableHaloAnimations() {
    this.setHaloAnimationActive(false);
  }

  /**
   * Sets whether the halo layer should be animated in and out.
   * @param active - Whether the animation should be active.
   */
  public setHaloAnimationActive(active: boolean) {
    if (this.halo) {
      this.halo.setAnimationActive(active);
    } else {
      void this.once("load", () => {
        this.halo?.setAnimationActive(active);
      });
    }
  }

  /**
   * Sets whether the space layer should be animated in and out.
   * @param active - Whether the animation should be active.
   */
  public setSpaceAnimationActive(active: boolean) {
    if (this.space) {
      this.space.setAnimationActive(active);
    } else {
      void this.once("load", () => {
        this.space?.setAnimationActive(active);
      });
    }
  }

  private setSpaceFromStyle({ style }: { style: StyleSpecificationWithMetaData }) {
    // respect options over style specification.
    if (this.options.space !== true && typeof this.options.space !== "undefined") {
      this.setSpace(this.options.space);
      return;
    }

    const space = style.metadata?.maptiler?.space;

    // if it space is falsey in the spec and the options, set space to false, removing it
    if (!this.options.space && !space) {
      this.setSpace(false, false);
      return;
    }

    if (JSON.stringify(this.space?.getConfig()) === JSON.stringify(space)) {
      // because maplibre removes ALL layers when setting a new style, we need to add the space layer back
      // even if it hasn't changed
      if (this.space && !this.getLayer(this.space.id)) {
        const before = this.getLayersOrder()[0];
        this.addLayer(this.space, before);
      }
      return;
    }

    if (this.options.space === true) {
      this.setSpace(space ?? true);
      return;
    }

    if (this.space && this.isGlobeProjection()) {
      if (!this.getLayer(this.space.id)) {
        const before = this.getLayersOrder()[0];
        this.addLayer(this.space, before);
      }

      void this.space.setCubemap(space!);
    }
  }

  private setHaloFromStyle({ style }: { style: StyleSpecificationWithMetaData }) {
    if (this.options.halo === false) {
      return;
    }

    const maptiler = style.metadata?.maptiler;

    if (JSON.stringify(this.halo?.getConfig()) === JSON.stringify(maptiler?.halo)) {
      // because maplibre removes ALL layers when setting a new style, we need to add the halo layer back
      // even if it hasn't changed
      if (this.halo && !this.getLayer(this.halo.id)) {
        const beforeIndex = this.getLayersOrder().indexOf(this.space?.id ?? "") + 1;
        const before = this.getLayersOrder()[beforeIndex];
        this.addLayer(this.halo, before);
      }
      return;
    }

    if (!maptiler?.halo && !this.options.halo) {
      this.setHalo({
        stops: [
          [0, "transparent"],
          [0.01, "transparent"],
        ],
        scale: 1,
      });
      return;
    }

    const updateHalo = () => {
      if (this.halo) {
        if (!this.getLayer(this.halo.id)) {
          const beforeIndex = this.getLayersOrder().indexOf(this.space?.id ?? "") + 1;
          const before = this.getLayersOrder()[beforeIndex];
          this.addLayer(this.halo, before);
        }

        const spec = maptiler?.halo ?? this.options.halo;

        if (spec) {
          void this.halo.setGradient(spec);
        }
      }
    };

    updateHalo();
  }

  private initSpace({ options = this.options, before, spec }: { options?: MapOptions; before: string; spec?: CubemapDefinition }) {
    if (this.space) {
      if (!this.getLayer(this.space.id)) {
        // If the space layer is already initialized but not added to the map, we add it now
        this.addLayer(this.space, before);
      }
      return;
    }

    if (options.space === false) return;

    if (options.space && options.space !== true) {
      this.space = new CubemapLayer(options.space);
      this.addLayer(this.space, before);
      return;
    }

    const spaceOptionsFromStyleSpec = spec;

    if (spaceOptionsFromStyleSpec) {
      this.space = new CubemapLayer(spaceOptionsFromStyleSpec);
      this.addLayer(this.space, before);
      return;
    }

    if (this.options.space === true) {
      this.space = new CubemapLayer(true);
      this.addLayer(this.space, before);
    }
  }

  private initHalo({ options = this.options, before, spec }: { options?: MapOptions; before: string; spec?: GradientDefinition }) {
    if (this.halo && this.getLayer(this.halo.id)) {
      return;
    }

    if (options.halo === false) return;

    const haloOptionsFromStyleSpec = spec;
    if (options.halo && options.halo !== true) {
      this.halo = new RadialGradientLayer(options.halo);
      if (this.getLayer(this.halo.id)) this.removeLayer(this.halo.id);
      this.addLayer(this.halo, before);
      return;
    }

    if (haloOptionsFromStyleSpec) {
      this.halo = new RadialGradientLayer(haloOptionsFromStyleSpec);
      if (this.getLayer(this.halo.id)) this.removeLayer(this.halo.id);
      this.addLayer(this.halo, before);
      return;
    }

    if (this.options.halo === true) {
      this.halo = new RadialGradientLayer(true);
      if (this.getLayer(this.halo.id)) this.removeLayer(this.halo.id);
      this.addLayer(this.halo, before);
      return;
    }
  }

  public getHalo(): RadialGradientLayer | undefined {
    return this.halo;
  }

  public setHalo(halo: GradientDefinition) {
    this.options.halo = halo;
    if (!this.isGlobeProjection()) {
      return;
    }

    if (this.halo) {
      void this.halo.setGradient(halo);
      return;
    }

    this.halo = new RadialGradientLayer(halo);

    void this.once("load", () => {
      const layersOrder = this.getLayersOrder();

      const firstLayer = layersOrder[0];

      const insertBeforeIndex = layersOrder.indexOf(this.space?.id ?? "") + 2;

      const insertBefore = layersOrder[insertBeforeIndex];
      if (this.halo) {
        this.addLayer(this.halo, this.space ? insertBefore : firstLayer);
      }
    });
  }

  private options: MapOptions;
  private tilePreloader?: TilePreloader;
  private isTerrainEnabled = false;
  private terrainExaggeration = 1;
  private primaryLanguage: LanguageInfo;
  private terrainGrowing = false;
  private terrainFlattening = false;
  private minimap?: Minimap;
  private forceLanguageUpdate: boolean;
  private languageAlwaysBeenStyle: boolean;
  private isReady = false;
  private terrainAnimationDuration = 1000;
  private monitoredStyleUrls!: Set<string>;
  private styleInProcess = false;
  private currentStyleId?: string;
  private curentProjection: ProjectionTypes = undefined;
  private originalLabelStyle = new window.Map<string, ExpressionSpecification | string>();
  private isStyleLocalized = false;
  private languageIsUpdated = false;
  /** The worldview set, `null` for the default one. */
  private worldview: string | null = null;
  /** Whether a worldview was ever set: until then, the style isn't modified for worldviews. */
  private worldviewEnabled = false;
  /** The stylesheet the worldview was last applied to, see {@link applyWorldview}. */
  private worldviewStylesheet: unknown = null;

  constructor(options: MapOptions) {
    if (options.logSDKVersion !== false) logSDKVersion();

    // Must happen before `super()`, which starts the MapLibre workers
    setDefaultWorkerUrl();

    displayNoWebGlWarning(options.container);

    if (options.apiKey) {
      config.apiKey = options.apiKey;
    }

    const { style, requiresUrlMonitoring, isFallback } = styleToStyle(options.style);
    if (isFallback && options.style) {
      logger.warn(
        "Invalid style. A style must be a valid URL to a style.json, a JSON string representing a valid StyleSpecification or a valid StyleSpecification object. Fallback to default MapTiler style.",
      );
    }

    if (!config.apiKey) {
      logger.warn("MapTiler Cloud API key is not set. Visit https://maptiler.com and try Cloud for free!");
    }

    const hashPreConstructor = location.hash;

    // default attribution control options
    let attributionControlOptions = {
      compact: false,
    } as AttributionControlOptions;
    if (options.customAttribution) {
      attributionControlOptions.customAttribution = options.customAttribution;
    } else if (options.attributionControl && typeof options.attributionControl === "object") {
      attributionControlOptions = {
        ...attributionControlOptions,
        ...options.attributionControl,
      };
    }
    if (attributionControlOptions.compact === "auto") {
      attributionControlOptions.compact = undefined;
    }

    const superOptions = {
      ...options,
      style,
      maplibreLogo: false,
      transformRequest: combineTransformRequest(options.transformRequest),
      attributionControl: options.forceNoAttributionControl === true ? false : attributionControlOptions,
    } as MapOptionsML;

    // Removing the style option from the super constructor so that we can initialize this.styleInProcess before
    // calling .setStyle(). Otherwise, if a style is provided to the super constructor, the setStyle method is called as
    // a child call of super, meaning instance attributes cannot be initialized yet.
    // The styleInProcess instance attribute is necessary to track if a style has not fall into a CORS error, for which
    // Maplibre DOES NOT throw an AJAXError (hence does not track the URL of the failed http request)
    delete superOptions.style;

    if (options.useExperimentalTilePreloading) {
      setWorkerCount(config.experimental_defaultWorkerCount);
      // we are okay with type coercion here, it's just a message to the console
      // eslint-disable-next-line @typescript-eslint/restrict-template-expressions
      logger.info(`Using ${config.experimental_defaultWorkerCount} workers for experimental tile preloading.`);
    }

    super(superOptions);

    // SDK hook for MapTiler-specific styling (e.g. stacking-context isolation
    // in the SDK stylesheet) without touching MapLibre's own class
    this.getContainer().classList.add("maptiler-map");

    this.options = options;

    this.setStyle(style);

    if (requiresUrlMonitoring) {
      this.monitorStyleUrl(style as string);
    }

    const applyFallbackStyle = () => {
      let warning = "The distant style could not be loaded.";
      // Loading a new style failed. If a style is not already in place,
      // the default one is loaded instead + warning in console
      if (!this.getStyle()) {
        this.setStyle(defaultMapStyle);
        warning += `Loading default MapTiler Cloud style "${defaultMapStyle.getDefaultVariant().getId()}" as a fallback.`;
      } else {
        warning += " Leaving the style as is.";
      }
      logger.warn(warning);
    };

    this.on("style.load", () => {
      this.styleInProcess = false;

      if (options.useExperimentalTilePreloading && !this.tilePreloader) {
        this.tilePreloader = new TilePreloader(this);
        try {
          this.telemetry.registerModule("experimental-tile-preloader", EXPERIMENTAL_TILE_PRELOADING_VERSION);
        } catch {} // do nothing
      }
    });

    // Safeguard for distant styles at non-http 2xx status URLs
    this.on("error", (event) => {
      if (event.error instanceof AJAXError) {
        const err = event.error as AJAXError;
        const url = err.url;
        const cleanUrl = new URL(url);
        cleanUrl.search = "";
        const clearnUrlStr = cleanUrl.href;

        // If the URL is present in the list of monitored style URL,
        // that means this AJAXError was about a style, and we want to fallback to
        // the default style
        if (this.monitoredStyleUrls && this.monitoredStyleUrls.has(clearnUrlStr)) {
          this.monitoredStyleUrls.delete(clearnUrlStr);
          applyFallbackStyle();
        }
        return;
      }

      // CORS error when fetching distant URL are not detected as AJAXError by Maplibre, just as generic error with no url property
      // so we have to find a way to detect them when it comes to failing to load a style.
      if (this.styleInProcess) {
        // If this.styleInProcess is true, it very likely means the style URL has not resolved due to a CORS issue.
        // In such case, we load the default style
        applyFallbackStyle();
        return;
      }
    });

    if (config.caching && !CACHE_API_AVAILABLE) {
      logger.warn("The cache API is only available in secure contexts. More info at https://developer.mozilla.org/en-US/docs/Web/API/Cache");
    }

    if (config.caching && CACHE_API_AVAILABLE) {
      registerLocalCacheProtocol();
    }

    if (typeof options.language === "undefined") {
      this.primaryLanguage = config.primaryLanguage;
    } else {
      const providedlanguage = toLanguageInfo(options.language, Language);
      this.primaryLanguage = providedlanguage ?? config.primaryLanguage;
    }

    this.forceLanguageUpdate = this.primaryLanguage === Language.STYLE || this.primaryLanguage === Language.STYLE_LOCK ? false : true;
    this.languageAlwaysBeenStyle = this.primaryLanguage === Language.STYLE;
    this.terrainExaggeration = options.terrainExaggeration ?? this.terrainExaggeration;

    this.curentProjection = options.projection;

    // Managing the type of projection and persist if not present in style
    this.on("style.load", (_e) => {
      if (this.curentProjection === "mercator") {
        this.setProjection({ type: "mercator" });
      } else if (this.curentProjection === "globe") {
        this.setProjection({ type: "globe" });
      }
    });
    // Map centering and geolocation
    this.once("styledata", async () => {
      // Not using geolocation centering if...

      // the geolcoate option is not provided or is falsy
      if (!options.geolocate) {
        return;
      }

      // ... a center is provided in options
      if (options.center) {
        return;
      }

      // ... the hash option is enabled and a hash is present in the URL
      if (options.hash && !!hashPreConstructor) {
        return;
      }

      // If the geolocation is set to COUNTRY:
      try {
        if (options.geolocate === GeolocationType.COUNTRY) {
          await this.fitToIpBounds();
          return;
        }
      } catch (e) {
        // not raising
        logger.scope("geolocate").warn((e as Error).message);
      }

      // As a fallback, we want to center the map on the visitor. First with IP geolocation...
      let ipLocatedCameraHash: string;
      try {
        await this.centerOnIpPoint(options.zoom);
        ipLocatedCameraHash = this.getCameraHash();
      } catch (e) {
        // not raising
        logger.scope("geolocate").warn((e as Error).message);
      }

      // A more precise localization

      // This more advanced localization is commented out because the easeTo animation
      // triggers an error if the terrain grow is enabled (due to being nable to project the center while moving)

      // Then, the get a more precise location, we rely on the browser location, but only if it was already granted
      // before (we don't want to ask wih a popup at launch time)
      const locationResult = await navigator.permissions.query({
        name: "geolocation",
      });

      if (locationResult.state === "granted") {
        navigator.geolocation.getCurrentPosition(
          // success callback
          (data) => {
            // If the user has already moved since the ip location, then we no longer want to move the center
            if (ipLocatedCameraHash !== this.getCameraHash()) {
              return;
            }

            if (this.terrain) {
              this.easeTo({
                center: [data.coords.longitude, data.coords.latitude],
                zoom: options.zoom || 12,
                duration: 2000,
              });
            } else {
              this.once("terrain", () => {
                this.easeTo({
                  center: [data.coords.longitude, data.coords.latitude],
                  zoom: options.zoom || 12,
                  duration: 2000,
                });
              });
            }
          },

          // error callback
          null,

          // options
          {
            maximumAge: 24 * 3600 * 1000, // a day in millisec
            timeout: 5000, // milliseconds
            enableHighAccuracy: false,
          },
        );
      }
    });

    // If the config includes language changing, we must update the map language
    this.on("styledata", () => {
      this.setPrimaryLanguage(this.primaryLanguage);
    });

    // Once a worldview is set, the style follows it, also after the style changes
    this.on("styledata", () => {
      this.applyWorldview();
    });

    if (options.worldview !== undefined) {
      this.setWorldview(options.worldview);
    }

    // this even is in charge of reaplying the terrain elevation after the
    // style has changed because depending on the src/tgt style,
    // the style logic is not always able to resolve the application of terrain
    this.on("styledata", () => {
      // the styling resolver did no manage to reaply the terrain,
      // so let's reload it
      if (this.getTerrain() === null && this.isTerrainEnabled) {
        this.enableTerrain(this.terrainExaggeration);
      }
    });

    // Update logo and attibution
    // eslint-disable-next-line @typescript-eslint/no-misused-promises
    void this.once("load", async () => {
      let tileJsonContent = { logo: null };

      try {
        const possibleSources = Object.keys(this.style.tileManagers)
          .map((sourceName) => this.getSource(sourceName))
          .filter((s: Source | undefined) => s && "url" in s && typeof s.url === "string" && s.url.includes("tiles.json"));

        const styleUrl = new URL((possibleSources[0] as VectorTileSource).url);

        if (!styleUrl.searchParams.has("key")) {
          styleUrl.searchParams.append("key", config.apiKey);
        }

        const tileJsonRes = await fetch(styleUrl.href);
        tileJsonContent = await tileJsonRes.json();
      } catch (_e) {
        // No tiles.json found (should not happen on maintained styles)
      }

      if (options.customControls) {
        const groupSelector = "[data-maptiler-control-group]";
        const controlSelector = "[data-maptiler-control]";
        const getControlType = (element: HTMLElement) => {
          let type = element.dataset.maptilerControl as MaptilerExternalControlType | "true" | "" | undefined;
          // value of empty data attribute in React is string "true", empty string elsewhere
          if (type === "true" || type === "") type = undefined;
          return type;
        };
        const getPosition = (element: HTMLElement) => element.dataset.maptilerPosition as ControlPosition | undefined;

        let groupElements = [...(this._container.ownerDocument.querySelectorAll(groupSelector) as NodeListOf<HTMLElement>)];
        let controlElements = [...(this._container.ownerDocument.querySelectorAll(controlSelector) as NodeListOf<HTMLElement>)].filter(
          (controlElement) => controlElement.closest(groupSelector) === null,
        );

        if (typeof options.customControls === "string") {
          const limitingSelector = options.customControls;
          groupElements = groupElements.filter((groupElement) => groupElement.matches(limitingSelector) || groupElement.closest(limitingSelector) !== null);
          controlElements = controlElements.filter((controlElement) => controlElement.matches(limitingSelector) || controlElement.closest(limitingSelector) !== null);
        }

        for (const groupElement of groupElements) {
          const control = new MaptilerExternalControl(groupElement);
          this.addControl(control, getPosition(groupElement));

          for (const controlElement of groupElement.querySelectorAll(controlSelector) as NodeListOf<HTMLElement>) {
            control.configureGroupItem(controlElement, getControlType(controlElement));
          }
        }

        for (const controlElement of controlElements) {
          this.addControl(new MaptilerExternalControl(controlElement, getControlType(controlElement)), getPosition(controlElement));
        }

        const setStyleProps = () => {
          const { lng, lat } = this.getCenter();
          this._container.style.setProperty("--maptiler-center-lng", String(lng));
          this._container.style.setProperty("--maptiler-center-lat", String(lat));
          this._container.style.setProperty("--maptiler-zoom", String(this.getZoom()));
          this._container.style.setProperty("--maptiler-bearing", String(this.getBearing()));
          this._container.style.setProperty("--maptiler-pitch", String(this.getPitch()));
          this._container.style.setProperty("--maptiler-roll", String(this.getRoll()));
          this._container.style.setProperty("--maptiler-is-globe-projection", String(this.isGlobeProjection()));
          this._container.style.setProperty("--maptiler-has-terrain", String(this.hasTerrain()));
        };

        setStyleProps();
        this.on("render", setStyleProps);
      }

      // The attribution and logo must show when required
      if (options.forceNoAttributionControl !== true) {
        if ("logo" in tileJsonContent && tileJsonContent.logo) {
          const logoURL: string = tileJsonContent.logo;

          this.addControl(new MaptilerLogoControl({ logoURL }), options.logoPosition);
        } else if (options.maptilerLogo) {
          this.addControl(new MaptilerLogoControl(), options.logoPosition);
        }
      }

      // the other controls at init time but be after
      // (due to the async nature of logo control)

      // By default, no scale control
      if (options.scaleControl) {
        // default position, if not provided, is top left corner
        const position = (options.scaleControl === true || options.scaleControl === undefined ? "bottom-right" : options.scaleControl) as ControlPosition;

        const scaleControl = new ScaleControl({ unit: config.unit });
        this.addControl(scaleControl, position);
        config.on("unit", (unit) => {
          scaleControl.setUnit(unit);
        });
      }

      if (options.navigationControl !== false) {
        // default position, if not provided, is top left corner
        const position = (options.navigationControl === true || options.navigationControl === undefined ? "top-right" : options.navigationControl) as ControlPosition;
        this.addControl(new MaptilerNavigationControl(), position);
      }

      if (options.geolocateControl !== false) {
        // default position, if not provided, is top left corner
        const position = (options.geolocateControl === true || options.geolocateControl === undefined ? "top-right" : options.geolocateControl) as ControlPosition;

        this.addControl(
          // new maplibregl.GeolocateControl({
          new MaptilerGeolocateControl({
            positionOptions: {
              enableHighAccuracy: true,
              maximumAge: 0,
              timeout: 6000 /* 6 sec */,
            },
            fitBoundsOptions: {
              maxZoom: 15,
            },
            trackUserLocation: true,
            showAccuracyCircle: true,
            showUserLocation: true,
          }),
          position,
        );
      }

      if (options.terrainControl) {
        // default position, if not provided, is top left corner
        const position = (options.terrainControl === true || options.terrainControl === undefined ? "top-right" : options.terrainControl) as ControlPosition;
        this.addControl(new MaptilerTerrainControl(), position);
      }

      if (options.projectionControl) {
        // default position, if not provided, is top left corner
        const position = (options.projectionControl === true || options.projectionControl === undefined ? "top-right" : options.projectionControl) as ControlPosition;
        this.addControl(new MaptilerProjectionControl(), position);
      }

      // By default, no fullscreen control
      if (options.fullscreenControl) {
        // default position, if not provided, is top left corner
        const position = (options.fullscreenControl === true || options.fullscreenControl === undefined ? "top-right" : options.fullscreenControl) as ControlPosition;

        this.addControl(new FullscreenControl({}), position);
      }

      this.isReady = true;
      this.fire("ready", { target: this });
    });

    // Creating a custom event: "loadWithTerrain"
    // that fires only once when both:
    // - the map has full ready (corresponds to the the "ready" event)
    // - the terrain has loaded (corresponds to the "terrain" event with terrain beion non-null)
    // This custom event is necessary to wait for when the map is instanciated with `terrain: true`
    // and some animation (flyTo, easeTo) are running from the begining.
    let loadEventTriggered = false;
    let terrainEventTriggered = false;
    let terrainEventData: LoadWithTerrainEvent;

    this.once("ready", () => {
      loadEventTriggered = true;
      if (terrainEventTriggered) {
        this.fire("loadWithTerrain", terrainEventData);
      }
    });

    this.once("style.load", () => {
      const { minimap } = options;
      const minimapWorldview = this.worldviewEnabled ? this.getWorldview() : undefined;
      if (typeof minimap === "object") {
        const {
          zoom,
          center,
          style,
          language,
          apiKey,
          maptilerLogo,
          canvasContextAttributes,
          refreshExpiredTiles,
          maxBounds,
          scrollZoom,
          minZoom,
          maxZoom,
          boxZoom,
          locale,
          fadeDuration,
          crossSourceCollisions,
          clickTolerance,
          bounds,
          fitBoundsOptions,
          pixelRatio,
          validateStyle,
        } = options;

        this.minimap = new Minimap(minimap, {
          zoom,
          center,
          style,
          language,
          apiKey,
          container: "null",
          maptilerLogo,
          canvasContextAttributes,
          refreshExpiredTiles,
          maxBounds,
          scrollZoom,
          minZoom,
          maxZoom,
          boxZoom,
          locale,
          fadeDuration,
          crossSourceCollisions,
          clickTolerance,
          bounds,
          fitBoundsOptions,
          pixelRatio,
          validateStyle,
          worldview: minimapWorldview,
        });
        this.addControl(this.minimap, minimap.position ?? "bottom-left");
      } else if (minimap === true) {
        this.minimap = new Minimap({}, { ...options, worldview: minimapWorldview });
        this.addControl(this.minimap, "bottom-left");
      } else if (minimap !== undefined && minimap !== false) {
        this.minimap = new Minimap({}, { ...options, worldview: minimapWorldview });
        this.addControl(this.minimap, minimap);
      }
    });

    // MapLibre fires the "terrain" event with the terrain specification merged in, but does not type it
    const terrainCallback = (evt: MapTerrainEvent & { terrain?: LoadWithTerrainEvent["terrain"] | null }) => {
      if (!evt.terrain) return;
      terrainEventTriggered = true;
      terrainEventData = {
        type: "loadWithTerrain",
        target: this,
        terrain: evt.terrain,
      };
      this.off("terrain", terrainCallback);

      if (loadEventTriggered) {
        this.fire("loadWithTerrain", terrainEventData as LoadWithTerrainEvent);
      }
    };

    this.on("terrain", terrainCallback);

    // enable 3D terrain if provided in options
    if (options.terrain) {
      this.enableTerrain(options.terrainExaggeration ?? this.terrainExaggeration);
    }

    // Display a message if WebGL context is lost

    this.once("load", () => {
      this.getCanvas().addEventListener("webglcontextlost", (event) => {
        if (this._removed === true) {
          /**
           * https://github.com/maplibre/maplibre-gl-js/blob/main/src/ui/map.ts#L3334
           */
          logger.scope("webglcontextlost").debug("WebGL context lost after map removal. This is harmless.");
          return;
        }

        logger.scope("webglcontextlost").warn("Unexpected loss of WebGL context!");

        this.fire("webglContextLost", event);
      });

      const firstLayer = this.getLayersOrder()[0];
      if (options.space) {
        this.initSpace({ options, before: firstLayer });
      }

      if (options.halo) {
        this.initHalo({ options, before: firstLayer });
      }
    });

    this.telemetry = new Telemetry(this);
  }

  /**
   * Recreates the map instance with the same options.
   * Useful for WebGL context loss.
   */
  public recreate() {
    const cameraOptions: CameraOptions = {
      center: this.getCenter(),
      zoom: this.getZoom(),
      bearing: this.getBearing(),
      pitch: this.getPitch(),
    };

    this.remove();

    Object.assign(this, new Map({ ...this.options }));

    void this.once("load", () => {
      this.jumpTo(cameraOptions);
    });
  }

  /**
   * Set the duration (millisec) of the terrain animation for growing or flattening.
   * Must be positive. (Built-in default: `1000` milliseconds)
   */
  setTerrainAnimationDuration(d: number) {
    this.terrainAnimationDuration = Math.max(d, 0);
  }

  /**
   * Awaits for _this_ Map instance to be "loaded" and returns a Promise to the Map.
   * If _this_ Map instance is already loaded, the Promise is resolved directly,
   * otherwise, it is resolved as a result of the "load" event.
   * @returns
   */
  async onLoadAsync() {
    return new Promise<Map>((resolve) => {
      if (this.loaded()) {
        resolve(this);
        return;
      }

      void this.once("load", () => {
        resolve(this);
      });
    });
  }

  /**
   * Awaits for _this_ Map instance to be "ready" and returns a Promise to the Map.
   * If _this_ Map instance is already ready, the Promise is resolved directly,
   * otherwise, it is resolved as a result of the "ready" event.
   * A map instance is "ready" when all the controls that can be managed by the contructor are
   * dealt with. This happens after the "load" event, due to the asynchronous nature
   * of some built-in controls.
   */
  async onReadyAsync() {
    return new Promise<Map>((resolve) => {
      if (this.isReady) {
        resolve(this);
        return;
      }

      void this.once("ready", () => {
        resolve(this);
      });
    });
  }

  /**
   * Awaits for _this_ Map instance to be "loaded" as well as with terrain being non-null for the first time
   * and returns a Promise to the Map.
   * If _this_ Map instance is already loaded with terrain, the Promise is resolved directly,
   * otherwise, it is resolved as a result of the "loadWithTerrain" event.
   * @returns
   */
  async onLoadWithTerrainAsync() {
    return new Promise<Map>((resolve) => {
      if (this.isReady && this.terrain) {
        resolve(this);
        return;
      }

      void this.once("loadWithTerrain", () => {
        resolve(this);
      });
    });
  }

  private monitorStyleUrl(url: string) {
    // In case this was called before the super constructor could be called.
    if (typeof this.monitoredStyleUrls === "undefined") {
      this.monitoredStyleUrls = new Set<string>();
    }

    // Note: Because of the usage of urlToAbsoluteUrl() the URL of a style is always supposed to be absolute

    // Removing all the URL params to make it easier to later identify in the set
    const cleanUrl = new URL(url);
    cleanUrl.search = "";
    this.monitoredStyleUrls.add(cleanUrl.href);
  }

  /**
   * Update the style of the map.
   * Can be:
   * - a full style URL (possibly with API key)
   * - a shorthand with only the MapTIler style name (eg. `"streets-v4"`)
   * - a longer form with the prefix `"maptiler://"` (eg. `"maptiler://streets-v4"`)
   */
  override setStyle(
    style: null | ReferenceMapStyle | MapStyleVariant | StyleSpecification | StyleSpecificationWithMetaData | string,
    options?: StyleSwapOptions & StyleOptions,
  ): this {
    this.originalLabelStyle.clear();
    this.minimap?.setStyle(style);

    this.forceLanguageUpdate = true;
    void this.once("idle", () => {
      this.forceLanguageUpdate = false;
    });

    const styleInfo = styleToStyle(style);

    if (styleInfo.requiresUrlMonitoring) {
      this.monitorStyleUrl(styleInfo.style as string);
    }

    // If the style is invalid and what is returned is a fallback + the map already has a style,
    // the style remains unchanged.
    if (styleInfo.isFallback) {
      if (this.getStyle()) {
        logger
          .scope("setStyle")
          .warn(
            "Invalid style. A style must be a valid URL to a style.json, a JSON string representing a valid StyleSpecification or a valid StyleSpecification object. Keeping the curent style instead.",
          );
        return this;
      }

      logger
        .scope("setStyle")
        .warn(
          "Invalid style. A style must be a valid URL to a style.json, a JSON string representing a valid StyleSpecification or a valid StyleSpecification object. Fallback to default MapTiler style.",
        );
    }

    // remember the requested style id ("streets-v4-dark") — used by markers
    // to resolve adaptive colours; not recoverable from the parsed stylesheet
    this.currentStyleId = styleToStyleId(styleInfo.isFallback ? null : style);

    this.spaceboxLoadingState.styleLoadedCallbackFired = false;
    this.spaceboxLoadingState.styleLoadCallbackSet = false;

    // because the style must be finished loading and parsed before we can add custom layers
    // we need to check if the terrain has changed, because if it has, we also need to wait
    // for the terrain to load...
    const oldStyle = this.getStyle() as StyleSpecificationWithMetaData;
    const newStyle = styleInfo.style as StyleSpecificationWithMetaData;

    // data layers put themselves back on the new style — this keeps their order among themselves, which their own hints can't
    const cancelDataLayerRestore = prepareDataLayersForStyleChange(this);

    try {
      super.setStyle(styleInfo.style, { ...options, diff: typeof styleInfo.style !== "string" });
      this.styleInProcess = true;
    } catch (e) {
      cancelDataLayerRestore();
      this.styleInProcess = false;
      logger.scope("setStyle").error("Error while setting style:", e);
    }

    const setSpaceAndHaloFromStyle = () => {
      const styleSpec = styleInfo.style as StyleSpecificationWithMetaData;
      if (!styleSpec.projection || styleSpec.projection.type === "mercator") {
        logger.scope("setStyle").warn("Neither space nor halo is supported for mercator projection. Ignoring...");
        return;
      }

      this.setSpaceFromStyle({ style: styleInfo.style as StyleSpecificationWithMetaData });

      this.setHaloFromStyle({ style: styleInfo.style as StyleSpecificationWithMetaData });
    };

    const handleStyleLoad = (e?: MapStyleLoadEvent | MaptilerMapEventType["projection.change"]) => {
      const styleSpec = (e?.target.getStyle() ?? styleInfo.style) as StyleSpecificationWithMetaData;

      if (this.spaceboxLoadingState.styleLoadedCallbackFired) {
        return;
      }

      this.spaceboxLoadingState.styleLoadedCallbackFired = true;
      this.spaceboxLoadingState.styleLoadCallbackSet = false;

      if (typeof styleSpec === "string") {
        return;
      }

      try {
        const targetBeforeLayer = this.getLayersOrder()[0];
        if (this.space) {
          this.setSpaceFromStyle({ style: styleSpec });
        } else {
          this.initSpace({ before: targetBeforeLayer, spec: styleSpec.metadata?.maptiler?.space });
        }

        if (this.halo) {
          this.setHaloFromStyle({ style: styleSpec });
        } else {
          this.initHalo({ before: targetBeforeLayer, spec: styleSpec.metadata?.maptiler?.halo });
        }
      } catch (e) {
        logger.scope("setStyle").error("Error while applying the space and halo of the style:", e);
      }
    };

    // if it's a url or a uuid, it is of no use to us
    if (typeof styleInfo.style === "string" || styleInfo.requiresUrlMonitoring) {
      void this.once("style.load", handleStyleLoad);

      return this;
    }

    // because of the current uncertainty of the style.load event
    // and because we store our space and halo configs in the metadata
    // of the style (which is not monitored in diffing),
    // we have no way of knowing if the style is loaded or not
    // which will fail internally if the style is not loaded correctly
    requestIdleCallback(() => {
      try {
        handleStyleLoad();
      } catch (e) {
        logger.scope("setStyle").error("Error while applying the space and halo of the style:", e);
      }
    });

    if (!this.spaceboxLoadingState.styleLoadCallbackSet) {
      // unfortunately, the style.load event is not always fired correctly when
      // the style is set from an object (generally when projection changes or when metadata changes)
      // so, in this instance, we have to double tap with both style events.
      // an issue has been raised on the maplibre github
      void this.once("style.load", handleStyleLoad);
      void this.once("projection.change", handleStyleLoad);

      this.spaceboxLoadingState.styleLoadCallbackSet = true;
      return this;
    }

    // the type returned from getStyle is incorrect,  it can be null
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    const spaceAndHaloMustAwaitTerrain = oldStyle?.terrain?.source !== newStyle?.terrain?.source || oldStyle?.terrain?.exaggeration !== newStyle?.terrain?.exaggeration;

    if (spaceAndHaloMustAwaitTerrain) {
      void this.once("terrain", setSpaceAndHaloFromStyle);
      return this;
    }

    return this;
  }

  private spaceboxLoadingState = {
    styleLoadCallbackSet: false,
    styleLoadedCallbackFired: false,
  };

  /**
   * Returns the id of the current MapTiler style (e.g. `"streets-v4-dark"`),
   * derived from the value passed to the constructor or `setStyle`.
   * `undefined` when the style is a custom `StyleSpecification` or a URL that
   * doesn't follow the MapTiler Cloud `/maps/<id>/style.json` shape.
   */
  getStyleId(): string | undefined {
    return this.currentStyleId;
  }

  /** Missing-image resolvers added with {@link addMissingStyleImageResolver}, tried in the order added. */
  private readonly missingStyleImageResolvers: MissingStyleImageResolver[] = [];

  /** The resolver set with {@link setMissingStyleImageResolver}, tried after the added ones. */
  private userMissingStyleImageResolver: MissingStyleImageResolver | null = null;

  /**
   * Sets a callback that is invoked when an icon or pattern needed by the style is missing.
   * MapLibre awaits it before the image is treated as missing, so it can load or draw the
   * image and add it with {@link addImage}.
   *
   * The SDK's own layers resolve their images through {@link addMissingStyleImageResolver},
   * which this does not replace: those are tried first, then this one.
   * @param resolver - Callback that resolves missing images, or `null` to remove it.
   */
  override setMissingStyleImageResolver(resolver: MissingStyleImageResolver | null): this {
    this.userMissingStyleImageResolver = resolver;
    this.applyMissingStyleImageResolvers();
    return this;
  }

  /**
   * Adds a missing-image resolver alongside any others, rather than replacing them as
   * {@link setMissingStyleImageResolver} does. Resolvers are tried in the order added, until
   * one has added the image; each should ignore ids it doesn't own.
   * @param resolver - Callback that resolves missing images.
   */
  addMissingStyleImageResolver(resolver: MissingStyleImageResolver): this {
    if (!this.missingStyleImageResolvers.includes(resolver)) {
      this.missingStyleImageResolvers.push(resolver);
      this.applyMissingStyleImageResolvers();
    }
    return this;
  }

  /**
   * Removes a resolver added with {@link addMissingStyleImageResolver}.
   * @param resolver - The resolver to remove.
   */
  removeMissingStyleImageResolver(resolver: MissingStyleImageResolver): this {
    const index = this.missingStyleImageResolvers.indexOf(resolver);
    if (index !== -1) {
      this.missingStyleImageResolvers.splice(index, 1);
      this.applyMissingStyleImageResolvers();
    }
    return this;
  }

  /** Hands MapLibre a single resolver that tries every registered one in turn. */
  private applyMissingStyleImageResolvers(): void {
    const resolvers = [...this.missingStyleImageResolvers];
    if (this.userMissingStyleImageResolver) resolvers.push(this.userMissingStyleImageResolver);

    if (resolvers.length === 0) {
      super.setMissingStyleImageResolver(null);
      return;
    }

    super.setMissingStyleImageResolver(async (id) => {
      for (const resolve of resolvers) {
        // one resolver failing shouldn't stop the others from trying
        try {
          await resolve(id);
        } catch (e) {
          // MapLibre retries unresolved ids on every tile that needs them, so only warn once per id
          logger.scope("missingStyleImageResolver").once(id).warn(`Missing image resolver failed for "${id}":`, e);
        }
        if (this.hasImage(id)) return;
      }
    });
  }

  /**
   * Returns the default (adaptive) colours for the current style, by role
   * (`primary`, `secondary`, `tertiary`, `outline`) — the colours markers
   * fall back to when none are set, and that other UI can use to match them.
   * Resolved from {@link getStyleId}, or the stylesheet's `id` when that's
   * `undefined`; unknown styles resolve to the `base` colours.
   * @returns The current style's colour set. The object is frozen and shared, so spread it to modify a copy.
   * @example
   * ```ts
   * const { primary, secondary } = map.getAdaptiveColorsForCurrentStyle();
   * ```
   */
  getAdaptiveColorsForCurrentStyle(): AdaptiveColorSet {
    return getAdaptiveColorsForStyle(MarkerManager.getMapStyleId(this) ?? "");
  }

  /**
   * Adds a [MapLibre style layer](https://maplibre.org/maplibre-style-spec/layers)
   * to the map's style.
   *
   * A layer defines how data from a specified source will be styled. Read more about layer types
   * and available paint and layout properties in the [MapLibre Style Specification](https://maplibre.org/maplibre-style-spec/layers).
   *
   * @param layer - The layer to add,
   * conforming to either the MapLibre Style Specification's [layer definition](https://maplibre.org/maplibre-style-spec/layers) or,
   * less commonly, the {@link CustomLayerInterface} specification.
   * The MapLibre Style Specification's layer definition is appropriate for most layers.
   *
   * @param beforeId - The ID of an existing layer to insert the new layer before,
   * resulting in the new layer appearing visually beneath the existing layer.
   * If this argument is not specified, the layer will be appended to the end of the layers array
   * and appear visually above all other layers.
   * A data layer's id (`PointLayer`, `HeatmapLayer`, …) places the new layer beneath everything the data layer draws.
   *
   * @returns `this`
   * @throws When `layer` is a data layer that would draw a source on this map with another data layer while either clusters.
   */
  addLayer(
    layer:
      | (LayerSpecification & {
          source?: string | SourceSpecification;
        })
      | CustomLayerInterface,
    beforeId?: string,
  ): this {
    // refused before anything is added — throwing from the layer's onAdd would leave it half added
    if (layer instanceof DataLayer) layer.assertCanBeAddedTo(this);
    this.minimap?.addLayer(layer, beforeId);
    return super.addLayer(layer, resolveBeforeId(this, beforeId, layer.id));
  }

  /**
   * Moves a layer to a different z-position.
   *
   * @param id - The ID of the layer to move.
   * A data layer (`PointLayer`, `HeatmapLayer`, …) moves together with the style layers it draws through, then fires `move`.
   *
   * @param id - The ID of the layer to move.
   * @param beforeId - The ID of an existing layer to insert the new layer before. When viewing the map, the `id` layer will appear beneath the `beforeId` layer. If `beforeId` is omitted, the layer will be appended to the end of the layers array and appear above all other layers on the map. A data layer's id places the layer beneath everything the data layer draws.
   * @returns `this`
   *
   * @example
   * Move a layer with ID 'polygon' before the layer with ID 'country-label'. The `polygon` layer will appear beneath the `country-label` layer on the map.
   * ```ts
   * map.moveLayer('polygon', 'country-label');
   * ```
   */
  moveLayer(id: string, beforeId?: string): this {
    this.minimap?.moveLayer(id, beforeId);
    moveLayerWithSublayers(this, id, beforeId, (layerId, before) => super.moveLayer(layerId, before));
    return this;
  }

  /**
   * Removes the layer with the given ID from the map's style.
   *
   * An {@link ErrorEvent} will be fired if the image parameter is invald.
   *
   * @param id - The ID of the layer to remove
   * @returns `this`
   *
   * @example
   * If a layer with ID 'state-data' exists, remove it.
   * ```ts
   * if (map.getLayer('state-data')) map.removeLayer('state-data');
   * ```
   */
  removeLayer(id: string): this {
    this.minimap?.removeLayer(id);
    return super.removeLayer(id);
  }

  /**
   * Adds a marker to the map, registering it for collision handling and style-aware colours.
   * Plays the marker's `enter` animation, if it has one.
   * @param markerOrMarkerConfig - A `Marker`, or the options to create one from.
   */
  addMarker(markerOrMarkerConfig: Marker | MapTilerMarkerOptions): this {
    const marker = markerOrMarkerConfig instanceof Marker ? markerOrMarkerConfig : new Marker(markerOrMarkerConfig);
    MarkerManager.register(marker, this);
    return this;
  }

  /**
   * Removes a marker from the map, playing its `exit` animation first, if it has one.
   * @param id - Id of the marker to remove.
   * @param options.immediate - Removes the marker straight away, without its `exit` animation.
   */
  removeMarker(id: string, options: RemoveMarkerOptions = {}): this {
    if (options.immediate) {
      MarkerManager.deregisterById(this, id);
    } else {
      this.getMarker(id)?.remove();
    }
    return this;
  }

  /**
   * Adds several markers to the map. See {@link Map.addMarker}.
   * @param markers - `Marker`s, or the options to create them from.
   */
  addMarkers(markers: (Marker | MapTilerMarkerOptions)[]): this {
    markers.forEach((m) => this.addMarker(m));
    return this;
  }

  /**
   * Removes several markers from the map, playing their `exit` animations first, if they have them.
   * @param markerIds - Ids of the markers to remove. Removes every marker when omitted.
   * @param options.immediate - Removes the markers straight away, without their `exit` animations.
   */
  removeMarkers(markerIds?: string[], options: RemoveMarkerOptions = {}): this {
    if (options.immediate) {
      MarkerManager.deregisterAll(this, markerIds);
      return this;
    }
    const markers = markerIds ? markerIds.map((id) => this.getMarker(id)) : this.getMarkers();
    for (const marker of markers) marker?.remove();
    return this;
  }

  /** Returns every marker added to the map. */
  getMarkers(): Marker[] {
    return MarkerManager.getMarkers(this);
  }

  /** Returns the marker with the given id, or `undefined` if it isn't on the map. */
  getMarker(id: string): Marker | undefined {
    return MarkerManager.getMarker(this, id);
  }

  /**
   * Configures marker collision detection for this map.
   * @param options.proximityPadding - Distance in CSS px within which two
   *   markers count as "in proximity". Overlap always uses 0.
   * @param options.accuracy - `high` (default) tests rotated markers with
   *   their actual rotated box; `low` uses the upright box enclosing it,
   *   which is cheaper per pair but over-reports collisions for rotated
   *   markers (it never misses a real one).
   * @param options.behaviour - Default collision behaviour applied to every
   *   marker on this map (`always-show` | `hide-by-priority` |
   *   `minimize-by-priority`). A marker's own `collisionBehaviour` option
   *   overrides it. Defaults to `always-show`.
   * @param options.transitionDuration - Duration in ms of the hide/show/minimize fade. Defaults to `150`.
   * @param options.transitionEasing - CSS easing function for the fade. Defaults to `"ease"`.
   */
  setMarkerCollisionOptions(options: MarkerCollisionOptions): this {
    MarkerManager.setCollisionOptions(this, options);
    return this;
  }

  /**
   * Sets the zoom extent for the specified style layer. The zoom extent includes the
   * [minimum zoom level](https://maplibre.org/maplibre-style-spec/layers/#minzoom)
   * and [maximum zoom level](https://maplibre.org/maplibre-style-spec/layers/#maxzoom))
   * at which the layer will be rendered.
   *
   * Note: For style layers using vector sources, style layers cannot be rendered at zoom levels lower than the
   * minimum zoom level of the _source layer_ because the data does not exist at those zoom levels. If the minimum
   * zoom level of the source layer is higher than the minimum zoom level defined in the style layer, the style
   * layer will not be rendered at all zoom levels in the zoom range.
   */
  setLayerZoomRange(layerId: string, minzoom: number, maxzoom: number): this {
    this.minimap?.setLayerZoomRange(layerId, minzoom, maxzoom);
    return super.setLayerZoomRange(layerId, minzoom, maxzoom);
  }

  /**
   * Sets the filter for the specified style layer.
   *
   * Filters control which features a style layer renders from its source.
   * Any feature for which the filter expression evaluates to `true` will be
   * rendered on the map. Those that are false will be hidden.
   *
   * Use `setFilter` to show a subset of your source data.
   *
   * To clear the filter, pass `null` or `undefined` as the second parameter.
   */
  setFilter(layerId: string, filter?: FilterSpecification | null, options?: StyleSetterOptions): this {
    this.minimap?.setFilter(layerId, filter, options);
    return super.setFilter(layerId, filter, options);
  }

  /**
   * Sets the value of a paint property in the specified style layer.
   *
   * @param layerId - The ID of the layer to set the paint property in.
   * @param name - The name of the paint property to set.
   * @param value - The value of the paint property to set.
   * Must be of a type appropriate for the property, as defined in the [MapLibre Style Specification](https://maplibre.org/maplibre-style-spec/).
   * @param options - Options object.
   * @returns `this`
   * @example
   * ```ts
   * map.setPaintProperty('my-layer', 'fill-color', '#faafee');
   * ```
   */
  setPaintProperty<K extends keyof AllPaintProperties>(layerId: string, name: K, value: AllPaintProperties[K], options?: StyleSetterOptions): this;
  /**
   * Sets the value of a paint property in all the style layers that match a query.
   * The layers whose type does not have the property (e.g. `"line"` layers for `"fill-color"`) are skipped.
   * See {@link getStyleLayers} for the layers that can match.
   *
   * @param query - The layers to set the paint property in, see {@link LayerQuery}.
   * @param name - The name of the paint property to set.
   * @param value - The value of the paint property to set.
   * @param options - Options object.
   * @returns `this`
   * @example
   * ```ts
   * map.setPaintProperty({ categories: ["water"] }, "fill-color", "#0b3d91");
   * ```
   */
  setPaintProperty<K extends keyof AllPaintProperties>(query: LayerQuery, name: K, value: AllPaintProperties[K], options?: StyleSetterOptions): this;
  /**
   * Sets the value of a paint property in one layer by id, or in all the style layers that match a query.
   * See the other overloads.
   */
  setPaintProperty<K extends keyof AllPaintProperties>(target: string | LayerQuery, name: K, value: AllPaintProperties[K], options?: StyleSetterOptions): this;
  setPaintProperty<K extends keyof AllPaintProperties>(target: string | LayerQuery, name: K, value: AllPaintProperties[K], options?: StyleSetterOptions): this {
    if (typeof target !== "string") {
      for (const layer of this.queryStyleLayers(target, "setPaintProperty")) {
        if (layerTypeHasProperty(layer.type, "paint", name)) this.setPaintProperty(layer.id, name, value, options);
      }
      return this;
    }

    this.minimap?.setPaintProperty(target, name, value, options);
    return super.setPaintProperty(target, name, value, options);
  }

  /**
   * Sets the value of a layout property in the specified style layer.
   * Layout properties define how the layer is styled.
   * Layout properties for layers of the same type are documented together.
   * Layers of different types have different layout properties.
   * See the [MapLibre Style Specification](https://maplibre.org/maplibre-style-spec/) for the complete list of layout properties.
   * @param layerId - The ID of the layer to set the layout property in.
   * @param name - The name of the layout property to set.
   * @param value - The value of the layout property to set.
   * Must be of a type appropriate for the property, as defined in the [MapLibre Style Specification](https://maplibre.org/maplibre-style-spec/).
   * @param options - Options object.
   * @returns `this`
   */
  setLayoutProperty<K extends keyof AllLayoutProperties>(layerId: string, name: K, value: AllLayoutProperties[K], options?: StyleSetterOptions): this;
  /**
   * Sets the value of a layout property in all the style layers that match a query.
   * The layers whose type does not have the property (e.g. `"fill"` layers for `"line-cap"`) are skipped.
   * See {@link getStyleLayers} for the layers that can match.
   *
   * @param query - The layers to set the layout property in, see {@link LayerQuery}.
   * @param name - The name of the layout property to set.
   * @param value - The value of the layout property to set.
   * @param options - Options object.
   * @returns `this`
   * @example
   * ```ts
   * map.setLayoutProperty({ categories: ["places"], types: ["symbol"] }, "text-size", 16);
   * ```
   */
  setLayoutProperty<K extends keyof AllLayoutProperties>(query: LayerQuery, name: K, value: AllLayoutProperties[K], options?: StyleSetterOptions): this;
  /**
   * Sets the value of a layout property in one layer by id, or in all the style layers that match a query.
   * See the other overloads.
   */
  setLayoutProperty<K extends keyof AllLayoutProperties>(target: string | LayerQuery, name: K, value: AllLayoutProperties[K], options?: StyleSetterOptions): this;
  setLayoutProperty<K extends keyof AllLayoutProperties>(target: string | LayerQuery, name: K, value: AllLayoutProperties[K], options?: StyleSetterOptions): this {
    if (typeof target !== "string") {
      for (const layer of this.queryStyleLayers(target, "setLayoutProperty")) {
        if (layerTypeHasProperty(layer.type, "layout", name)) this.setLayoutProperty(layer.id, name, value, options);
      }
      return this;
    }

    this.minimap?.setLayoutProperty(target, name, value, options);
    return super.setLayoutProperty(target, name, value, options);
  }

  /**
   * Returns the layers of the map style, in drawing order, that match `query` (all the layers when not set).
   * They include the layers of the MapTiler style, and the layers added with `addLayer()`,
   * but not the layers drawn by data layers (e.g. `PointLayer`), which are managed with the data layer.
   *
   * Each call returns a new snapshot, which does not change with the map.
   *
   * A query with an unknown criterion or category matches no layer, and logs a warning.
   *
   * @param query - The layers to return, see {@link LayerQuery}.
   * @returns The layers, or an empty array if the map has no style yet.
   * @example
   * ```ts
   * // the ids of all the layers that draw roads
   * const roadLayerIds = map.getStyleLayers({ categories: ["roads"] }).map((layer) => layer.id);
   * ```
   */
  getStyleLayers(query?: LayerQuery): StyleLayerInfo[] {
    return this.queryStyleLayers(query, "getStyleLayers");
  }

  /**
   * The style layers that match `target`, see {@link getStyleLayers}.
   * A target with an unknown criterion or category matches no layer, and logs a warning in the scope of `caller`.
   */
  private queryStyleLayers(target: LayerQuery | LayerCategory | undefined, caller: string): StyleLayerInfo[] {
    if (target !== undefined) {
      const errors = getLayerQueryErrors(target);
      if (errors.length > 0) {
        logger.scope(caller).warn(`${errors.join(" ")} No layer matches.`);
        return [];
      }
    }

    // `style` is not set until the map has a style
    if ((this.style as typeof this.style | undefined) === undefined) return [];

    const query = target === undefined ? undefined : toLayerQuery(target);

    const sublayerIds = getAllSublayerIds(this);
    const layers: StyleLayerInfo[] = [];

    for (const id of this.getLayersOrder()) {
      if (sublayerIds.has(id)) continue;

      const layer = this.getLayer(id);
      if (!layer) continue;

      // `isHidden()` with no zoom ignores the zoom range, and evaluates a `visibility` that is a global state expression
      const info: StyleLayerInfo = { id, type: layer.type, visible: !layer.isHidden() };
      // the style layer types say these are always set, but they aren't
      if (typeof (layer.source as string | undefined) === "string") info.source = layer.source;
      if (typeof (layer.sourceLayer as string | undefined) === "string") info.sourceLayer = layer.sourceLayer;
      if (typeof (layer.minzoom as number | undefined) === "number") info.minzoom = layer.minzoom;
      if (typeof (layer.maxzoom as number | undefined) === "number") info.maxzoom = layer.maxzoom;

      if (!query || matchesLayerQuery(info, query)) layers.push(info);
    }

    return layers;
  }

  /**
   * Shows or hides the style layers that match a query, or all the layers of a category.
   * See {@link getStyleLayers} for the layers that can match.
   * The visibility is part of the style, so it is reset when the style changes.
   * It replaces a `visibility` that is a global state expression.
   *
   * @param visible - `true` to show the layers, `false` to hide them.
   * @param target - The layers, see {@link LayerQuery}, or a {@link LayerCategory}.
   * @returns `this`
   * @example
   * ```ts
   * map.setVisibility(false, "poi");
   * map.setVisibility(true, { categories: ["roads"], types: ["symbol"] });
   * ```
   */
  setVisibility(visible: boolean, target: LayerQuery | LayerCategory): this {
    for (const layer of this.queryStyleLayers(target, "setVisibility")) {
      this.setLayoutProperty(layer.id, "visibility", visible ? "visible" : "none");
    }
    return this;
  }

  /**
   * Toggles the style layers that match a query, or all the layers of a category:
   * hides them all if at least one is visible, else shows them all.
   * See {@link getStyleLayers} for the layers that can match.
   * The visibility is part of the style, so it is reset when the style changes.
   * It replaces a `visibility` that is a global state expression.
   *
   * @param target - The layers, see {@link LayerQuery}, or a {@link LayerCategory}.
   * @returns `this`
   * @example
   * ```ts
   * map.toggleVisibility("buildings");
   * ```
   */
  toggleVisibility(target: LayerQuery | LayerCategory): this {
    const layers = this.queryStyleLayers(target, "toggleVisibility");
    const visible = !layers.some((layer) => layer.visible);

    for (const layer of layers) {
      this.setLayoutProperty(layer.id, "visibility", visible ? "visible" : "none");
    }
    return this;
  }

  /**
   * Returns the legend of the map style: an entry for each layer category in the style,
   * with the ids of its layers, whether it is visible and a color that represents it.
   * The categories with no layer in the style are skipped, and so are the unknown categories, with a warning.
   *
   * @param categories - The categories to include, in the order of the entries. Default: all the categories, see {@link LAYER_CATEGORIES}.
   * @returns The entries of the legend.
   * @example
   * ```ts
   * for (const { category, name, color, visible } of map.getLegend()) {
   *   // build a legend item, e.g. with a swatch of `color` that calls `map.toggleVisibility(category)` on click
   * }
   * ```
   */
  getLegend(categories: readonly LayerCategory[] = LAYER_CATEGORIES): LegendEntry[] {
    const unknownCategories = categories.filter((category) => !isLayerCategory(category));
    if (unknownCategories.length > 0) {
      logger.scope("getLegend").warn(`Unknown layer categories ${unknownCategories.map((category) => `"${String(category)}"`).join(", ")}, skipped.`);
    }

    return buildLegend(this.getStyleLayers(), categories.filter(isLayerCategory), (layerId, name) => this.getPaintProperty(layerId, name as keyof AllPaintProperties));
  }

  /**
   * Sets the value of the style's glyphs property.
   *
   * @param glyphsUrl - Glyph URL to set. Must conform to the [MapLibre Style Specification](https://maplibre.org/maplibre-style-spec/glyphs/).
   * @param options - Options object.
   * @returns `this`
   * @example
   * ```ts
   * map.setGlyphs('https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf');
   * ```
   */
  setGlyphs(glyphsUrl: string | null, options?: StyleSetterOptions): this {
    this.minimap?.setGlyphs(glyphsUrl, options);
    return super.setGlyphs(glyphsUrl, options);
  }

  private getStyleLanguage(): LanguageInfo | null {
    if (!this.style || !this.style.stylesheet || !this.style.stylesheet.metadata) return null;
    if (typeof this.style.stylesheet.metadata !== "object") return null;

    if ("maptiler:language" in this.style.stylesheet.metadata && typeof this.style.stylesheet.metadata["maptiler:language"] === "string") {
      return getLanguageInfoFromFlag(this.style.stylesheet.metadata["maptiler:language"]);
    }

    return null;
  }

  /**
   * Define the primary language of the map. Note that not all the languages shorthands provided are available.
   */
  setLanguage(language: LanguageInfo | string): void {
    this.minimap?.map.setLanguage(language);
    this.onStyleReady(() => {
      this.setPrimaryLanguage(language);
    });
  }

  /**
   * Define the primary language of the map. Note that not all the languages shorthands provided are available.
   */

  private setPrimaryLanguage(lang: LanguageInfo | string) {
    const styleLanguage = this.getStyleLanguage();

    // lang could be a string and we want to manipulate a LanguageInfo object instead
    const language = toLanguageInfo(lang, Language);

    if (!language) {
      logger.scope("setLanguage").warn(`The language "${language}" is not supported.`);
      return;
    }

    // If the language is set to `STYLE` (which is the SDK default), but the language defined in
    // the style is `auto`, we need to bypass some verification and modify the languages anyway
    if (!(language.flag === Language.STYLE.flag && styleLanguage && (styleLanguage.flag === Language.AUTO.flag || styleLanguage.flag === Language.VISITOR.flag))) {
      if (language.flag !== Language.STYLE.flag) {
        this.languageAlwaysBeenStyle = false;
      }

      if (this.languageAlwaysBeenStyle) {
        return;
      }

      // No need to change the language
      if (this.primaryLanguage === language && !this.forceLanguageUpdate) {
        return;
      }
    }

    if (this.primaryLanguage.flag === Language.STYLE_LOCK.flag) {
      logger.scope("setLanguage").warn("The language cannot be changed because this map has been instantiated with the STYLE_LOCK language flag.");
      return;
    }

    this.primaryLanguage = language;
    let languageNonStyle = language;

    // STYLE needs to be translated into one of the other language,
    // this is why it's addressed first
    if (language.flag === Language.STYLE.flag) {
      if (!styleLanguage) {
        logger.scope("setLanguage").warn("The style has no default languages or has an invalid one.");
        return;
      }

      languageNonStyle = styleLanguage;
    }

    // may be overwritten below
    let langStr = Language.LOCAL.flag;

    // will be overwritten below
    let languageReplacementExpression: ExpressionSpecification = ["get", langStr];

    if (languageNonStyle.flag === Language.VISITOR.flag) {
      langStr = getBrowserLanguage().flag;
      languageReplacementExpression = [
        "case",
        ["all", ["has", langStr], ["has", Language.LOCAL.flag]],
        [
          "case",
          ["==", ["get", langStr], ["get", Language.LOCAL.flag]],
          ["get", Language.LOCAL.flag],

          ["format", ["get", langStr], { "font-scale": 0.8 }, "\n", ["get", Language.LOCAL.flag], { "font-scale": 1.1 }],
        ],
        ["get", Language.LOCAL.flag],
      ];
    } else if (languageNonStyle.flag === Language.VISITOR_ENGLISH.flag) {
      langStr = Language.ENGLISH.flag;
      languageReplacementExpression = [
        "case",
        ["all", ["has", langStr], ["has", Language.LOCAL.flag]],
        [
          "case",
          ["==", ["get", langStr], ["get", Language.LOCAL.flag]],
          ["get", Language.LOCAL.flag],

          ["format", ["get", langStr], { "font-scale": 0.8 }, "\n", ["get", Language.LOCAL.flag], { "font-scale": 1.1 }],
        ],
        ["get", Language.LOCAL.flag],
      ];
    } else if (languageNonStyle.flag === Language.AUTO.flag) {
      langStr = getBrowserLanguage().flag;
      languageReplacementExpression = ["coalesce", ["get", langStr], ["get", Language.LOCAL.flag]];
    }

    // This is for using the regular names as {name}
    else if (languageNonStyle === Language.LOCAL) {
      langStr = Language.LOCAL.flag;
      languageReplacementExpression = ["get", langStr];
    }

    // This section is for the regular language ISO codes
    else {
      langStr = languageNonStyle.flag;
      languageReplacementExpression = ["coalesce", ["get", langStr], ["get", Language.LOCAL.flag]];
    }

    // The language expression for a name inside a text-field expression (e.g. in a `concat`),
    // where the two-language `format` of the visitor modes isn't valid
    const languageStringExpression: ExpressionSpecification =
      langStr === Language.LOCAL.flag ? ["get", Language.LOCAL.flag] : ["coalesce", ["get", langStr], ["get", Language.LOCAL.flag]];

    const { layers } = this.getStyle();

    // True if it's the first time the language is updated for the current style
    const firstPassOnStyle = this.originalLabelStyle.size === 0;

    // Analisis on all the label layers to check the languages being used
    if (firstPassOnStyle) {
      const labelsLocalizationMetrics = computeLabelsLocalizationMetrics(layers, this);
      this.isStyleLocalized = Object.keys(labelsLocalizationMetrics.localized).length > 0;
    }

    for (const genericLayer of layers) {
      // Only symbol layers can have a layout with text-field
      if (genericLayer.type !== "symbol") {
        continue;
      }

      const layer = genericLayer as SymbolLayerSpecification;
      const source = this.getSource(layer.source);

      // Only a layer that is bound to a valid source is considered for language switching
      if (!source) {
        continue;
      }

      // Only source with a url are considered
      if (!("url" in source && typeof source.url === "string")) {
        continue;
      }

      const sourceURL = new URL(source.url);

      // Only layers managed by MapTiler are considered for language switch
      if (sourceURL.host !== config.apiHost) {
        continue;
      }

      const { id, layout } = layer;

      if (!layout) {
        continue;
      }

      if (!("text-field" in layout)) {
        continue;
      }

      let textFieldLayoutProp: string | ExpressionSpecification;

      // Keeping a copy of the text-field sub-object as it is in the original style
      if (firstPassOnStyle) {
        textFieldLayoutProp = this.getLayoutProperty(id, "text-field") as typeof textFieldLayoutProp;
        this.originalLabelStyle.set(id, textFieldLayoutProp);
      } else {
        textFieldLayoutProp = this.originalLabelStyle.get(id)!;
      }

      // From this point, the value of textFieldLayoutProp is as in the original version of the style
      // and never a modified version

      // Testing the different case where the text-field property should NOT be updated:
      if (typeof textFieldLayoutProp === "string") {
        // When the original style is localized (this.isStyleLocalized is true), we do not modify the {name} because they are
        // very likely to be only fallbacks.
        // When the original style is not localized (this.isStyleLocalized is false), the occurences of "{name}"
        // should be replaced by localized versions with fallback to local language.
        const { contains, exactMatch } = checkNamePattern(textFieldLayoutProp, this.isStyleLocalized);

        // If the current text-fiels does not contain any "{name:xx}" pattern
        if (!contains) continue;

        // In case of an exact match, we replace by an object representation of the label
        if (exactMatch) {
          this.setLayoutProperty(id, "text-field", languageReplacementExpression);
        } else {
          // In case of a non-exact match (such as "foo {name:xx} bar" or "foo {name} bar", depending on localization)
          // we create a "concat" object expresion composed of the original elements with new replacer
          // in-betweem
          const newReplacer = replaceLanguage(textFieldLayoutProp, languageReplacementExpression, this.isStyleLocalized);

          this.setLayoutProperty(id, "text-field", newReplacer);
        }
      }

      // The value of text-field is an object
      else {
        // Only the name lookups are replaced, the rest of the expression (elevations, codes, zoom steps...) is kept
        const localizedTextField = replaceLanguageInExpression(textFieldLayoutProp, languageReplacementExpression, languageStringExpression);
        // Compared with the current value, which can be from a previous language change
        if (JSON.stringify(localizedTextField) !== JSON.stringify(this.getLayoutProperty(id, "text-field"))) {
          this.setLayoutProperty(id, "text-field", localizedTextField);
        }
      }
    }

    this.languageIsUpdated = true;
  }

  /**
   * Get the primary language
   * @returns
   */
  getPrimaryLanguage(): LanguageInfo {
    return this.primaryLanguage;
  }

  /**
   * Sets the worldview of the map: the borders and names of disputed areas as a country recognizes them.
   *
   * With a worldview set, the labels of disputed areas (e.g. seas, regions) are those the country recognizes,
   * the disputed borders it recognizes are drawn as country borders, those it doesn't recognize are hidden,
   * and the others are drawn as disputed.
   * With `"default"`, the labels are those of the style and every disputed border is drawn as disputed.
   *
   * It works with the MapTiler styles on MapTiler Planet v4 tiles (e.g. Streets v4, Outdoor v4), and with the
   * styles made from them. The first time a worldview is set, the filters that read the worldview of the style,
   * e.g. `["get", "worldview:ch"]`, are changed to read the `"worldview"` global state, and a layer is added above
   * each country border line layer, for the disputed borders that the worldview recognizes. This is done again
   * when the style changes. A layer of yours can read the worldview too, with `["global-state", "worldview"]`.
   * Only the filters are changed: a worldview attribute read in a paint or layout property keeps reading
   * the worldview of the style. A style that has a `"worldview"` global state of its own reads it itself,
   * so its layers aren't changed.
   *
   * `map.setGlobalStateProperty("worldview", worldview)` is the same as this method, except with a style that
   * has a `"worldview"` global state of its own, see {@link setGlobalStateProperty}.
   *
   * @param worldview - A worldview of {@link WORLDVIEWS}, e.g. `"in"` for India (the letter case doesn't matter), or `"default"`.
   * Any other two-letter code is set too, as it may be a worldview added to the tiles after this version of the SDK
   * (in TypeScript, with a cast: `code as Worldview`). A worldview the tiles don't have is drawn as the default one.
   * A value that isn't a two-letter code is ignored, with a warning.
   * @returns `this`
   * @example
   * ```ts
   * map.setWorldview("in");
   * ```
   */
  setWorldview(worldview: Worldview): this {
    const code = toWorldviewCode(worldview);
    if (code === undefined) {
      // `worldview` may be any value in JavaScript
      logger.scope("setWorldview").warn(`The worldview ${JSON.stringify(worldview)} is not valid, it must be "default" or a two-letter country code, e.g. "in".`);
      return this;
    }

    if (code !== null && !(WORLDVIEWS as readonly string[]).includes(code)) {
      logger
        .scope("setWorldview")
        .once(code)
        .info(`The worldview "${code}" is not one of the worldviews known to this version of the SDK. If the tiles don't have it, the default worldview is drawn.`);
    }

    this.worldview = code;
    this.worldviewEnabled = true;
    this.minimap?.map.setWorldview((code ?? "default") as Worldview);
    // until the style has loaded, it is applied on "styledata"
    this.applyWorldview(true);
    return this;
  }

  /**
   * The worldview of the map, see {@link setWorldview}. `"default"` until one is set.
   * It can be a worldview that isn't in {@link WORLDVIEWS}, if one was set (see {@link setWorldview}).
   */
  getWorldview(): Worldview {
    return (this.worldview ?? "default") as Worldview;
  }

  /**
   * Sets a property of the global state, read by the `["global-state", name]` expressions of the style.
   * The `"worldview"` property is the worldview of the map: setting it is the same as {@link setWorldview},
   * which also waits for the style to load. Once a style that has a `"worldview"` global state of its own has loaded,
   * though, the property is set as it is, like the other properties, e.g. to `"US"` if the style reads that,
   * and {@link getWorldview} doesn't change.
   *
   * @param propertyName - The name of the property.
   * @param value - The value, or `null` to reset the property to its default value in the style.
   * @returns `this`
   */
  override setGlobalStateProperty(propertyName: string, value: unknown): this {
    if (propertyName === WORLDVIEW_STATE_KEY && !this.getStyleWorldviewState()) {
      return this.setWorldview(value as Worldview);
    }
    return super.setGlobalStateProperty(propertyName, value);
  }

  /** The `"worldview"` global state defined by the style itself, if it has one, once it has loaded. */
  private getStyleWorldviewState() {
    // `style` is not set until the map has a style, `stylesheet` is null while the style loads
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    return (this.style as typeof this.style | undefined)?.stylesheet?.state?.[WORLDVIEW_STATE_KEY];
  }

  /**
   * Makes the style follow the worldview set: see {@link prepareStyleForWorldviews} for the changes to the layers,
   * then sets the `"worldview"` global state. Does nothing until a worldview is set and the style has loaded.
   * A style that has a `"worldview"` global state of its own reads it itself, so its layers are left as they are,
   * and the global state is set only when the style changes, or with `force`, when {@link setWorldview} is called.
   * In between, it may be set to a value of the style with {@link setGlobalStateProperty}.
   */
  private applyWorldview(force = false) {
    // `style` is not set until the map has a style
    if (!this.worldviewEnabled || !(this.style as typeof this.style | undefined)?._loaded) return;

    const stylesheet: unknown = this.style.stylesheet;
    const styleState = this.getStyleWorldviewState();

    if (styleState) {
      // a new stylesheet, loaded or diffed, resets the global state
      if (!force && stylesheet === this.worldviewStylesheet) return;
    } else {
      // the layers are changed through MapLibre's own methods: the minimap, if any, follows its worldview on its own
      prepareStyleForWorldviews({
        getLayersOrder: () => this.getLayersOrder(),
        getLayer: (id) => this.style.getLayer(id),
        setFilter: (id, filter) => super.setFilter(id, filter),
        addLayer: (layer, beforeId) => super.addLayer(layer, resolveBeforeId(this, beforeId, layer.id)),
        moveLayer: (id, beforeId) => super.moveLayer(id, resolveBeforeId(this, beforeId, id)),
        removeLayer: (id) => super.removeLayer(id),
      });
    }
    this.worldviewStylesheet = stylesheet;

    // `null` resets the global state to the default of the style, if it has one
    const current: unknown = this.getGlobalState()[WORLDVIEW_STATE_KEY] ?? null;
    const wanted: unknown = this.worldview ?? styleState?.default ?? null;
    if (current !== wanted) {
      super.setGlobalStateProperty(WORLDVIEW_STATE_KEY, this.worldview);
    }
  }

  /**
   * Get the exaggeration factor applied to the terrain
   * @returns
   */
  getTerrainExaggeration(): number {
    return this.terrainExaggeration;
  }

  /**
   * Know if terrian is enabled or not
   * @returns
   */
  hasTerrain(): boolean {
    return this.isTerrainEnabled;
  }

  private growTerrain(exaggeration: number) {
    // This method assumes the terrain is already built
    if (!this.terrain) {
      return;
    }

    const startTime = performance.now();
    // This is supposedly 0, but it could be something else (e.g. already in the middle of growing, or user defined other)
    const currentExaggeration = this.terrain.exaggeration;
    const deltaExaggeration = exaggeration - currentExaggeration;

    // This is again called in a requestAnimationFrame ~loop, until the terrain has grown enough
    // that it has reached the target
    const updateExaggeration = () => {
      if (!this.terrain) {
        return;
      }

      // If the flattening animation is triggered while the growing animation
      // is running, then the flattening animation is stopped
      if (this.terrainFlattening) {
        return;
      }

      // normalized value in interval [0, 1] of where we are currently in the animation loop
      const positionInLoop = (performance.now() - startTime) / this.terrainAnimationDuration;

      // The animation goes on until we reached 99% of the growing sequence duration
      if (positionInLoop < 0.99) {
        const exaggerationFactor = 1 - (1 - positionInLoop) ** 4;
        const newExaggeration = currentExaggeration + exaggerationFactor * deltaExaggeration;
        this.terrain.exaggeration = newExaggeration;
        requestAnimationFrame(updateExaggeration);
      } else {
        this.terrainGrowing = false;
        this.terrainFlattening = false;
        this.terrain.exaggeration = exaggeration;
        this.fire("terrainAnimationStop", { terrain: this.terrain });
      }

      this.triggerRepaint();
    };

    if (!this.terrainGrowing && !this.terrainFlattening) {
      this.fire("terrainAnimationStart", { terrain: this.terrain });
    }

    this.terrainGrowing = true;
    this.terrainFlattening = false;
    requestAnimationFrame(updateExaggeration);
  }

  /**
   * Enables the 3D terrain visualization
   */
  enableTerrain(exaggeration = this.terrainExaggeration) {
    if (exaggeration < 0) {
      logger.scope("enableTerrain").warn("Terrain exaggeration cannot be negative.");
      return;
    }

    // This function is mapped to a map "data" event. It checks that the terrain
    // tiles are loaded and when so, it starts an animation to make the terrain grow
    const dataEventTerrainGrow = (evt: MapSourceDataEvent | MapStyleDataEvent) => {
      if (!this.terrain) {
        return;
      }

      if (evt.type !== "data" || evt.dataType !== "source" || !("source" in evt)) {
        return;
      }

      if (evt.sourceId !== "maptiler-terrain") {
        return;
      }

      const source = evt.source;

      if (source.type !== "raster-dem") {
        return;
      }

      if (!evt.isSourceLoaded) {
        return;
      }

      // We shut this event off because we want it to happen only once.
      // Yet, we cannot use the "once" method because only the last event of the series
      // has `isSourceLoaded` true
      this.off("data", dataEventTerrainGrow);

      this.growTerrain(exaggeration);
    };

    // This is put into a function so that it can be called regardless
    // of the loading state of _this_ the map instance
    const addTerrain = () => {
      // When style is changed,
      this.isTerrainEnabled = true;
      this.terrainExaggeration = exaggeration;

      // Mapping it to the "data" event so that we can check that the terrain
      // growing starts only when terrain tiles are loaded (to reduce glitching)
      this.on("data", dataEventTerrainGrow);

      this.addSource(defaults.terrainSourceId, {
        type: "raster-dem",
        url: `${config.apiURL}tiles/terrain-rgb-v2/tiles.json`,
      });

      // Setting up the terrain with a 0 exaggeration factor
      // so it loads ~seamlessly and then can grow from there
      this.setTerrain({
        source: defaults.terrainSourceId,
        exaggeration: 0,
      });
    };

    // The terrain has already been loaded,
    // we just update the exaggeration.
    if (this.getTerrain()) {
      this.isTerrainEnabled = true;
      this.growTerrain(exaggeration);
      return;
    }

    if (this.loaded() || this.isTerrainEnabled) {
      addTerrain();
    } else {
      const checkSourceAndAddTerrain = () => {
        if (this.getTerrain() && this.getSource(defaults.terrainSourceId)) {
          return;
        }

        addTerrain();
      };

      // The terrain source can only be added once the style is loaded:
      // - style already loaded (e.g. map busy with a camera animation): on the next render
      // - otherwise: on "style.load", which fires for every style load, unlike "load",
      //   which fires once per map and would never come during a later setStyle.
      // Do not listen to camera events here: MapLibre fires "moveend" on resize,
      // which can happen before the style is loaded and make addSource throw.
      this.once(this.style._loaded ? "render" : "style.load", () => {
        checkSourceAndAddTerrain();
      });
    }
  }

  /**
   * Disable the 3D terrain visualization
   */
  disableTerrain() {
    // It could be disabled already
    if (!this.terrain) {
      return;
    }

    this.isTerrainEnabled = false;

    const startTime = performance.now();
    // This is supposedly 0, but it could be something else (e.g. already in the middle of growing, or user defined other)
    const currentExaggeration = this.terrain.exaggeration;

    // This is again called in a requestAnimationFrame ~loop, until the terrain has grown enough
    // that it has reached the target
    const updateExaggeration = () => {
      if (!this.terrain) {
        return;
      }

      // If the growing animation is triggered while flattening is in progress.
      // We exit the flatening
      if (this.terrainGrowing) {
        return;
      }

      // normalized value in interval [0, 1] of where we are currently in the animation loop
      const positionInLoop = (performance.now() - startTime) / this.terrainAnimationDuration;

      // The animation goes on until we reached 99% of the growing sequence duration
      if (positionInLoop < 0.99) {
        const exaggerationFactor = (1 - positionInLoop) ** 4;
        const newExaggeration = currentExaggeration * exaggerationFactor;
        this.terrain.exaggeration = newExaggeration;
        requestAnimationFrame(updateExaggeration);
      } else {
        this.terrain.exaggeration = 0;
        this.terrainGrowing = false;
        this.terrainFlattening = false;

        // @ts-expect-error - https://github.com/maplibre/maplibre-gl-js/issues/2992
        this.setTerrain();
        if (this.getSource(defaults.terrainSourceId)) {
          this.removeSource(defaults.terrainSourceId);
        }
        this.fire("terrainAnimationStop", { terrain: null });
      }

      this.triggerRepaint();
    };

    if (!this.terrainGrowing && !this.terrainFlattening) {
      this.fire("terrainAnimationStart", { terrain: this.terrain });
    }

    this.terrainGrowing = false;
    this.terrainFlattening = true;
    requestAnimationFrame(updateExaggeration);
  }

  /**
   * Sets the 3D terrain exageration factor.
   * If the terrain was not enabled prior to the call of this method,
   * the method `.enableTerrain()` will be called.
   * If `animate` is `true`, the terrain transformation will be animated in the span of 1 second.
   * If `animate` is `false`, no animated transition to the newly defined exaggeration.
   */
  setTerrainExaggeration(exaggeration: number, animate = true) {
    if (!animate && this.terrain) {
      this.terrainExaggeration = exaggeration;
      this.terrain.exaggeration = exaggeration;
      this.triggerRepaint();
    } else {
      this.enableTerrain(exaggeration);
    }
  }

  /**
   * Perform an action when the style is ready. It could be at the moment of calling this method
   * or later.
   */
  /**
   * Calls `cb` once the style itself has loaded: straight away if it has, else at the first
   * "styledata" after which it has.
   *
   * Not `isStyleLoaded()`, which is also false while any source reloads — as each language
   * change makes the label source do, with a "styledata" only as the reload starts. A call
   * waiting on it in that window was never made, and the map kept the previous language.
   */
  private onStyleReady(cb: () => void) {
    if (this.style?._loaded) {
      cb();
    } else {
      this.once("styledata", () => {
        this.onStyleReady(cb);
      });
    }
  }

  async fitToIpBounds() {
    const ipGeolocateResult = await geolocation.info();
    this.fitBounds(ipGeolocateResult.country_bounds as [number, number, number, number], {
      duration: 0,
      padding: 100,
    });
  }

  async centerOnIpPoint(zoom: number | undefined) {
    const ipGeolocateResult = await geolocation.info();
    this.jumpTo({
      center: [ipGeolocateResult.longitude ?? 0, ipGeolocateResult.latitude ?? 0],
      zoom: zoom || 11,
    });
  }

  getCameraHash() {
    const hashBin = new Float32Array(5);
    const center = this.getCenter();
    hashBin[0] = center.lng;
    hashBin[1] = center.lat;
    hashBin[2] = this.getZoom();
    hashBin[3] = this.getPitch();
    hashBin[4] = this.getBearing();
    return Base64.fromUint8Array(new Uint8Array(hashBin.buffer));
  }

  /**
   * Get the SDK config object.
   * This is convenient to dispatch the SDK configuration to externally built layers
   * that do not directly have access to the SDK configuration but do have access to a Map instance.
   */
  getSdkConfig(): SdkConfig {
    return config;
  }

  /**
   * Get the MapTiler session ID. Convenient to dispatch to externaly built component
   * that do not directly have access to the SDK configuration but do have access to a Map instance.
   * @returns
   */
  getMaptilerSessionId(): string {
    return MAPTILER_SESSION_ID;
  }

  /**
   *  Updates the requestManager's transform request with a new function.
   *
   * @param transformRequest A callback run before the Map makes a request for an external URL. The callback can be used to modify the url, set headers, or set the credentials property for cross-origin requests.
   *    Expected to return an object with a `url` property and optionally `headers` and `credentials` properties
   *
   * @returns {Map} `this`
   *
   *  @example
   *  map.setTransformRequest((url: string, resourceType: string) => {});
   */
  override setTransformRequest(transformRequest: RequestTransformFunction): this {
    super.setTransformRequest(combineTransformRequest(transformRequest));
    return this;
  }

  /**
   * Gets the {@link ProjectionSpecification}.
   * @returns the projection specification.
   * @example
   * ```ts
   * let projection = map.getProjection();
   * ```
   */
  override getProjection(): ProjectionSpecification {
    const projection = this.style.getProjection();
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    if (projection === undefined && this.style.projection) {
      return { type: this.style.projection.name };
    }
    return projection;
  }

  /**
   * Returns whether a globe-family projection is currently configured — `"globe"`,
   * `"vertical-perspective"`, or the `globeMercatorSwitchZoom` step expression this class
   * requests for `"globe"` (see {@link MapOptions.globeMercatorSwitchZoom}). This reflects the
   * configured projection, not the instantaneous rendered state — under the step expression it
   * stays `true` even after zooming past the switch threshold into flat mercator rendering.
   */
  isGlobeProjection(): boolean {
    const projection = this.getProjection();
    // this type is incorrect, `projection` can be undefined

    if (!projection) {
      return false;
    }

    return projection.type !== "mercator";
  }

  /**
   * Sets the projection to one of {@linkcode ProjectionTypes}.
   * @param projection - the projection type to set
   * @param options - configure behaviour of the projection change
   */
  override setProjection(projection: NonNullable<ProjectionTypes>, options?: ProjectionChangeOptions): this;
  /**
   * Sets the projection to one of {@linkcode ProjectionTypes}.
   * @param projection - the projection type to set, wrapped in {@link ProjectionSpecification}
   * @param options - configure behaviour of the projection change
   */
  override setProjection(projection: { type: NonNullable<ProjectionTypes> }, options?: ProjectionChangeOptions): this;
  /**
   * Sets the projection to a {@linkcode ProjectionSpecification}.
   * @param projection - the projection specification to set
   */
  override setProjection(projection: ProjectionSpecification): this;
  override setProjection(projection: NonNullable<ProjectionTypes> | ProjectionSpecification, options?: ProjectionChangeOptions) {
    if (typeof projection === "string") projection = { type: projection };

    if ((projection.type === "mercator" || projection.type === "globe") && options?.persist) {
      this.curentProjection = projection.type;
    }

    // See MapOptions.globeMercatorSwitchZoom's doc comment for why a bare "globe" request gets
    // rewritten into a zoom-stepped one instead of being passed through literally.
    if (projection.type === "globe" && this.options.globeMercatorSwitchZoom !== false) {
      const switchZoom = this.options.globeMercatorSwitchZoom ?? DEFAULT_GLOBE_MERCATOR_SWITCH_ZOOM;
      projection = { type: ["step", ["zoom"], "vertical-perspective", switchZoom, "mercator"] as unknown as NonNullable<ProjectionTypes> };
    }

    this.fire("projection.change", { target: this, projection });
    return super.setProjection(projection);
  }

  /**
   * Forget the persisted projection - from both constructor option and result of any `map.setProjection(..., { persist: true })` calls.
   */
  forgetPersistedProjection() {
    this.curentProjection = undefined;
    return this;
  }

  /**
   * Returns `true` is the language was ever updated, meaning changed
   * from what is delivered in the style.
   * Returns `false` if language in use is the language from the style
   * and has never been changed.
   */
  isLanguageUpdated(): boolean {
    return this.languageIsUpdated;
  }

  // ─── Tile Preloading ─────────────────────────────────────────────────────────

  /**
   * Preloads all tiles within a geographic bounds across a range of zoom levels,
   * storing them in the SDK tile cache so subsequent renders are served instantly.
   *
   * @remarks
   * **API Key Usage**: This method issues one tile request per tile per active source.
   * Tile count grows exponentially with zoom level — a wide zoom range over a large
   * area can trigger thousands of requests, each counting against your MapTiler Cloud
   * API key quota. Use narrow zoom ranges and small bounds wherever possible, and
   * monitor consumption via the `onProgress` callback.
   * @experimental
   * @param {PreloadTilesForBoundsOptions} options - The options for the preload.
   * @returns A promise that resolves when the preload is complete.
   * @example
   * ```ts
   * await map.experimental_preloadTilesForBounds({
   *   bounds: map.getBounds(),
   *   minZoom: 8,
   *   maxZoom: 12,
   * });
   * ```
   */
  async experimental_preloadTilesForBounds(options: PreloadTilesForBoundsOptions): Promise<void> {
    if (!this.options.useExperimentalTilePreloading) return;
    await this.tilePreloader?.preloadForBounds(options);
  }

  /**
   * Preloads tiles visible from each of the given camera positions, storing them
   * in the SDK tile cache so renders at those viewpoints are served instantly.
   *
   * Use this method before a planned `flyTo` or `panTo` to ensure tiles along
   * the path are ready when the animation reaches them.
   * @experimental
   * @param {PreloadTilesForCameraPositionsOptions} options - The options for the preload.
   * @returns A promise that resolves when the preload is complete.
   * @remarks
   * **API Key Usage**: Each position triggers one request per visible tile per
   * active source. More positions at higher zoom levels significantly increase
   * API usage, each request counting against your MapTiler Cloud API key quota.
   *
   * @example
   * ```ts
   * await map.preloadTilesForCameraPositions({
   *   positions: [
   *     { lng: -74.006, lat: 40.7128, zoom: 12 },
   *     { lng: -73.935, lat: 40.730,  zoom: 14 },
   *   ],
   *   onProgress: (done, total, tileID) => console.log(tileID),
   * });
   * ```
   */
  async experimental_preloadTilesForCameraPositions(options: PreloadTilesForCameraPositionsOptions): Promise<void> {
    if (!this.options.useExperimentalTilePreloading) return;
    await this.tilePreloader?.preloadForCameraPositions(options);
  }

  /**
   * Preloads a specific set of tiles identified by their `"z/x/y"` tile IDs,
   * storing them in the SDK tile cache.
   *
   * @experimental
   * @param {PreloadTilesOptions} options - The options for the preload.
   * @returns A promise that resolves when the preload is complete.
   * @remarks
   * **API Key Usage**: Each tile ID results in one request per active source,
   * counting against your MapTiler Cloud API key quota.
   *
   * @example
   * ```ts
   * await map.preloadTiles({
   *   tileIDs: ["12/1205/1540", "12/1206/1540"],
   *   onError: (err) => console.error(err),
   * });
   * ```
   */
  async experimental_preloadTiles(options: PreloadTilesOptions): Promise<void> {
    if (!this.options.useExperimentalTilePreloading) return;
    await this.tilePreloader?.preloadByTileIDs(options);
  }

  // ─── Camera method overrides with optional tile preloading ───────────────────

  /**
   * Changes any combination of center, zoom, bearing, and pitch, animating the
   * transition along a curve that evokes flight. The animation seamlessly incorporates
   * zooming and panning to help the user maintain her bearings even after traversing
   * a great distance.
   *
   * If `options.experimental_preload` is provided, tiles along the flight path are fetched and
   * cached before the animation begins so they are ready when rendered.
   *
   * @remarks
   * **API Key Usage**: When `experimental_preload` is set, tile requests are issued for positions
   * sampled along the flight path. These count against your MapTiler Cloud API key quota.
   */
  override flyTo(options: WithTilePreload<FlyToOptions>, eventData?: object): this {
    const { experimental_preload: preload, ...flyOptions } = options;

    if (preload) {
      this.tilePreloader?.abortAll();
      const end = this.resolveCameraPosition(flyOptions);
      // attempting to prefetch the tiles for all tiles along the flyTo path spams the network
      // and workers, so we just prefetch the tiles for the destination position instead
      void this.tilePreloader?.preloadForCameraPositions({ positions: [end], ...preload }).then(() => super.flyTo(flyOptions, eventData));
      return this;
    }

    return super.flyTo(flyOptions, eventData);
  }

  /**
   * Pans the map to the specified location with an animated transition.
   *
   * If `options.experimental_preload` is provided, tiles along the pan path are fetched and
   * cached before the animation begins.
   *
   * @remarks
   * **API Key Usage**: When `experimental_preload` is set, tile requests are issued for positions
   * sampled along the pan path. These count against your MapTiler Cloud API key quota.
   */
  override panTo(lnglat: LngLatLike, options?: WithTilePreload<AnimationOptions & { pitch?: number }>, eventData?: object): this {
    const { experimental_preload: preload, ...panOptions } = options ?? {};

    if (preload && this.options.useExperimentalTilePreloading) {
      this.tilePreloader?.abortAll();
      const lngLatObj = LngLat.convert(lnglat);
      const start = this.currentCameraPosition();
      const end: CameraPosition = { lng: lngLatObj.lng, lat: lngLatObj.lat, zoom: start.zoom, pitch: start.pitch, bearing: start.bearing };
      const superPanTo = super.panTo.bind(this);
      void this.tilePreloader?.preloadForLinearPath({ start, end, ...preload }).then(() => superPanTo(lnglat, panOptions, eventData));
      return this;
    }

    return super.panTo(lnglat, panOptions, eventData);
  }

  /**
   * Changes any combination of center, zoom, bearing, pitch, and roll, with an
   * animated transition between old and new values.
   *
   * If `options.experimental_preload` is provided, tiles along the ease path are fetched and
   * cached before the animation begins.
   *
   * @remarks
   * **API Key Usage**: When `experimental_preload` is set, tile requests are issued for positions
   * sampled along the ease path. These count against your MapTiler Cloud API key quota.
   */
  override easeTo(options: WithTilePreload<EaseToOptions>, eventData?: object): this {
    const { experimental_preload: preload, ...easeOptions } = options;

    if (preload && this.options.useExperimentalTilePreloading) {
      this.tilePreloader?.abortAll();
      const start = this.currentCameraPosition();
      const end = this.resolveCameraPosition(easeOptions);
      const superEaseTo = super.easeTo.bind(this);
      void this.tilePreloader?.preloadForLinearPath({ start, end, ...preload }).then(() => superEaseTo(easeOptions, eventData));
      return this;
    }

    return super.easeTo(easeOptions, eventData);
  }

  /**
   * Pans and zooms the map to contain its visible area within the specified
   * geographical bounds. This function will also reset the map's bearing to 0
   * if options.bearing is not specified.
   *
   * If `options.experimental_preload` is provided, tiles for the target view are fetched and
   * cached before the animation begins.
   *
   * @remarks
   * **API Key Usage**: When `experimental_preload` is set, tile requests are issued for the
   * destination viewport. These count against your MapTiler Cloud API key quota.
   */
  override fitBounds(bounds: LngLatBoundsLike, options?: WithTilePreload<FitBoundsOptions>, eventData?: object): this {
    const { experimental_preload: preload, ...fitOptions } = options ?? {};

    if (preload && this.options.useExperimentalTilePreloading) {
      this.tilePreloader?.abortAll();
      const cameraForBounds = this.cameraForBounds(bounds, fitOptions);
      if (cameraForBounds?.center) {
        const start = this.currentCameraPosition();
        const center = LngLat.convert(cameraForBounds.center);
        const end: CameraPosition = {
          lng: center.lng,
          lat: center.lat,
          zoom: cameraForBounds.zoom ?? start.zoom,
          pitch: start.pitch,
          bearing: cameraForBounds.bearing ?? start.bearing,
        };
        const superFitBounds = super.fitBounds.bind(this);
        void this.tilePreloader?.preloadForLinearPath({ start, end, ...preload }).then(() => superFitBounds(bounds, fitOptions, eventData));
        return this;
      }
    }

    return super.fitBounds(bounds, fitOptions, eventData);
  }

  /**
   * Zooms the map to the specified zoom level, with an animated transition.
   *
   * If `options.experimental_preload` is provided, tiles for the target zoom level are fetched
   * and cached before the animation begins.
   *
   * @remarks
   * **API Key Usage**: When `experimental_preload` is set, tile requests are issued for the
   * target zoom. These count against your MapTiler Cloud API key quota.
   */
  override zoomTo(zoom: number, options?: WithTilePreload<AnimationOptions> | null, eventData?: object): this {
    const { experimental_preload: preload, ...zoomOptions } = options ?? {};

    if (preload && this.options.useExperimentalTilePreloading) {
      this.tilePreloader?.abortAll();
      const start = this.currentCameraPosition();
      const end: CameraPosition = { ...start, zoom };
      const superZoomTo = super.zoomTo.bind(this);
      void this.tilePreloader?.preloadForLinearPath({ start, end, ...preload }).then(() => superZoomTo(zoom, zoomOptions, eventData));
      return this;
    }

    return super.zoomTo(zoom, zoomOptions, eventData);
  }

  /**
   * Returns the map's current camera state as a {@link CameraPosition}.
   */
  private currentCameraPosition(): CameraPosition {
    const center = this.getCenter();
    return {
      lng: center.lng,
      lat: center.lat,
      zoom: this.getZoom(),
      pitch: this.getPitch(),
      bearing: this.getBearing(),
    };
  }

  /**
   * Resolves camera method options into a {@link CameraPosition}, filling in
   * current map state for any properties not specified in the options.
   */
  private resolveCameraPosition(options: { center?: LngLatLike; zoom?: number; pitch?: number; bearing?: number }): CameraPosition {
    const current = this.currentCameraPosition();
    let lng = current.lng;
    let lat = current.lat;

    if (options.center) {
      const lngLat = LngLat.convert(options.center);
      lng = lngLat.lng;
      lat = lngLat.lat;
    }

    return {
      lng,
      lat,
      zoom: options.zoom ?? current.zoom,
      pitch: options.pitch ?? current.pitch,
      bearing: options.bearing ?? current.bearing,
    };
  }
}
