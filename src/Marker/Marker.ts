import { Marker as MLMarker, LngLat } from "maplibre-gl";
import type { CustomLayerProjectionData, LngLatLike, MarkerOptions, PointLike, Subscription } from "maplibre-gl";
import type { Map as SDKMap } from "../Map";
import type {
  MapTilerMarkerElementProps,
  MapTilerMarkerElementOptions,
  MapTilerMarkerSVGOptions,
  PendingMarkerUpdates,
  Vector2,
  MapTilerMarkerOptions,
  MarkerCollisionEventData,
  MarkerCollisionDisplayState,
  MapTilerMarkerUIStateName,
  MapTilerMarkerUIStates,
  UIStateSpec,
  MarkerTransitionProperty,
  MapTilerMarkerTransitions,
  MarkerTransitionSpec,
  MarkerTransitionEventData,
  MapTilerMarkerAnimations,
  MarkerEventTypeSDK,
  MarkerAnimationBase,
  MarkerAnimationOptions,
  MarkerCustomAnimationOptions,
  MarkerIdleAnimationOptions,
  EnterAnimationPreset,
  ExitAnimationPreset,
  IdleAnimationPreset,
  GroundLineOptions,
  AltitudeReference,
  SetAltitudeOptions,
  MarkerStyle,
  MapTilerMarkerIcon,
} from "./types";
import { omit } from "../utils/object";
import { v4 as uuid } from "uuid";
import {
  applyCollisionCulled,
  applyCollisionHidden,
  applyAltitudeHidden,
  applyAltitudeOccluded,
  applyLifecycleLift,
  applyMinimizedDot,
  createCustomMarkerElement,
  createMarkerElement,
  updateMarkerElement,
  getCustomElementTransform,
  resolveMarkerWrapper,
  releaseCollisionFadeClass,
} from "./marker-dom-utils";
import { SHAPES, getShapeAnchorOffset } from "./marker-svg-config";
import { getAdaptiveColors, type MarkerColorSet } from "./marker-adaptive-colors";
import { MarkerManager } from "./MarkerManager";
import type { MarkerFootprint } from "./collision-helpers";
import { flattenUIStates } from "./marker-state-helpers";
import { computeAltitudeProjection } from "./altitude-math";
import { getMarkerIconPath } from "./marker-icons";
import {
  runPropertyTransition,
  scaleTransitionCodec,
  rotationTransitionCodec,
  colorTransitionCodec,
  positionTransitionCodec,
  lifecycleTransitionCodec,
  opacityTransitionCodec,
  type TransitionValueCodec,
} from "./marker-transitions";
import { MaptilerAnimation } from "../MaptilerAnimation";
import type { Keyframe } from "../MaptilerAnimation/types";
import {
  enterPresetHiddenValue,
  exitPresetHiddenValue,
  scaleLifecycleMagnitude,
  scaleIdleMagnitude,
  IDLE_PRESET_CONFIG,
  type LifecycleAnimationValue,
} from "./marker-animation-presets";
import {
  PendingUpdatesSymbol,
  DetachFromDOMSymbol,
  FlushDOMUpdatesSymbol,
  MarkerElementSymbol,
  RefreshAdaptiveColorSymbol,
  CollisionFootprintSymbol,
  EmitCollisionDiffSymbol,
  ApplyCollisionDisplayStateSymbol,
  ApplyAltitudeFrameSymbol,
  MeasuredElementSizeSymbol,
  ClearFocusStateSymbol,
  AttachToMapSymbol,
} from "./marker-symbols";

import {
  ADAPTIVE_COLOR_KEYS,
  COLLISION_FADE_DURATION_MS,
  CUSTOM_ELEMENT_MINIMIZED_KEYS,
  DEFAULT_ANCHOR,
  DEFAULT_ANIMATION_DURATION_MS,
  DEFAULT_MINIMIZED_SIZE,
  DEFAULT_SHAPE,
  DEFAULT_SIZE,
  ENTER_PRESET_EASING,
  EXIT_PRESET_EASING,
  GROUND_LINE_CLASSNAME,
  IDLE_PRESET_DEFAULT_DURATION,
  MAPLIBRE_MARKER_CONSTRUCTOR_OVERRIDES,
  MAPTILER_BASE_OPTIONS_KEYS,
  MARKER_FONT_CLASSNAME,
  SIZE_PX,
} from "./marker-constants";
import { Logger } from "../utils/Logger";

const logger = new Logger("Marker");

/** `PointLike` is a `Point` (from point-geometry) or a plain `[number, number]` — normalizes either to a tuple. */
function pointLikeToXY(point: PointLike): [number, number] {
  return Array.isArray(point) ? [point[0], point[1]] : [point.x, point.y];
}

/** MapLibre's `Marker` extended with 2-D scale, named shapes, colour tokens, and batched DOM updates. */
export class Marker extends MLMarker {
  /** Construction-time options snapshot — not updated by setters. */
  readonly options: MapTilerMarkerOptions;
  readonly _scale = 1; // MapLibre only scales in 1D; ours is 2D via `props.scale`, so this is unused.

  //#region Marker Properties

  /** Current values of all element-affecting properties. Written only via {@link setProp}. */
  private readonly props: MapTilerMarkerElementProps;

  /** Whether the shape anchor offset is auto-managed — `false` with an explicit `offset`, an explicit `anchor` or a custom `element`. */
  private readonly managesOffset: boolean;

  /** The DOM element **/
  [MarkerElementSymbol]: HTMLElement;

  /** Property updates waiting to be flushed to the DOM on the next animation frame. */
  [PendingUpdatesSymbol]: PendingMarkerUpdates = {};

  /** Unscaled CSS pixel size of a custom `element`, measured once at registration. `null` until measured; unused for built-in SVG markers. */
  [MeasuredElementSizeSymbol]: Vector2 | null = null;

  /** UUID that uniquely identifies this marker instance. */
  public readonly id = uuid();

  /**
   * The `classList` of the marker's wrapper element — the inner transform
   * wrapper of a built-in marker, or the custom `element` itself. Read-only
   * reference; add and remove classes through the returned list.
   */
  get classList(): DOMTokenList {
    return resolveMarkerWrapper(this[MarkerElementSymbol]).classList;
  }

  /** How the collision engine is currently displaying this marker. */
  private collisionDisplayState: MarkerCollisionDisplayState = "visible";

  /** Whether the marker is shown — see {@link setVisible}. A hidden marker is left out of collisions and displayed as collision-`hidden`. */
  private visible = true;

  /** Visual props overridden while minimized, restored from {@link props} on un-minimize. Empty when not minimized. */
  private minimizedKeys: (keyof PendingMarkerUpdates)[] = [];

  /** Whether the minimized appearance is currently applied to the DOM. Lags {@link collisionDisplayState} during fades. */
  private minimizedApplied = false;

  /** Pending mid-fade appearance swap for minimize transitions. */
  private minimizeSwapTimer: ReturnType<typeof setTimeout> | null = null;

  /** Pending post-fade cull (`display: none`) while hidden. */
  private cullTimer: ReturnType<typeof setTimeout> | null = null;

  /** Pending release of the collision fade class once no fade/dip is in flight. */
  private fadeClassReleaseTimer: ReturnType<typeof setTimeout> | null = null;

  /** Registered property overrides per UI state, keyed by state name. */
  private uiStates: MapTilerMarkerUIStates;

  /** UI states currently active (interaction-driven). */
  private readonly activeUIStates = new Set<MapTilerMarkerUIStateName>();

  /** Keys owned by the flattened active UI state, masked out of DOM flushes like {@link minimizedKeys}. */
  private appliedUIStateKeys: (keyof PendingMarkerUpdates)[] = [];

  /** Registered per-property transition config, keyed by property name. */
  private transitions: MapTilerMarkerTransitions;

  /** In-flight transitions, keyed by property — at most one each. `"opacity"` isn't a public {@link MarkerTransitionProperty}, reused for enter/exit fades. */
  private readonly activeTransitions = new Map<MarkerTransitionProperty | "opacity", MaptilerAnimation>();

  /** The currently-looping `idle` animation, if any — started after `enter` finishes (or immediately), stopped on `remove()` and while hidden with {@link setVisible}. */
  private idleAnimation: MaptilerAnimation | null = null;

  /** Puts the idle preset's channel back to the value it had when the loop started. `null` for a `custom` idle, or when no idle runs. */
  private idleRestore: (() => void) | null = null;

  /** Whether the `enter` animation is still to play: set on attach, cleared once it starts. A marker attached hidden plays it on its first {@link setVisible}(`true`). */
  private enterPending = false;

  /** The `enter` animation in flight, if any — see {@link isEntering}. */
  private enterAnimation: MaptilerAnimation | null = null;

  /** Configured enter/idle/exit lifecycle animations. */
  private animations: MapTilerMarkerAnimations;

  /** Set during `addTo()`'s call into the base `addTo()`, which calls `this.remove()` first to detach from any previous map. */
  private suppressLifecycleAnimations = false;

  /** Altitude in meters, faked via a per-frame pixel offset (MapLibre's Marker has no native Z). 0 by default — see {@link setAltitude}. */
  private altitudeMeters = 0;

  /** What {@link altitudeMeters} is measured from — see {@link AltitudeReference}. */
  private altitudeReference: AltitudeReference = "ground";

  /** True once {@link setAltitude} has been called at least once — see {@link hasActiveAltitude}. */
  private altitudeEngaged = false;

  /** The offset MapLibre would show with no altitude applied. Only {@link writeOffset} should write the real offset — anything that calls `super.setOffset` directly clobbers altitude. */
  private baseOffset: PointLike = [0, 0];

  /** Pixel delta from `groundBase` to `elevated`, added to {@link baseOffset}. Null when off-screen/behind camera. */
  private altitudeDelta: { x: number; y: number } | null = null;

  /** The `elevated` point in absolute canvas CSS pixels — the ground line's position. */
  private groundLineOrigin: { x: number; y: number } | null = null;

  /** True when off-screen/behind the camera. Not the below-ground case — see {@link altitudeOccluded}. */
  private altitudeHidden = false;

  /** True when below ground (`computeAltitudeProjection`'s `belowGround`). */
  private altitudeOccluded = false;

  private groundLineEnabled = false;
  private groundLineOptions: GroundLineOptions = {};
  private groundLineEl: HTMLDivElement | null = null;

  /** The last transform MapLibre wrote to a custom element. Empty until MapLibre positions the element. */
  private mlTransform = "";

  /** The SDK lift, scale and rotation transform appended to {@link mlTransform} on a custom element. Empty at rest. */
  private sdkTransform = "";

  //#endregion

  //#region Constructor

  /**
   * Creates a marker from a pre-built DOM or SVG element.
   *
   * `shape`/`size` don't apply. Color/shadow options still apply as CSS
   * custom properties for the element's own styles to consume.
   *
   * The element is handed to MapLibre as is, and `getElement()` returns it.
   * The SDK applies rotation, scale and lift to the element itself, after
   * MapLibre's positioning transform. The values are also set as the CSS custom
   * properties `--marker-rotation` (`deg`), `--marker-scale-x`, `--marker-scale-y`
   * and `--marker-lift` (`px`), as read-only information for the element's own
   * styles. Do not apply them to a `transform` too, or the effect occurs twice.
   */
  constructor(options: MapTilerMarkerElementOptions);
  /** Creates a marker styled via the built-in SVG system (`shape`, `size`, colour tokens, shadow). With no options, uses the default appearance. */
  constructor(options?: MapTilerMarkerSVGOptions);
  /** Creates a marker from options whose variant (element or built-in SVG) is only known at runtime, e.g. a `MapTilerMarkerOptions` value. */
  constructor(options?: MapTilerMarkerElementOptions | MapTilerMarkerSVGOptions);
  constructor(options: MapTilerMarkerOptions = {}) {
    // an unknown icon name (from untyped JS) is dropped, as `setIcon()` refuses it: the marker shows its other content
    if (options.icon !== undefined && !getMarkerIconPath(options.icon)) {
      logger.once().warn(`Unknown marker icon "${options.icon}": the \`icon\` option has no effect.`);
      options = { ...options, icon: undefined };
    }
    const sizeKey = options.size ?? DEFAULT_SIZE;
    // the automatic offset puts a built-in shape's tip on the lngLat, assuming the default `center` anchor.
    // None with an explicit offset, an explicit anchor (which then places the box, as with a MapLibre
    // marker), or a custom element (its geometry is unknown)
    const managesOffset = !options.offset && !options.anchor && !options.element;
    const superOptions = {
      ...omit(options, MAPTILER_BASE_OPTIONS_KEYS),
      offset: options.offset ?? (managesOffset ? getShapeAnchorOffset(options.shape ?? DEFAULT_SHAPE, sizeKey) : undefined),
    } as MarkerOptions;

    const element = options.element ? createCustomMarkerElement(options.element, options) : createMarkerElement(options);

    super({
      ...superOptions,
      element,
      ...MAPLIBRE_MARKER_CONSTRUCTOR_OVERRIDES,
    });

    this[MarkerElementSymbol] = element;
    this.classList.add(MARKER_FONT_CLASSNAME);
    this.baseOffset = superOptions.offset ?? [0, 0];

    // Mask the outer element immediately when an `enter` animation is
    // configured — avoids a one-frame flash before the animation's first
    // tick. Cleared by whichever enter animation runs (see
    // playLifecycleTransition / playCustomLifecycleAnimation).
    if (options.animations?.enter) {
      element.style.opacity = "0";
    }

    this.managesOffset = managesOffset;

    // a custom element shows no icon, as `setIcon()` refuses one
    const icon = options.element ? undefined : options.icon;
    this.props = {
      shape: options.shape,
      size: options.size,
      scale: Array.from(options.scale ?? [1, 1]) as Vector2,
      shadow: options.shadow,
      outerColor: options.outerColor,
      innerColor: options.innerColor,
      contentColor: options.contentColor,
      outlineColor: options.outlineColor,
      outline: options.outline,
      opacity: options.opacity,
      title: options.title,
      // one content at a time: an icon is drawn in place of text content, so the text is not kept
      content: icon ? undefined : options.content,
      icon,
      htmlAttributes: options.htmlAttributes,
      rotation: options.rotation,
      debug: options.debug,
      priority: options.priority,
    };

    if (typeof options.priority === "number") element.style.zIndex = String(options.priority);

    // hidden from the start: no fade, so it never shows for a frame before the first collision pass
    if (options.visible === false) {
      this.visible = false;
      this.collisionDisplayState = "hidden";
      applyCollisionHidden(element, true);
      applyCollisionCulled(element, true);
    }

    this.options = options;
    // before anything can position the element. The initial values were recorded in the dataset before `super()`
    if (options.element) {
      this.hookMapLibreUpdate();
      this.syncCustomTransform();
    }
    this.uiStates = { ...options.states };
    this.transitions = { ...options.transitions };
    this.animations = { ...options.animations };
    this.attachUIStateListeners();

    // the base setter, so the initial position never transitions
    if (options.lngLat) super.setLngLat(options.lngLat);
  }

  //#endregion

  //#region Custom Element Transform

  /**
   * Wraps MapLibre's private `_update` so the SDK transform of a custom element is appended to MapLibre's
   * positioning transform after each update. `_update` is an instance arrow function, and every MapLibre path
   * (setters, drag, map `move` listeners) reads `this._update` when it calls it, so replacing it covers them all.
   */
  private hookMapLibreUpdate(): void {
    const self = this as unknown as { _update?: (e?: unknown) => void };
    const mlUpdate = self._update;
    if (typeof mlUpdate !== "function") {
      logger.once().warn("MapLibre's `Marker._update` is not available: rotation, scale and lift are not applied to custom marker elements.");
      return;
    }

    self._update = (e) => {
      const el = this[MarkerElementSymbol];
      el.style.transform = "";
      mlUpdate(e);
      // MapLibre does not write when the marker is not on a map
      if (el.style.transform) this.mlTransform = el.style.transform;
      this.writeTransform();
    };
  }

  /** Reads the SDK transform of a custom element from its dataset, and writes it. No-op for a built-in marker. */
  private syncCustomTransform(): void {
    if (!this.options.element) return;
    this.sdkTransform = getCustomElementTransform(this[MarkerElementSymbol]);
    this.writeTransform();
  }

  /** Writes MapLibre's transform followed by the SDK transform to a custom element. Writes nothing until MapLibre has positioned the element. */
  private writeTransform(): void {
    if (!this.mlTransform) return;
    this[MarkerElementSymbol].style.transform = this.sdkTransform ? `${this.mlTransform} ${this.sdkTransform}` : this.mlTransform;
  }

  /** Applies a batch of updates to the marker element, then syncs the custom element transform. */
  private updateElement(updates: PendingMarkerUpdates, styleId: string | undefined): void {
    updateMarkerElement(this[MarkerElementSymbol], updates, styleId);
    this.syncCustomTransform();
  }

  /** Sets the lifecycle lift on the marker element, then syncs the custom element transform. */
  private applyLift(liftPx: number): void {
    applyLifecycleLift(this[MarkerElementSymbol], liftPx);
    this.syncCustomTransform();
  }

  //#endregion

  //#region Events

  /**
   * Adds a listener for events of a specified type.
   * Accepts the MapLibre events as well as the SDK events (see {@link MaptilerMarkerEventType}).
   */
  override on<T extends keyof MarkerEventTypeSDK>(type: T, listener: (ev: MarkerEventTypeSDK[T]) => void): Subscription {
    // The SDK event names are not part of MapLibre's `MarkerEventType`, but MapLibre's `Evented` handles any string at runtime
    return (super.on as (...args: unknown[]) => Subscription).call(this, type, listener);
  }

  /**
   * Adds a listener that will be called only once to a specified event type.
   * Accepts the MapLibre events as well as the SDK events (see {@link MaptilerMarkerEventType}).
   */
  override once<T extends keyof MarkerEventTypeSDK>(type: T): Promise<MarkerEventTypeSDK[T]>;
  override once<T extends keyof MarkerEventTypeSDK>(type: T, listener: (ev: MarkerEventTypeSDK[T]) => void): this;
  override once<T extends keyof MarkerEventTypeSDK>(type: T, listener?: (ev: MarkerEventTypeSDK[T]) => void): this | Promise<MarkerEventTypeSDK[T]> {
    return (super.once as (...args: unknown[]) => this | Promise<MarkerEventTypeSDK[T]>).call(this, type, listener);
  }

  /**
   * Removes an event listener previously added with {@link Marker.on} or {@link Marker.once}.
   * Accepts the MapLibre events as well as the SDK events (see {@link MaptilerMarkerEventType}).
   */
  override off<T extends keyof MarkerEventTypeSDK>(type: T, listener: (ev: MarkerEventTypeSDK[T]) => void): this {
    return (super.off as (...args: unknown[]) => this).call(this, type, listener);
  }

  //#endregion

  //#region Internal

  /**
   * Adds the marker to a map. Equivalent to `map.addMarker(marker)`, which it delegates to.
   * @deprecated Use `map.addMarker(marker)` instead. Kept for MapLibre-style call sites and will be removed in a future major version.
   * @param map - Target map instance.
   */
  addTo(map: SDKMap): this {
    logger.once().warn("`marker.addTo(map)` is deprecated and will be removed in a future major version. Use `map.addMarker(marker)` instead.");
    map.addMarker(this);
    return this;
  }

  /**
   * Attaches the marker to a map, and plays the configured `enter` animation (if any) once attached.
   * Called only by `MarkerManager` during registration.
   * @param map - Target map instance.
   */
  [AttachToMapSymbol](map: SDKMap): this {
    // suppress the exit animation for addTo()'s own internal remove() call
    this.suppressLifecycleAnimations = true;
    super.addTo(map);
    this.suppressLifecycleAnimations = false;

    // a hidden marker keeps its enter animation for its first setVisible(true)
    this.enterPending = Boolean(this.animations.enter);
    if (this.visible) this.playShownAnimations();

    return this;
  }

  /**
   * Plays the `enter` animation if it is still to play, then starts the `idle` loop. Called when the
   * marker is attached shown, and when it is shown with {@link setVisible}. Does nothing while `enter`
   * plays, as `enter` starts `idle` when it completes.
   */
  private playShownAnimations(): void {
    if (this.isEntering()) return;

    const enterSpec = this.enterPending ? this.animations.enter : undefined;
    const idleSpec = this.animations.idle;
    this.enterPending = false;

    if (enterSpec) {
      this.enterAnimation = this.playEnterAnimation(enterSpec, () => {
        this.enterAnimation = null;
        // hidden while entering: idle starts on the next setVisible(true)
        if (idleSpec && this.visible) this.startIdleAnimation(idleSpec);
      });
    } else if (idleSpec) {
      this.startIdleAnimation(idleSpec);
    }
  }

  /** Whether the `enter` animation is playing. `false` once it completes, or once something cancels it (a removal, or a transition on the same props). */
  private isEntering(): boolean {
    return this.enterAnimation !== null && this.activeTransitions.get("opacity") === this.enterAnimation;
  }

  /** Recomputes the shape anchor offset so the shape's tip stays on the lngLat. No-op with an explicit `offset`, an explicit `anchor` or a custom `element`. */
  private applyShapeAnchorOffset(): void {
    if (!this.managesOffset) return;
    if (this.minimizedApplied) return;
    this.setOffset(getShapeAnchorOffset(this.props.shape ?? DEFAULT_SHAPE, this.props.size ?? DEFAULT_SIZE));
  }

  /**
   * Records a property's new value and schedules a DOM flush on the next
   * animation frame via {@link MarkerManager}.
   * @param prop - The element property to update.
   * @param value - The new value for the property.
   */
  private setProp<K extends keyof MapTilerMarkerElementProps>(prop: K, value: MapTilerMarkerElementProps[K]): void {
    this.props[prop] = value;
    this[PendingUpdatesSymbol][prop] = value;
    MarkerManager.addMarkerUpdateToQueue(this);
  }

  /**
   * Applies all pending property updates to the marker element and clears
   * the batch. Called by {@link MarkerManager} on the next animation frame.
   */
  [FlushDOMUpdatesSymbol](): void {
    const raw = this[PendingUpdatesSymbol];
    this[PendingUpdatesSymbol] = {};
    const maskedKeys = [...(this.minimizedApplied ? this.minimizedKeys : []), ...this.appliedUIStateKeys];
    // text and icon share the content slot: masked content masks the icon too, which restoreUpdates() redraws
    if (maskedKeys.includes("content")) maskedKeys.push("icon");
    const pending: PendingMarkerUpdates = maskedKeys.length > 0 ? omit(raw, maskedKeys) : raw;
    if (Object.keys(pending).length === 0) return;
    this.updateElement(pending, this.getCurrentStyleId());
  }

  /** Returns the style id of the map this marker is on, or `undefined` when detached. */
  private getCurrentStyleId(): string | undefined {
    const map = MarkerManager.getMap(this);
    return map ? MarkerManager.getMapStyleId(map) : undefined;
  }

  /** Queues re-resolving every unset colour against the current map style. */
  [RefreshAdaptiveColorSymbol](): void {
    for (const key of ADAPTIVE_COLOR_KEYS) {
      if (this.props[key] === undefined) this.setProp(key, undefined);
    }
  }

  /** Sets one colour prop; `undefined` returns it to its map-style default (resolved at flush time, so nothing to transition to). */
  private setColorProp(prop: keyof MarkerColorSet, color: string | undefined): void {
    if (color === undefined) {
      this.cancelTransition(prop);
      this.setProp(prop, undefined);
      return;
    }
    this.applyTransitionable(prop, this.getEffectiveColor(prop), color, colorTransitionCodec, (v) => {
      this.setProp(prop, v);
    });
  }

  /** A colour prop's value in effect — the explicit one, else the default for the map's style (and shape — none for a custom element). */
  private getEffectiveColor(prop: keyof MarkerColorSet): string {
    const shape = this.options.element ? this.props.shape : (this.props.shape ?? DEFAULT_SHAPE);
    return this.props[prop] ?? getAdaptiveColors(this.getCurrentStyleId() ?? "", shape)[prop];
  }

  //#endregion

  //#region Collision

  /** Resolves the marker's screen footprint for collision detection. Always full-size, even minimized. */
  [CollisionFootprintSymbol](): MarkerFootprint {
    const [sx, sy] = this.props.scale ?? [1, 1];
    const shared = {
      rotation: this.props.rotation ?? 0,
      mapAligned: this.getRotationAlignment() === "map",
    };

    // explicit radius: centred square on the anchor, unrotated
    const radius = this.options.collisionRadius;
    if (radius && radius > 0) {
      return { width: radius * 2, height: radius * 2, anchor: "center", offset: this.footprintOffset(), ...shared, pivot: [0, 0] };
    }

    const anchor = this.options.anchor ?? DEFAULT_ANCHOR;

    // custom element: measured size, CSS default transform-origin
    if (this.options.element) {
      const [w, h] = this[MeasuredElementSizeSymbol] ?? [0, 0];
      return { width: w * sx, height: h * sy, anchor, offset: this.footprintOffset(), ...shared, pivot: [0, 0] };
    }

    // built-in SVG: a square box, sized by the size key
    const { shape: shapeKey, size } = this.effectiveShapeAndSize(false);
    const sizePx = SIZE_PX[size];
    const shape = SHAPES[shapeKey];
    const height = sizePx * sy;
    // bottom-anchored shapes rotate around their tip
    const pivot: Vector2 = shape.anchor === "center" ? [0, 0] : [0, height / 2];
    return { width: sizePx * sx, height, anchor, offset: this.footprintOffset(), ...shared, pivot };
  }

  /** Shape/size keys, or minimized substitutes. */
  private effectiveShapeAndSize(minimized: boolean): { shape: NonNullable<MapTilerMarkerOptions["shape"]>; size: NonNullable<MapTilerMarkerOptions["size"]> } {
    const shape = this.props.shape ?? DEFAULT_SHAPE;
    const size = this.props.size ?? DEFAULT_SIZE;
    if (!minimized) return { shape, size };
    const overrides = this.options.minimizedOptions;
    return { shape: overrides?.shape ?? shape, size: overrides?.size ?? DEFAULT_MINIMIZED_SIZE };
  }

  /** Screen offset for the collision footprint. */
  private footprintOffset(): Vector2 {
    if (this.managesOffset) {
      const { shape, size } = this.effectiveShapeAndSize(false);
      return getShapeAnchorOffset(shape, size);
    }
    const offset = this.getOffset();
    return [offset.x, offset.y];
  }

  /** Fires the collision transition event (`markeroverlap`/`markerproximity`). */
  [EmitCollisionDiffSymbol](data: MarkerCollisionEventData): void {
    this.fire(data.kind === "overlap" ? "markeroverlap" : "markerproximity", data);
  }

  /**
   * Applies the collision engine's display-state decision.
   *
   * Every transition fades. Hide/show fade in place; visible<->minimized
   * fades *through* zero (dip out, swap at the invisible midpoint, fade back in).
   */
  [ApplyCollisionDisplayStateSymbol](state: MarkerCollisionDisplayState): void {
    if (state === this.collisionDisplayState) return;
    const previous = this.collisionDisplayState;
    this.collisionDisplayState = state;
    // the ground line lives outside the marker element, so it does not fade or cull with it
    this.updateGroundLineElement();

    if (this.minimizeSwapTimer !== null) {
      clearTimeout(this.minimizeSwapTimer);
      this.minimizeSwapTimer = null;
    }
    if (this.cullTimer !== null) {
      clearTimeout(this.cullTimer);
      this.cullTimer = null;
    }

    const element = this.getElement();

    if (state === "hidden") {
      // fade out, then display:none once faded
      this.setCollisionHidden(true);
      this.cullTimer = setTimeout(() => {
        this.cullTimer = null;
        applyCollisionCulled(this.getElement(), true);
      }, this.collisionTransitionMs());
      return;
    }

    const wantMinimized = state === "minimized";

    if (previous === "hidden") {
      // re-enter rendering, swap appearance while invisible, then fade in
      applyCollisionCulled(element, false);
      this.setMinimizedApplied(wantMinimized);
      this.setCollisionHidden(false);
      return;
    }

    if (this.minimizedApplied === wantMinimized) {
      // nothing to swap — just fade back
      this.setCollisionHidden(false);
      return;
    }

    // visible <-> minimized: fade through zero
    this.setCollisionHidden(true);
    this.minimizeSwapTimer = setTimeout(() => {
      this.minimizeSwapTimer = null;
      this.setMinimizedApplied(wantMinimized);
      this.setCollisionHidden(false);
    }, this.collisionTransitionMs());
  }

  /** Toggles the collision-hidden fade and reschedules releasing the fade class — see {@link fadeClassReleaseTimer}. */
  private setCollisionHidden(hidden: boolean): void {
    applyCollisionHidden(this.getElement(), hidden);
    if (this.fadeClassReleaseTimer !== null) clearTimeout(this.fadeClassReleaseTimer);
    this.fadeClassReleaseTimer = setTimeout(() => {
      this.fadeClassReleaseTimer = null;
      releaseCollisionFadeClass(this.getElement());
    }, this.collisionTransitionMs());
  }

  /** The fade duration (ms) configured for this marker's map, or the SDK default when off a map. */
  private collisionTransitionMs(): number {
    const map = MarkerManager.getMap(this);
    return map ? MarkerManager.getCollisionTransitionDuration(map) : COLLISION_FADE_DURATION_MS;
  }

  /** Applies or restores the minimized appearance if it differs from what the DOM shows. */
  private setMinimizedApplied(applied: boolean): void {
    if (this.minimizedApplied === applied) return;
    this.minimizedApplied = applied;
    this.applyMinimizedAppearance(applied);
  }

  /** Returns how the collision engine is currently displaying this marker. */
  getCollisionDisplayState(): MarkerCollisionDisplayState {
    return this.collisionDisplayState;
  }

  /**
   * Shows or hides the marker without removing it from the map. A hidden
   * marker fades out like a marker hidden by a collision, and takes no part
   * in collisions: it fires no collision events and does not hide or minimize
   * other markers. A shown marker fades back in and rejoins the collisions.
   *
   * The `idle` animation stops while the marker is hidden and starts again
   * when it is shown. A marker added to the map hidden plays its `enter`
   * animation when it is first shown, and a hidden marker is removed without
   * its `exit` animation.
   *
   * Hiding the marker closes its popup, if open. Showing it does not reopen
   * the popup.
   * @param visible - `true` to show the marker, `false` to hide it. Other values are ignored, with a warning.
   */
  setVisible(visible: boolean): this {
    // untyped callers: `setVisible()` or `setVisible("false")` would otherwise hide or show the marker by accident
    if (typeof visible !== "boolean") {
      logger.scope("setVisible").warn(`Expected a boolean, got ${typeof visible} \`${String(visible)}\`. Ignored.`);
      return this;
    }
    if (visible === this.visible) return this;
    this.visible = visible;

    // the popup is not part of the marker element, so it would stay open with no marker under it
    if (!visible) {
      const popup = this.getPopup();
      if (popup?.isOpen()) popup.remove();
    }

    const map = MarkerManager.getMap(this);
    if (map) {
      if (visible) this.playShownAnimations();
      else this.stopIdleAnimation({ restore: true });

      // the collision pass decides the display state, so a shown marker fades
      // back in to the state its collisions give it (visible or minimized)
      MarkerManager.invalidateCollisions(map);
    } else {
      this[ApplyCollisionDisplayStateSymbol](visible ? "visible" : "hidden");
    }
    return this;
  }

  /** Returns whether the marker is shown — see {@link setVisible}. Defaults to `true`. */
  isVisible(): boolean {
    return this.visible;
  }

  /** The visual props the minimized appearance overrides for this marker. */
  private minimizedOverrides(): PendingMarkerUpdates {
    const overrides = this.options.minimizedOptions ?? {};
    if (!this.options.element) return { size: "xs", ...overrides };

    const updates: Record<string, unknown> = {};
    for (const key of CUSTOM_ELEMENT_MINIMIZED_KEYS) {
      if (key in overrides) updates[key] = overrides[key];
    }
    return updates as PendingMarkerUpdates;
  }

  /** Applies or restores the minimized appearance, straight to the DOM (never {@link setProp}). */
  private applyMinimizedAppearance(enabled: boolean): void {
    const styleId = this.getCurrentStyleId();

    if (enabled) {
      const overrides = this.minimizedOverrides();
      this.minimizedKeys = Object.keys(overrides) as (keyof PendingMarkerUpdates)[];
      if (this.options.element) applyMinimizedDot(this.options.element, this.options.anchor ?? DEFAULT_ANCHOR, true);
      if (this.minimizedKeys.length > 0) this.updateElement(overrides, styleId);
      if (this.managesOffset) {
        const { shape, size } = this.effectiveShapeAndSize(true);
        // writeOffset, not super.setOffset
        this.writeOffset(getShapeAnchorOffset(shape, size));
      }
      return;
    }

    const restore = this.restoreUpdates(this.minimizedKeys);
    this.minimizedKeys = [];
    if (this.options.element) applyMinimizedDot(this.options.element, this.options.anchor ?? DEFAULT_ANCHOR, false);
    if (Object.keys(restore).length > 0) this.updateElement(restore, styleId);
    if (this.managesOffset) {
      this.writeOffset(getShapeAnchorOffset(this.props.shape ?? DEFAULT_SHAPE, this.props.size ?? DEFAULT_SIZE));
    }
  }

  /** Builds the batch restoring `keys` to their prop values. */
  private restoreUpdates(keys: readonly (keyof PendingMarkerUpdates)[]): PendingMarkerUpdates {
    const updates: Record<string, unknown> = {};
    // an undefined `innerColor` restores to the map-style default at flush time
    for (const key of keys) updates[key] = this.props[key];
    // text and icon share the content slot: restoring the text must redraw the icon it replaced
    if ("content" in updates && !("icon" in updates) && this.props.icon !== undefined) updates.icon = this.props.icon;
    return updates as PendingMarkerUpdates;
  }

  /**
   * Sets the marker's geographical position.
   * @param lnglat - The new position.
   */
  override setLngLat(lnglat: LngLatLike): this {
    const target = LngLat.convert(lnglat);
    this.applyTransitionable("position", this.getLngLat(), target, positionTransitionCodec, (v) => {
      super.setLngLat(v);
      const map = MarkerManager.getMap(this);
      if (map) MarkerManager.invalidateCollisions(map);
    });
    return this;
  }

  /**
   * Sets the marker's screen-space pixel offset. Composes with altitude (see {@link writeOffset}) rather than replacing it.
   * @param offset - Offset in pixels (+y down).
   */
  override setOffset(offset: PointLike): this {
    this.writeOffset(offset);
    const map = MarkerManager.getMap(this);
    if (map) MarkerManager.invalidateCollisions(map);
    return this;
  }

  /** The only path that should write MapLibre's real offset: records `offset` as {@link baseOffset}, then writes `base + altitudeDelta`. Callers must never use `super.setOffset` directly, or altitude gets silently dropped. */
  private writeOffset(offset: PointLike): void {
    this.baseOffset = offset;
    const [baseX, baseY] = pointLikeToXY(offset);
    const dx = this.altitudeDelta?.x ?? 0;
    const dy = this.altitudeDelta?.y ?? 0;
    super.setOffset([baseX + dx, baseY + dy]);
  }

  //#endregion

  //#region Getters & Setters

  //#region Scale

  /**
   * Sets the 2-D scale of the marker as `[x, y]`.
   * @param scaleVector - Scale factors for the x and y axes.
   */
  setScale(scaleVector: Vector2) {
    this.applyTransitionable<Vector2>("scale", this.props.scale ?? [1, 1], scaleVector, scaleTransitionCodec, (v) => {
      this.setProp("scale", v);
    });
  }

  /** Returns the current 2-D scale. Defaults to `[1, 1]`. */
  getScale() {
    return this.props.scale;
  }

  //#endregion

  //#region Shape

  /**
   * Sets the marker shape. Applies the new anchor offset (see {@link applyShapeAnchorOffset}).
   * @param shape - Marker shape key.
   */
  setShape(shape: MapTilerMarkerOptions["shape"]) {
    this.setProp("shape", shape);
    this.applyShapeAnchorOffset();
    // unset colours follow the shape's defaults
    this[RefreshAdaptiveColorSymbol]();
  }

  /** Returns the current shape, or `undefined` if never set. */
  getShape() {
    return this.props.shape;
  }

  //#endregion

  //#region Size

  /**
   * Sets the marker size.
   * @param size - Marker size key.
   */
  setSize(size: MapTilerMarkerOptions["size"]) {
    this.setProp("size", size);
    this.applyShapeAnchorOffset();
  }

  /** Returns the current size, or `undefined` if never explicitly set. */
  getSize() {
    return this.props.size;
  }

  //#endregion

  //#region Shadow

  /**
   * Sets the drop-shadow intensity.
   * @param shadow - Shadow intensity preset, or `undefined` to reset to the default (`"medium"`). Use `"none"` to disable.
   */
  setShadow(shadow: MapTilerMarkerOptions["shadow"]) {
    this.setProp("shadow", shadow);
  }

  /** Returns the current shadow preset, or `undefined` if none is set. */
  getShadow() {
    return this.props.shadow;
  }

  //#endregion

  //#region Outer Color

  /**
   * Sets the fill colour of the outer body of the marker.
   * @param color - Any valid CSS colour string, or `undefined` to return to the map-style default.
   */
  setOuterColor(color: MapTilerMarkerOptions["outerColor"]) {
    this.setColorProp("outerColor", color);
  }

  /** Returns the outer body colour currently in effect — the explicit `outerColor`, else the default for the map's style. */
  getOuterColor() {
    return this.getEffectiveColor("outerColor");
  }

  //#endregion

  //#region Inner Color

  /**
   * Sets an explicit fill colour for the inner area of the marker, replacing
   * the map-style default.
   * @param color - Any valid CSS colour string, or `undefined` to return to the map-style default.
   */
  setInnerColor(color: MapTilerMarkerOptions["innerColor"]) {
    this.setColorProp("innerColor", color);
  }

  /** Returns the inner area colour currently in effect — the explicit `innerColor`, else the default for the map's style. */
  getInnerColor() {
    return this.getEffectiveColor("innerColor");
  }

  //#endregion

  //#region Content Color

  /**
   * Sets the colour applied to the marker content (icon, text, etc.).
   * @param color - Any valid CSS colour string, or `undefined` to return to the map-style default.
   */
  setContentColor(color: MapTilerMarkerOptions["contentColor"]) {
    this.setColorProp("contentColor", color);
  }

  /** Returns the content colour currently in effect — the explicit `contentColor`, else the default for the map's style. */
  getContentColor() {
    return this.getEffectiveColor("contentColor");
  }

  //#endregion

  //#region Outline Color

  /**
   * Sets the stroke colour of the marker outline.
   * Has no visible effect unless {@link setOutline} is also called.
   * @param color - Any valid CSS colour string, or `undefined` to return to the map-style default.
   */
  setOutlineColor(color: MapTilerMarkerOptions["outlineColor"]) {
    this.setColorProp("outlineColor", color);
  }

  /** Returns the outline stroke colour currently in effect — the explicit `outlineColor`, else the default for the map's style. */
  getOutlineColor() {
    return this.getEffectiveColor("outlineColor");
  }

  //#endregion

  //#region Outline

  /**
   * Sets the outline stroke width on the marker body.
   * @param outline - `true` for the default width, a positive `number` for an
   *   explicit pixel width, or `undefined` to remove the outline.
   */
  setOutline(outline: MapTilerMarkerOptions["outline"]) {
    this.setProp("outline", outline);
  }

  /** Returns the current outline value (`true`, a pixel width, or `undefined`). */
  getOutline() {
    return this.props.outline;
  }

  //#endregion

  //#region Title

  /**
   * Sets the `title` attribute on the marker's root element (native tooltip).
   * @param title - Tooltip string, or `undefined` to remove the attribute.
   */
  setTitle(title: MapTilerMarkerOptions["title"]) {
    this.setProp("title", title);
  }

  /** Returns the current title string. */
  getTitle() {
    return this.props.title;
  }

  //#endregion

  //#region Content

  /**
   * Sets the text content displayed inside the marker body. Text replaces an
   * icon set with {@link setIcon}, an image (`url`) or template content.
   * @param content - Label string, or `undefined` to clear.
   */
  setContent(content: MapTilerMarkerOptions["content"]) {
    // text and icon share the content slot: new text clears the icon
    if (content && this.props.icon !== undefined) this.setProp("icon", undefined);
    this.setProp("content", content);
  }

  /** Returns the current content string. */
  getContent() {
    return this.props.content;
  }

  //#endregion

  //#region Icon

  /**
   * Sets the built-in icon displayed inside the marker body, drawn in the
   * content colour and sized to the marker (16 / 12 / 8 px for `l` / `m` /
   * `s`; `xs` shows no content).
   *
   * The marker shows one content at a time: an icon replaces text content
   * (and clears {@link getContent}), an image (`url`) or template content.
   * Clearing the icon restores the shape's default content. Has no effect on
   * a marker built from a custom `element`, or with an unknown icon name.
   * @param icon - Built-in icon name, or `undefined` to clear.
   */
  setIcon(icon: MapTilerMarkerIcon | undefined) {
    if (this.options.element) {
      logger.once().warn("`setIcon()` has no effect on a marker built from a custom `element`.");
      return;
    }
    // checked before the content is cleared: an unknown name must leave the current content as it is
    if (icon !== undefined && !getMarkerIconPath(icon)) {
      logger.once().warn(`Unknown marker icon "${icon}": \`setIcon()\` has no effect.`);
      return;
    }
    if (icon !== undefined && this.props.content !== undefined) this.setProp("content", undefined);
    this.setProp("icon", icon);
  }

  /** Returns the current built-in icon, or `undefined` if none is set. */
  getIcon() {
    return this.props.icon;
  }

  //#endregion

  //#region Priority

  /**
   * Sets the rendering priority.
   * @param priority - Numeric priority, or `undefined` to restore DOM-order stacking.
   */
  setPriority(priority: MapTilerMarkerOptions["priority"]) {
    this.setProp("priority", priority);
  }

  /** Returns the current rendering priority, or `undefined` if never set. */
  getPriority() {
    return this.props.priority;
  }

  //#endregion

  //#region Debug

  /**
   * Shows or hides the debug overlay, which renders the marker's bounding
   * box and center point on top of the marker element.
   * @param debug - `true` to show the overlay, `false`/`undefined` to hide it.
   */
  setDebug(debug: MapTilerMarkerOptions["debug"]) {
    this.setProp("debug", debug);
  }

  /** Returns whether the debug overlay is currently enabled. */
  getDebug() {
    return this.props.debug ?? false;
  }

  //#endregion

  //#region Rotation

  /**
   * Rotates the marker in degrees, independent of MapLibre's own rotation.
   * A built-in marker rotates its inner wrapper. A custom element gets the
   * rotation after MapLibre's positioning transform.
   * @param rotation - Clockwise rotation in degrees.
   */
  override setRotation(rotation: number): this {
    this.applyTransitionable("rotation", this.props.rotation ?? 0, rotation, rotationTransitionCodec, (v) => {
      this.setProp("rotation", v);
    });
    return this;
  }

  /**
   * Returns the current marker rotation in degrees, set by {@link setRotation}.
   * @returns Rotation in degrees; `0` if never set.
   */
  override getRotation(): number {
    return this.props.rotation ?? 0;
  }

  //#endregion

  //#region Style

  /**
   * Returns the marker's visual style. Colours are only included when set
   * explicitly — unlike {@link getOuterColor} and friends, map-style defaults
   * are not resolved, so the result stays adaptive wherever it's reused.
   */
  getStyle(): MarkerStyle {
    return {
      shape: this.getShape(),
      size: this.getSize(),
      outerColor: this.props.outerColor,
      innerColor: this.props.innerColor,
      contentColor: this.props.contentColor,
      outline: this.getOutline(),
      outlineColor: this.props.outlineColor,
      shadow: this.getShadow(),
      opacity: this.props.opacity,
      content: this.getContent(),
      icon: this.getIcon(),
    };
  }

  //#endregion

  //#region UI States

  private attachUIStateListeners(): void {
    const target = resolveMarkerWrapper(this[MarkerElementSymbol]);

    if (!target.hasAttribute("tabindex")) target.tabIndex = 0;

    target.addEventListener("pointerenter", () => {
      this.setUIStateActive("hover", true);
    });
    target.addEventListener("pointerleave", () => {
      this.setUIStateActive("active", false);
      this.setUIStateActive("hover", false);
    });
    target.addEventListener("pointerdown", () => {
      this.setUIStateActive("active", true);
    });
    target.addEventListener("pointerup", () => {
      this.setUIStateActive("active", false);
    });
    target.addEventListener("pointercancel", () => {
      this.setUIStateActive("active", false);
    });
    target.addEventListener("focus", () => {
      this.setUIStateActive("focus", true);
    });

    // explicit focus on pointerdown — covers touch/pen
    target.addEventListener("pointerdown", () => {
      target.focus();
    });

    target.addEventListener("blur", () => {
      this.setUIStateActive("focus", false);
    });

    this.on("dragstart", () => {
      this.setUIStateActive("dragging", true);
    });
    this.on("dragend", () => {
      this.setUIStateActive("dragging", false);
    });
  }

  /** Blurs the marker's focusable element. Called by {@link MarkerManager} on map `click`. */
  [ClearFocusStateSymbol](): void {
    resolveMarkerWrapper(this[MarkerElementSymbol]).blur();
  }

  private setUIStateActive(name: MapTilerMarkerUIStateName, active: boolean): void {
    if (active === this.activeUIStates.has(name)) return;
    if (active) this.activeUIStates.add(name);
    else this.activeUIStates.delete(name);
    this.applyUIStates();
  }

  private applyUIStates(): void {
    const flattened = flattenUIStates(this.uiStates, this.activeUIStates);
    const newKeys = Object.keys(flattened) as (keyof PendingMarkerUpdates)[];

    const restoreKeys = this.appliedUIStateKeys.filter((key) => !(key in flattened));
    const restore = restoreKeys.length > 0 ? this.restoreUpdates(restoreKeys) : {};

    this.appliedUIStateKeys = newKeys;

    const batch = { ...restore, ...flattened } as PendingMarkerUpdates;
    if (Object.keys(batch).length === 0) return;
    this.updateElement(batch, this.getCurrentStyleId());
  }

  /**
   * Registers (or replaces) the property overrides applied while `name` is
   * active. Applies immediately if that state is currently active.
   * @param name - UI state to configure.
   * @param spec - Property overrides to apply while the state is active.
   */
  setUIState(name: MapTilerMarkerUIStateName, spec: UIStateSpec): void {
    this.uiStates[name] = spec;
    if (this.activeUIStates.has(name)) this.applyUIStates();
  }

  //#endregion

  //#region Transitions

  /**
   * Configures (or clears) the easing used the next time `property` changes.
   * @param property - Transitionable property to configure.
   * @param transition - `[duration, easing?, delay?]` in milliseconds, or `null` to make future changes snap immediately again.
   */
  setTransitionForProperty(property: MarkerTransitionProperty, transition: MarkerTransitionSpec | null): void {
    if (transition) {
      this.transitions[property] = transition;
      return;
    }
    this.transitions = omit(this.transitions, [property]);
  }

  /** Returns a copy of the currently configured per-property transitions. */
  getTransitions(): MapTilerMarkerTransitions {
    return { ...this.transitions };
  }

  /**
   * Applies `to` to `property`, either immediately or by easing from `from`
   * when a transition is configured. Fires `transitionstart`/`transitionend`.
   * @param property - Transitionable property being changed.
   * @param from - Current value.
   * @param to - Value being set.
   * @param codec - Bridges `T` to/from the flat numeric props the underlying animation interpolates.
   * @param apply - Writes an interpolated (or the immediate) value to the marker.
   */
  private applyTransitionable<T>(property: MarkerTransitionProperty, from: T, to: T, codec: TransitionValueCodec<T>, apply: (value: T) => void): void {
    this.cancelTransition(property);

    const spec = this.transitions[property];
    if (!spec || !MarkerManager.getMap(this)) {
      apply(to);
      return;
    }

    const animation = runPropertyTransition(from, to, spec, {
      codec,
      onUpdate: apply,
      onStart: () => this.fire("transitionstart", { props: { [property]: from } } as Pick<MarkerTransitionEventData, "props">),
      onEnd: (finalValue) => {
        this.activeTransitions.delete(property);
        apply(finalValue);
        this.fire("transitionend", { props: { [property]: finalValue } } as Pick<MarkerTransitionEventData, "props">);
      },
    });

    this.activeTransitions.set(property, animation);
  }

  /** Cancels any transition in flight for `property`, leaving its current (mid-transition) value as-is. */
  private cancelTransition(property: MarkerTransitionProperty | "opacity"): void {
    const animation = this.activeTransitions.get(property);
    if (!animation) return;
    animation.destroy();
    this.activeTransitions.delete(property);
  }

  /** Cancels every transition in flight. Called on removal so a destroyed marker's props can't keep animating. */
  private cancelAllTransitions(): void {
    for (const property of [...this.activeTransitions.keys()]) this.cancelTransition(property);
  }

  //#endregion

  //#region Lifecycle Animations

  /** Runs `preset`'s enter/exit motion (opacity + scale + lift) from `from` to `to`. */
  private playLifecycleTransition(
    phase: "enter" | "exit",
    from: LifecycleAnimationValue,
    to: LifecycleAnimationValue,
    easing: MarkerAnimationBase["easing"],
    spec: MarkerAnimationBase,
    preset: EnterAnimationPreset | ExitAnimationPreset,
    onComplete?: () => void,
  ): MaptilerAnimation {
    this.cancelTransition("opacity");
    this.cancelTransition("scale");

    const animation = runPropertyTransition(from, to, [spec.duration ?? DEFAULT_ANIMATION_DURATION_MS, easing, spec.delay ?? 0], {
      codec: lifecycleTransitionCodec,
      onUpdate: (v) => {
        this.clearEnterMask();
        this.setProp("opacity", v.opacity);
        this.setProp("scale", v.scale);
        this.applyLift(v.lift);
      },
      onStart: () => this.fire(`${phase}animationstart`, { preset }),
      onEnd: (finalValue) => {
        this.clearEnterMask();
        this.activeTransitions.delete("opacity");
        this.activeTransitions.delete("scale");
        this.setProp("opacity", finalValue.opacity);
        this.setProp("scale", finalValue.scale);
        this.applyLift(finalValue.lift);
        this.fire(`${phase}animationend`, { preset });
        onComplete?.();
      },
    });

    this.activeTransitions.set("opacity", animation);
    this.activeTransitions.set("scale", animation);
    return animation;
  }

  /** Runs a `custom` enter/exit animation: an eased `0`→`1` alpha handed to `spec.custom` every frame. */
  private playCustomLifecycleAnimation(phase: "enter" | "exit", spec: MarkerCustomAnimationOptions, onComplete?: () => void): MaptilerAnimation {
    this.cancelTransition("opacity");
    this.cancelTransition("scale");

    const animation = runPropertyTransition(0, 1, [spec.duration ?? DEFAULT_ANIMATION_DURATION_MS, spec.easing, spec.delay ?? 0], {
      codec: opacityTransitionCodec,
      onUpdate: (alpha) => {
        this.clearEnterMask();
        spec.custom(alpha, this);
      },
      onStart: () => this.fire(`${phase}animationstart`, { preset: "custom" }),
      onEnd: (alpha) => {
        this.clearEnterMask();
        this.activeTransitions.delete("opacity");
        spec.custom(alpha, this);
        this.fire(`${phase}animationend`, { preset: "custom" });
        onComplete?.();
      },
    });

    this.activeTransitions.set("opacity", animation);
    return animation;
  }

  /** Clears the enter-mask opacity set at construction. Idempotent, safe to call unconditionally — each enter/exit path (preset or `custom`) is responsible for calling it on its own first frame, since the SDK can't know in advance whether a `custom` callback touches opacity. */
  private clearEnterMask(): void {
    this[MarkerElementSymbol].style.opacity = "";
  }

  /** Plays the configured `enter` animation, easing from {@link enterPresetHiddenValue} up to the marker's own configured state. */
  private playEnterAnimation(spec: MarkerAnimationOptions<EnterAnimationPreset>, onComplete?: () => void): MaptilerAnimation {
    if (typeof spec.custom === "function") {
      return this.playCustomLifecycleAnimation("enter", spec, onComplete);
    }

    const baseOpacity = this.props.opacity ?? 1;
    const baseScale = this.props.scale ?? [1, 1];
    const shown: LifecycleAnimationValue = { opacity: baseOpacity, scale: baseScale, lift: 0 };
    const hidden = scaleLifecycleMagnitude(shown, enterPresetHiddenValue(spec.preset, baseOpacity, baseScale), spec.magnitude ?? 1);
    return this.playLifecycleTransition("enter", hidden, shown, spec.easing ?? ENTER_PRESET_EASING[spec.preset], spec, spec.preset, onComplete);
  }

  /** Plays the configured `exit` animation, easing from the marker's own configured state down to {@link exitPresetHiddenValue}. */
  private playExitAnimation(spec: MarkerAnimationOptions<ExitAnimationPreset>, onComplete?: () => void): void {
    if (typeof spec.custom === "function") {
      this.playCustomLifecycleAnimation("exit", spec, onComplete);
      return;
    }

    const baseOpacity = this.props.opacity ?? 1;
    const baseScale = this.props.scale ?? [1, 1];
    const shown: LifecycleAnimationValue = { opacity: baseOpacity, scale: baseScale, lift: 0 };
    const hidden = scaleLifecycleMagnitude(shown, exitPresetHiddenValue(spec.preset, baseOpacity, baseScale), spec.magnitude ?? 1);
    this.playLifecycleTransition("exit", shown, hidden, spec.easing ?? EXIT_PRESET_EASING[spec.preset], spec, spec.preset, onComplete);
  }

  /** Wires play/iteration/stop bookkeeping around a `value`-keyframed animation, and plays it. */
  private runIdleAnimation(
    preset: IdleAnimationPreset | "custom",
    keyframes: Keyframe[],
    apply: (value: number) => void,
    duration: number,
    iterations: number,
    delay: number,
  ): void {
    const animation = new MaptilerAnimation({ keyframes, duration, iterations, delay });

    animation.addEventListener("play", () => this.fire("idleanimationstart", { preset }));
    animation.addEventListener("timeupdate", (event) => {
      apply(event.props.value);
    });
    animation.addEventListener("iteration", () => this.fire("idleanimationiteration", { preset }));
    // never call destroy() here — it calls stop() itself and would recurse
    animation.addEventListener("stop", () => {
      this.idleAnimation = null;
      this.fire("idleanimationend", { preset });
    });

    this.idleAnimation = animation;
    animation.play();
  }

  /** Starts the configured `idle` loop — `preset`'s single channel (see {@link IDLE_PRESET_CONFIG}), or a `custom` callback fed a `0`→`1` alpha. */
  private startIdleAnimation(spec: MarkerIdleAnimationOptions): void {
    this.stopIdleAnimation();

    if (typeof spec.custom === "function") {
      this.runIdleAnimation(
        "custom",
        [
          { delta: 0, props: { value: 0 }, easing: spec.easing ?? "Linear" },
          { delta: 1, props: { value: 1 } },
        ],
        (value) => {
          spec.custom(value, this);
        },
        spec.duration ?? DEFAULT_ANIMATION_DURATION_MS,
        spec.iterations ?? Infinity,
        spec.delay ?? 0,
      );
      return;
    }

    const { channel, keyframes } = IDLE_PRESET_CONFIG[spec.preset];
    const magnitude = spec.magnitude ?? 1;
    const baseOpacity = this.props.opacity ?? 1;
    const baseScale = this.props.scale ?? [1, 1];
    const baseRotation = this.props.rotation ?? 0;

    this.idleRestore = () => {
      switch (channel) {
        case "scale":
          this.setProp("scale", baseScale);
          break;
        case "opacity":
          this.setProp("opacity", baseOpacity);
          break;
        case "rotation":
          this.setRotation(baseRotation);
          break;
        case "lift":
          applyLifecycleLift(this[MarkerElementSymbol], 0);
          break;
      }
    };

    const apply = (value: number) => {
      switch (channel) {
        case "scale":
          this.setProp("scale", [baseScale[0] * value, baseScale[1] * value]);
          break;
        case "opacity":
          this.setProp("opacity", baseOpacity * value);
          break;
        case "rotation":
          this.setRotation(baseRotation + value);
          break;
        case "lift":
          this.applyLift(value);
          break;
      }
    };

    this.runIdleAnimation(
      spec.preset,
      keyframes.map((kf) => ({ delta: kf.delta, props: { value: scaleIdleMagnitude(channel, kf.value, magnitude) }, easing: kf.easing ?? "Linear" })),
      apply,
      spec.duration ?? IDLE_PRESET_DEFAULT_DURATION[spec.preset],
      spec.iterations ?? Infinity,
      spec.delay ?? 0,
    );
  }

  /**
   * Stops the currently-looping `idle` animation, if any, leaving the marker at its current (mid-loop) state.
   * @param options - `restore`: put the preset's channel back to its value before the loop, so a later restart does not start from a mid-loop value.
   */
  private stopIdleAnimation(options?: { restore?: boolean }): void {
    if (!this.idleAnimation) return;
    this.idleAnimation.destroy();
    this.idleAnimation = null;
    if (options?.restore) this.idleRestore?.();
    this.idleRestore = null;
  }

  //#endregion

  //#region Altitude

  /**
   * Sets altitude in meters above the ground plane (negative is fine — below
   * ground/sea level), faked via a per-frame pixel offset. `options.relativeTo`
   * (default `"ground"`) picks what the meters are measured from. There is
   * deliberately no fast path for `meters: 0`: MapLibre's native marker
   * position is already terrain-elevated whenever the map has terrain, so
   * doing nothing at `0` would leave the marker on the terrain, not at
   * ground/sea level.
   *
   * Pass `false` to unset: deregisters and clamps to MapLibre's own native
   * (terrain-aware) position, same as a marker that never called this.
   * @param meters - Altitude in meters, measured per `options.relativeTo`, or `false` to unset altitude entirely.
   * @param options - See {@link SetAltitudeOptions}. Ignored when `meters` is `false`.
   * @experimental
   */
  setAltitude(meters: false): this;
  setAltitude(meters: number, options?: SetAltitudeOptions): this;
  setAltitude(meters: number | false, options: SetAltitudeOptions = {}): this {
    if (meters === false) {
      if (!this.altitudeEngaged) return this; // already inert — nothing to undo

      this.altitudeEngaged = false;
      this.altitudeMeters = 0;
      this.altitudeReference = "ground";

      const map = MarkerManager.getMap(this);
      if (map) MarkerManager.deregisterAltitudeParticipant(this, map);

      this.altitudeDelta = null;
      this.groundLineOrigin = null;
      this.writeOffset(this.baseOffset);
      this.setAltitudeHidden(false);
      this.setAltitudeOccluded(false);
      this.updateGroundLineElement();
      // restore the static z-index the constructor set
      if (typeof this.options.priority === "number") this[MarkerElementSymbol].style.zIndex = String(this.options.priority);
      else this[MarkerElementSymbol].style.removeProperty("z-index");
      return this;
    }

    const relativeTo = options.relativeTo ?? this.altitudeReference;
    if (this.altitudeEngaged && this.altitudeMeters === meters && this.altitudeReference === relativeTo) return this;
    this.altitudeEngaged = true;
    this.altitudeMeters = meters;
    this.altitudeReference = relativeTo;

    const map = MarkerManager.getMap(this);
    if (map) {
      MarkerManager.registerAltitudeParticipant(this, map);
      map.triggerRepaint();
    }
    return this;
  }

  /**
   * Returns the current altitude in meters, or 0 if never set.
   * @experimental
   */
  getAltitude(): number {
    return this.altitudeMeters;
  }

  /**
   * Returns what {@link getAltitude}'s meters are measured from. Defaults to `"ground"`.
   * @experimental
   */
  getAltitudeReference(): AltitudeReference {
    return this.altitudeReference;
  }

  /**
   * True from the first {@link setAltitude} call onward.
   * @experimental
   */
  hasActiveAltitude(): boolean {
    return this.altitudeEngaged;
  }

  /** Stamps `altitude`/`altitudeReference`/`altitudeEngaged` onto every `dragstart`/`drag`/`dragend` event. */
  override fire(event: string | { type: string }, properties?: Record<string, unknown>) {
    const type = typeof event === "string" ? event : event.type;
    if (type === "dragstart" || type === "drag" || type === "dragend") {
      const altitudeData = {
        altitude: this.getAltitude(),
        altitudeReference: this.getAltitudeReference(),
        altitudeEngaged: this.hasActiveAltitude(),
      };
      if (typeof event === "string") {
        properties = { ...properties, ...altitudeData };
      } else {
        Object.assign(event, altitudeData);
      }
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- base Evented's Event type isn't exported by maplibre-gl
    return super.fire(event as any, properties);
  }

  /**
   * Toggles a dashed line from the marker down (or up) to its ground point.
   * Off by default. See `.maptiler-marker-groundline` in
   * the SDK stylesheet and {@link GroundLineOptions.className}.
   * @param enabled - Whether to show the line.
   * @param options - Optional extra CSS class for styling.
   * @experimental
   */
  setGroundLine(enabled: boolean, options: GroundLineOptions = {}): this {
    this.groundLineEnabled = enabled;
    this.groundLineOptions = options;

    if (!enabled) {
      this.groundLineEl?.remove();
      this.groundLineEl = null;
      return this;
    }

    this.updateGroundLineElement();
    const map = MarkerManager.getMap(this);
    if (map && this.altitudeMeters !== 0) map.triggerRepaint();
    return this;
  }

  /**
   * Per-frame altitude hook, called by {@link MarkerManager} for every altitude-active marker. Returns the elevated point's camera depth (used to rank z-index among altitude-active markers), or `null` when off-screen/behind the camera.
   */
  [ApplyAltitudeFrameSymbol](projectionData: CustomLayerProjectionData, map: SDKMap): number | null {
    if (!this.altitudeEngaged) return null; // shouldn't be registered otherwise

    const projected = computeAltitudeProjection(this.getLngLat(), this.altitudeMeters, projectionData, map, this.altitudeReference);
    if (!projected) {
      this.altitudeDelta = null;
      this.groundLineOrigin = null;
      this.setAltitudeHidden(true);
      this.setAltitudeOccluded(false);
      this.updateGroundLineElement();
      return null;
    }

    this.setAltitudeHidden(false);
    this.setAltitudeOccluded(projected.belowGround);

    this.altitudeDelta = {
      x: projected.elevated.x - projected.groundBase.x,
      y: projected.elevated.y - projected.groundBase.y,
    };
    this.groundLineOrigin = { x: projected.elevated.x, y: projected.elevated.y };
    this.writeOffset(this.baseOffset);
    this.updateGroundLineElement();
    return projected.elevated.depth;
  }

  /** Idempotent toggle for {@link altitudeHidden} — cheap to call every frame regardless of whether the state actually changed. */
  private setAltitudeHidden(hidden: boolean): void {
    if (this.altitudeHidden === hidden) return;
    this.altitudeHidden = hidden;
    applyAltitudeHidden(this[MarkerElementSymbol], hidden);
  }

  /** Idempotent toggle for {@link altitudeOccluded} — cheap to call every frame regardless of whether the state actually changed. */
  private setAltitudeOccluded(occluded: boolean): void {
    if (this.altitudeOccluded === occluded) return;
    this.altitudeOccluded = occluded;
    applyAltitudeOccluded(this[MarkerElementSymbol], occluded);
  }

  /**
   * Creates/updates/removes the ground-line element. Removed while the marker is hidden (by {@link setVisible} or a collision). Geometry (position/width/rotation) comes from {@link altitudeDelta}/{@link groundLineOrigin}. Lives in a shared container at the map level ({@link MarkerManager.getGroundLineContainer}), not nested in this marker's own element — otherwise a long line would inherit its marker's camera-depth z-index and could paint over another marker's icon.
   */
  private updateGroundLineElement(): void {
    if (!this.groundLineEnabled) return;

    if (!this.altitudeDelta || !this.groundLineOrigin || this.altitudeHidden || this.collisionDisplayState === "hidden") {
      this.groundLineEl?.remove();
      this.groundLineEl = null;
      return;
    }

    const map = MarkerManager.getMap(this);
    if (!map) {
      this.groundLineEl?.remove();
      this.groundLineEl = null;
      return;
    }

    if (!this.groundLineEl) {
      const el = document.createElement("div");
      el.className = this.groundLineOptions.className ? `${GROUND_LINE_CLASSNAME} ${this.groundLineOptions.className}` : GROUND_LINE_CLASSNAME;
      el.style.position = "absolute";
      el.style.pointerEvents = "none";
      MarkerManager.getGroundLineContainer(map).appendChild(el);
      this.groundLineEl = el;
    }

    this.groundLineEl.style.left = `${String(this.groundLineOrigin.x)}px`;
    this.groundLineEl.style.top = `${String(this.groundLineOrigin.y)}px`;
    applyAltitudeOccluded(this.groundLineEl, this.altitudeOccluded);

    const { x: dx, y: dy } = this.altitudeDelta;
    const length = Math.hypot(dx, dy);
    if (length === 0) {
      this.groundLineEl.style.width = "0px";
      return;
    }

    const angleRad = Math.atan2(-dy, -dx);
    this.groundLineEl.style.width = `${String(length)}px`;
    this.groundLineEl.style.transform = `rotate(${String(angleRad)}rad)`;
  }

  //#endregion

  //#region Lifecycle

  /** Removes the marker from the DOM directly, bypassing {@link MarkerManager}. */
  [DetachFromDOMSymbol](): void {
    this.stopIdleAnimation();
    this.cancelAllTransitions();
    super.remove();
  }

  /** Removes the marker, playing the configured `exit` animation first (if any) before detaching from the DOM. */
  override remove(): this {
    if (this.suppressLifecycleAnimations) {
      this.detachImmediately();
      return this;
    }

    this.stopIdleAnimation();

    const exitSpec = this.animations.exit;
    // a hidden marker has nothing to animate out
    if (!exitSpec || !MarkerManager.getMap(this) || !this.visible) {
      this.detachImmediately();
      return this;
    }

    MarkerManager.deregister(this, { deferDetach: true });
    this.playExitAnimation(exitSpec, () => {
      this[DetachFromDOMSymbol]();
    });
    return this;
  }

  /** Deregisters (if registered) and detaches from the DOM immediately — no exit animation. */
  private detachImmediately(): void {
    if (MarkerManager.getMap(this)) {
      MarkerManager.deregister(this);
    } else {
      this[DetachFromDOMSymbol]();
    }
  }

  //#endregion
}
