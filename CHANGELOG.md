# MapTiler SDK Changelog


## 5.2.0

### ✨ Features and improvements
- Adds layer categories, so the layers of the MapTiler styles can be changed without their ids: `water`, `nature`, `landuse`, `roads`, `transit`, `buildings`, `aeroways`, `boundaries`, `places`, `poi` and `terrain`. They work with the styles on MapTiler Planet v4 tiles (e.g. Streets, Outdoor) and on OpenMapTiles tiles (e.g. OpenStreetMap, Dataviz).
- Adds `map.getStyleLayers(query?)`, which returns snapshots of the style layers that match a `LayerQuery` (ids, part of the id, types, sources, source layers and categories).
- Adds `map.setVisibility(visible, queryOrCategory)` and `map.toggleVisibility(queryOrCategory)`, which show or hide the matching layers.
- `map.setPaintProperty()` and `map.setLayoutProperty()` take a `LayerQuery` in place of the layer id, to set the property in all the matching layers whose type has it.
- Adds `map.getLegend(categories?)`, which returns an entry for each category in the style, with its layers, visibility and a representative color.
- Adds `config.logLevel` (`"debug"`, `"info"`, `"warn"`, `"error"` or `"silent"`) to choose which messages the SDK logs to the console, and `config.logStackTraces` to add the call stack to them. Unless set, the SDK logs warnings and errors.
- The SDK messages share one format, which names the part of the SDK that logs them: `[MapTiler][WARN][Map][setStyle]: …`.
- Warnings raised on every frame or restyle, and deprecation warnings, are logged only once.
- Adds `marker.setIcon()` and `marker.getIcon()`, to change a marker's built-in icon after it is created. An icon replaces text, image (`url`) or template content, and text set with `setContent()` replaces the icon.
- `marker.getStyle()` includes the marker's `icon`, and a `PointLayer` in `markers` mode takes an `icon` in `style.marker` and `style.clusterMarker`. A `label` replaces the icon.
- Adds the `Marker` `visible` option (default `true`), `marker.setVisible()` and `marker.isVisible()`, to hide a marker without removing it. A hidden marker fades out like a marker hidden by a collision, and takes no part in collisions.

### ⚙️ Others
- The warnings that were only logged in development builds of the SDK are now debug messages, which `config.logLevel = "debug"` shows.
- "Using N workers for experimental tile preloading" is now an info message, not logged unless `config.logLevel` is `"info"` or `"debug"`.


## 5.1.0

### ✨ Features and improvements
- Introduces `PointLayer`, a stateful layer of points and the successor to `helpers.addPoint`. It's added with `map.addLayer()`, and its data, style, visibility and zoom range can be changed after it's added, applied together once per frame. It survives `map.setStyle()`.
  - `circles` mode draws GL circles, with the style options and defaults of `addPoint` under the data layers' shared names (`color`, `radius`, `minRadius`, `maxRadius`, `opacity`). `color` is required, and `color`, `radius` and `opacity` also take MapLibre expressions. Labels too big for their circle are hidden.
  - Draws Point and MultiPoint features only.
  - `markers` mode draws each point as a MapTiler marker image, with an optional label drawn into the marker, so markers and labels overlap correctly.
  - Collision behaviours: `always-show`, `cluster`, and in markers mode `hide-by-priority` and `minimize-by-priority` (the markers default), ranked by a `priority` number or expression.
  - Fires `dataloading`, `data` and `error` once per load, and forwards `click`, `mouseenter`, `mouseleave` and `mousemove` on its points.
  - Built on `DataLayer`, a base class for upcoming data layers.
- Introduces `HeatmapLayer`, a stateful heatmap of points and the successor to `helpers.addHeatmap`, with its style options and defaults under the data layers' shared names (`color` for `colorRamp`).
  - `property` on its own weights each point by its value. `weight`, `radius`, `intensity` and `opacity` also take MapLibre expressions.
- Introduces `PolygonLayer`, a stateful layer of polygons and the successor to `helpers.addPolygon`, with its style options and defaults under the data layers' shared names (`color` for `fillColor`, `opacity` for `fillOpacity`).
  - `color` is required, or a `pattern` image URL in its place. A pattern that fails to load falls back to `color`, and is tried again when `pattern` is set again.
  - `outline` and `glow` turn on with `true`, or with an object of values over their defaults. The outline can sit on, inside or outside the edge, and be dashed.
  - Draws polygons, and fills lines as rings closed back to their start. Points are skipped.
- Introduces `LineLayer`, a stateful layer of lines and the successor to `helpers.addPolyline`, with its style options and defaults under the data layers' shared names (`color` for `lineColor`, `width` for `lineWidth`, …).
  - `color` is required. `width` also takes `PropertyValues`, read at `property`.
  - `dash` takes `true`, `"dashed"`, `"dotted"`, an array of dash and gap lengths, or a `"__ _"` string. `outline` (a solid casing beneath) and `glow` turn on with `true`, or with an object of values over their defaults.
  - Draws lines, and polygons' rings as lines. Points are skipped.
- Data layers take GPX and KML, as content or as the URL of a `.gpx` or `.kml` file, converted to GeoJSON. A URL is fetched through the map's `transformRequest`, as GeoJSON URLs are, and a failed fetch fires `error`.
- Data layers fade in and out at the edges of their zoom range, over a `fade` span set in the constructor or with `setZoomRange()`, so a heatmap can cross-fade into a `PointLayer` drawn from its source.
- Data layers can share another data layer's source, given as their `data`, loading the data once per map.
- Data layers fire `stylechange`, `zoomrangechange` and `visibilitychange` once a change shows on the map, `add` and `remove` when added to or removed from a map, and `move` when moved.
- `map.moveLayer()` moves a data layer together with the style layers it draws through, and a layer added or moved before a data layer goes beneath all of them.
- Adds `map.addMissingStyleImageResolver()` and `map.removeMissingStyleImageResolver()`, so several missing-image resolvers can run side by side. A resolver set with `setMissingStyleImageResolver()` is tried after them, rather than replacing them.
- Adds cropping the image of `ImageViewer` with a cutline: a polygon on the image, in image pixels. The outside of the cutline can be hidden or have overlay.
- `getAdaptiveColorsForStyle()` and `map.getAdaptiveColorsForCurrentStyle()` now name the style's colours by role: `primary`, `secondary`, `tertiary` and `outline`. The marker-part names `innerColor`, `outerColor`, `contentColor` and `outlineColor` are still returned but deprecated, as the default `maptiler` marker uses the colours the other way round.

### 🐛 Bug Fixes
- Fixes `setLanguage()` called shortly after another language change never being applied. It waited for the map to finish reloading the labels' tiles, and then for a style event that only fires as that reload starts. It now applies straight away once the style has loaded, so `getPrimaryLanguage()` also returns the new language right after.
- Fixes `enableTerrain()` (or `terrain: true`) throwing "Style is not done loading." when the map container is resized before the style has loaded
- Fixes `enableTerrain()` not enabling terrain when called while a new style set with `setStyle()` is still loading
- Fixes `anchor` on `Marker`s with a built-in shape: the automatic offset that puts the shape's tip on the coordinate was added on top of the anchor, so `anchor: "bottom"` lifted the tip by half the marker's height. An explicit `anchor` now turns the automatic offset off, as an explicit `offset` does, and places the marker's box like a MapLibre marker.
- Removes the `Marker` `visible` option from the public types. It was never implemented and had no effect.
- Fixes `Marker`s with a custom `element` getting the default `maptiler` shape's inverted colours. Unless set, `--marker-inner-color`, `--marker-outer-color` and `--marker-content-color` now follow the ordinary palette (inner = fill, outer = body or border).
- Types `Marker` `priority` as a number only and removes the `MarkerPriorityExpression` type. Expression priorities were never evaluated and counted as `0`.
- Fixes `new Marker(options)` not compiling when `options` is typed as `MapTilerMarkerOptions` or `MapTilerMarkerSVGOptions | MapTilerMarkerElementOptions`.
- Fixes `Marker`s with a custom `element` ignoring `rotation` and `scale` (the options, `setRotation()` and `setScale()`, transitions, and the enter, exit and idle animations). MapLibre overwrote the transform on the element when it positioned the marker. The SDK now applies the rotation, scale and lift to the element after MapLibre's positioning transform, and also sets them as the read-only CSS custom properties `--marker-rotation` (`deg`), `--marker-scale-x`, `--marker-scale-y` and `--marker-lift` (`px`). The element stays the marker's root, which `getElement()` returns.
- Fixes markers drawn at sea level, under the terrain and faded as covered, when terrain is enabled through the SDK (`terrain: true`, `enableTerrain()`, the terrain control or `setTerrainExaggeration()`). Since MapLibre 6.16, elevation lookups use their own copy of the terrain exaggeration, which the SDK animation left at 0. `queryTerrainElevation()`, `project()`, `setAltitude()` markers and ground lines are fixed too, and `getTerrain()` now returns the exaggeration in use.
- Fixes space, halo and the `ImageViewer` cutline overlay logging "Shader compilation error: null" and throwing "Cannot compile shader" when added on a map whose WebGL context is lost, for example when several maps are on one page. They now skip their setup, and are drawn again once the context is restored.
- Fixes `ImageViewer` letting the image be panned out of view past its north-west corner. The image now keeps to the same panning limits on every side: each edge can be panned at most to the centre of the viewport, at any zoom.

### ⚙️ Others
- Deprecates `helpers.addPoint` in favour of `PointLayer`, `helpers.addHeatmap` in favour of `HeatmapLayer`, `helpers.addPolygon` in favour of `PolygonLayer`, and `helpers.addPolyline` in favour of `LineLayer`.
- Bumps `maplibre-gl` to 6.16.0.
- Bumps `@maptiler/client` to 3.4.1, which deprecates the `AI` map style variant.
- Adds "create custom marker" and "remove custom markers" to the markers playground, to check the colours, rotation, scale and focus of custom element markers.

## 5.0.0

### ⚠️ Breaking changes
- Upgrades MapLibre GL JS to v6, which is ESM-only. See the [MapLibre changelog](https://github.com/maplibre/maplibre-gl-js/blob/main/CHANGELOG.md) for changes to the MapLibre API itself.
- The MapLibre worker is now loaded from a separate file, which most bundlers do not emit on their own:
  - The npm (ES) build loads the worker matching its version from the MapTiler CDN by default, unless a worker URL has already been set with `setWorkerUrl`. Sites with a Content Security Policy need `worker-src 'self' blob: https://cdn.maptiler.com`.
  - The UMD build ships `maplibre-gl-worker.mjs` and `maplibre-gl-shared.mjs` next to `maptiler-sdk.umd.min.js`. When self-hosting the UMD bundle, these files must be served alongside it.
- The `rtlTextPlugin` map option has been removed. MapLibre now shapes right-to-left text natively. `setRTLTextPlugin` is still re-exported for custom plugins, but is deprecated by MapLibre.
- The deprecated internal MapLibre types previously re-exported from `ml-types` have been removed from the public API.
- MapLibre classes (`Popup`, `GeolocateControl`, sources, controls, handlers, etc.) are now re-exported directly from MapLibre instead of through SDK wrapper classes. The SDK `Map` is accepted by them as is.
- `Marker` is now the new MapTiler marker (see below). The plain MapLibre marker is still available as `MarkerMLGL`. Coming from the MapLibre marker:
  - The `color` option is replaced by `innerColor`, `outerColor`, `contentColor` and `outlineColor`.
  - `scale` is a 2D vector, `[x, y]`.
  - `marker.addTo(map)` is deprecated in favour of `map.addMarker(marker)`.
- `MaptilerGeolocateControl` now fires a MapLibre `GeolocateEvent` instead of a DOM `Event` for `trackuserlocationend`.

### ✨ Features and improvements
- Introduces MapTiler Markers: a new `Marker` designed for MapTiler maps, built on the MapLibre marker.
  - Built-in shapes and sizes, with text, image or custom HTML content.
  - Colours that adapt to the active MapTiler style and update when the style changes.
  - Collision handling: overlapping markers can stay visible, hide, or shrink to a dot behind higher-priority markers.
  - Hover, focus, press and drag states, smooth transitions when properties change, and enter, idle and exit animations.
  - Experimental altitude: raise markers above the ground or sea level, with an optional line down to the ground.
  - Markers are managed through the map with `map.addMarker()`, `map.getMarker()` and `map.removeMarker()`.
- Adds `getAdaptiveColorsForStyle(styleId)` and `map.getAdaptiveColorsForCurrentStyle()`, returning the default marker colours of a style.
- Adds bundler helper entry points that set the MapLibre worker URL from a locally bundled worker:
  - `@maptiler/sdk/vite-worker` for Vite
  - `@maptiler/sdk/webpack-worker` for webpack
  - `@maptiler/sdk/next-worker` and `withMaptilerWorker` from `@maptiler/sdk/next` for Next.js
- Adds a self-contained ES module build on the MapTiler CDN, `maptiler-sdk.min.mjs`, to import the SDK straight from a browser without a bundler:
  - `import { Map, config } from "https://cdn.maptiler.com/maptiler-sdk-js/v<version>/maptiler-sdk.min.mjs";`
  - All dependencies, MapLibre included, are bundled, and the MapLibre worker is loaded from the same folder. When self-hosting it, `maplibre-gl-worker.mjs` and `maplibre-gl-shared.mjs` must be served alongside it, as for the UMD build.
  - As with the UMD bundle, sites with a Content Security Policy need `worker-src 'self' blob: https://cdn.maptiler.com`.
- SDK custom events (e.g. `ready`, `loadWithTerrain`, `projection.change`) are now typed in `on`, `once`, `off` and `fire`. Adds the `MaptilerMapEventType` and `MapEventTypeSDK` types.
- Events of `CubemapLayer` (`cubemaplayer:*`), `RadialGradientLayer` (`radialgradientlayer:*`) and `ImageViewerMarker` are now typed.
- Default style is now Streets v4 (`MapStyle.STREETS`). Creating a map without a `style` no longer logs a warning.
- Adds Routing API module (directions), including session-based billing.

### 🐛 Bug Fixes
- Fixes `ImageViewer` event types under MapLibre 6, where listeners typed with `ImageViewerEvent` were rejected by `on`, `once` and `off`.
  - `ImageViewer` is now typed over an event map, `ImageViewerEventType`, and `ImageViewerEvent` extends MapLibre's `Event`.
  - `imagevieweriniterror` is typed separately as `ImageViewerInitErrorEvent`, carrying `{ error: Error }`.
  - `imageviewerready`, `beforeremove` and `error` listeners now receive the `ImageViewerEvent` instance itself, rather than a plain copy.
- Fixes the target of MapLibre events (`load`, `click`, `move`, …) on the SDK `Map` being typed as MapLibre's `Map`, which rejected listeners using SDK members such as `telemetry` or `getSpace()`.
  - `on`, `once` and `off` now type every event's target as the SDK `Map`, layer events included.
  - Adds the `MapEventSDK` and `MapLayerEventSDK` types, for typing listeners by event name.
- Moves `eslint-plugin-compat` from `dependencies` to `devDependencies`. It's only used to lint the SDK, but installing the SDK pulled ESLint and its dependencies into consumers' production dependency trees, where `npm audit --omit=dev` reported their advisories ([#392](https://github.com/maptiler/maptiler-sdk-js/issues/392)).
- Fixes an `error` event, `Cannot remove non-existing layer "Halo Layer"`, fired on map load when a halo is enabled through the `halo` map option or the style metadata.
  - The `Minimap` no longer inherits the parent map's `space` and `halo` options.
- Fixes `setLanguage` replacing whole `text-field` expressions, which dropped everything but the name from labels, e.g. airport codes (Streets v4), peak elevations (Topo v5, Winter v4) and zoom-dependent label content ([RD-2470](https://maptiler.atlassian.net/browse/RD-2470)).
  - Only the name lookups (`["get", "name"]`, `["get", "name:xx"]`) of the expression are now replaced, the rest of it is kept.

### ⚙️ Others
- Bumps `maplibre-gl` to 6.11.2 and `@maplibre/maplibre-gl-style-spec` to 26.
- Bumps `@maptiler/client` to 3.3.0.
- Removes backported sanitization fixes in favour of MapLibre's implementation.
- Switches internal `maplibre-gl` imports to named imports.
- Documents worker setup per bundler, CSP requirements, self-hosted UMD worker files and TypeScript `moduleResolution` in the README.
- Updates dependencies to resolve `npm audit` vulnerabilities, including dev dependency bumps to `vitest` 5, `@vitest/web-worker` 5, `vite-plugin-dts` 5 and `lint-staged` 17.
- Telemetry now reports the SDK build format (`umd`, `esm-cdn`, `es` or `dev`) as `buildFormat`.
- Restructures the in-repo demos into short examples grouped by topic, showcases and playgrounds, each with metadata (type, topics, SDK version it was created with and last checked against), listed in a README index generated from the metadata and checked in CI. Their controls use `lil-gui` (new dev dependency), and a console panel shows their console output on the page, both in a column at the top left with the performance stats. They read the MapTiler API key from `VITE_MAPTILER_API_KEY` in a git-ignored `.env.local` file, which the dev server warns about at startup when missing. The `@maptiler/3d` dev dependency, used by a demo only, is removed.

## 4.2.1

### 🐛 Bug Fixes
- BACKPORT: Fixes attributions not being fully sanitized, which let a style or TileJSON from an untrusted source run scripts or alter the page through its attribution. The attribution sanitizing is ported from MapLibre GL JS v6.16.0.
  - Removing a dangerous attribute no longer skips the attribute that follows it, which let every second attribute, such as an `onerror` handler or a `javascript:` link, through (fixed in MapLibre GL JS v6.4.1).
  - Attributions are now sanitized with an allow list of elements, attributes and URL protocols (fixed in MapLibre GL JS v6.11.1).
  - Each attribution is sanitized on its own, so markup left open in one no longer wraps the others (fixed in MapLibre GL JS v6.12.0).
  - Applies to the attribution control the map adds by default, as well as to `AttributionControl` and `AttributionControlMLGL`.

## 4.2.0

### ✨ Features and improvements
- Adds support for EU-based MapTiler Cloud server
  - Adds `config.useEuEndpoints` to route all MapTiler Cloud requests through the EU-based `api.maptiler.eu` host instead of the default `api.maptiler.com`.
  - Adds read-only `config.apiHost` and `config.apiURL`, exposing the host and base URL currently in use.
  - Every MapTiler Cloud URL built by the SDK now follows the configured host, including the logo control, telemetry, the terrain source, space cubemap images, the image viewer, and the dataset URLs resolved from a UUID in the `addPolyline`, `addPolygon`, `addPoint` and `addHeatmap` helpers.

### 🐛 Bug Fixes
- Fixes a bug in halo where a mismatch between the layer added to the map and the layer added to the `.halo` field were different instances, causing a runtime error.

### ⚙️ Others
- Bumps `@maptiler/client` to 3.1.0

## 4.1.0

### ✨ Features and improvements
- Adds experimental tile prefetching to reduce rendering latency during camera animations (`flyTo`, `panTo`, `easeTo`, `fitBounds`, `zoomTo`).
  - Enable with `useExperimentalTilePreloading: true` on map options.
  - Pass `experimental_preload` in any camera animation options object to prefetch tiles before the animation starts.
  - Three standalone methods for manual prefetching: `experimental_preloadTilesForBounds`, `experimental_preloadTilesForCameraPositions`, `experimental_preloadTiles`.
  - Global tuning via `config.experimental_defaultPathSampleSteps` and `config.experimental_defaultWorkerCount`.

### 🐛 Bug Fixes
- Fixes `helpers.addPolyline` string data handling
  - It now correctly parses any string input (passed directly or fetched via URL) as GeoJSON, GPX, KML.
  - It is no longer needed to provide URL with a supported filename extension, format is autodetected.

### ⚙️ Others
- Bumps maplibre-gl-js to v5.24

## 4.0.2

### ✨ Features and improvements
- None

### 🐛 Bug Fixes
- Passes `options.canvasContextAttributes` to WebGL support check to ensure the check creates context with the same options that the real rendering context uses.
- Fixes [RD-1903](https://maptiler.atlassian.net/browse/RD-1903), highway shield labels (and some other text) showing road names or no text instead of route numbers when language is explicitly set to "auto".
- Fixes a bug where two Space layers are added when initialising the map, leading to errors being thrown when changing space config.
- Switches from using `crypto.randomUUID` to `uuid` lib in `MaptilerAnimation`, as `.randomUUID` is not available in insecure contexts.

### ⚙️ Others
- Bumps @maptiler/client to latest version.
- Bumps UUID to latest version.

## 4.0.1

### Bug Fixes
- Fixes content of published npm package to contain only necessary files (no change for UMD)

## 4.0.0

### ⚠️ Breaking changes
- The `enableGlobeProjection` method has been removed, use  `map.setProjection("globe", { persist: true })` instead.
- The `enableMercatorProjection` method has been removed, use  `map.setProjection("mercator", { persist: true })` instead.
- The following types and interfaces, originally re-exported from MapLibre, have been remove from the public API:
   `DragMovementResult` `DragPanResult` `DragRotateResult` `DragPitchResult` `DragRollResult` `DragMoveHandler` `MousePanHandler` `MouseRotateHandler` `MousePitchHandler` `MouseRollHandler` `PropertyValue` `Uniform` `Config` `SerializedObject` `Serialized` `ViewType` `StructArrayMember` `SerializedStructArray` `SymbolInstance` `TextAnchorOffset` `ErrorLike` `CrossfadeParameters` `TimePoint` `CrossFaded` `TransitionParameters` `PossiblyEvaluatedValue` `Size` `SpriteOnDemandStyleImage` `PreparedShader` `SerializedFeaturePositionMap` `FeaturePosition` $`ObjMap` `UniformValues` `UniformLocations` `UniformBindings` `Segment` `HeatmapPaintProps` `HeatmapPaintPropsPossiblyEvaluated` `BlendFuncConstant` `BlendFuncType` `BlendEquationType` `ColorMaskType` `CompareFuncType` `DepthMaskType` `DepthRangeType` `DepthFuncType` `StencilFuncType` `StencilOpConstant` `StencilOpType` `TextureUnitType` `ViewportType` `StencilTestGL` `CullFaceModeType` `FrontFaceType` `SerializedGrid` `IntersectionResult` `None` `Partial` `Full` `IBoundingVolume` `TileResult` `GlyphMetrics` `Rect` `SymbolLayoutProps` `SymbolLayoutPropsPossiblyEvaluated` `SymbolPaintProps` `SymbolPaintPropsPossiblyEvaluated` `SymbolQuad` `SizeData` `SingleCollisionBox` `CollisionArrays` `SymbolFeature` `SortKeyRange` `Entry` `PoolObject` `RenderPass` `PainterOptions` `RenderOptions` `TerrainData` `PointProjection` `IndexToPointCache` `ProjectionCache` `SymbolProjectionContext` `ProjectionDataParams` `CoveringTilesDetailsProvider` `ITransformGetters` `ITransformMutators` `IReadonlyTransform` `ITransform` `QueryParameters` `QueryResults` `QueryResultsItem` `DEMEncoding` `CircleGranularity` `TileParameters` `WorkerTileParameters` `WorkerDEMTileParameters` `OverlapMode` `QueryResult` `GridKey` `PlacedCircles` `PlacedBox` `FeatureKey` `TextAnchor` `CollisionGroup` `VariableOffset` `TileLayerParameters` `BucketPart` `CrossTileID` `QueryRenderedFeaturesOptionsStrict` `TileState` `FeatureStates` `LayerFeatureStates` `CircleLayoutProps` `CircleLayoutPropsPossiblyEvaluated` `CirclePaintProps` `CirclePaintPropsPossiblyEvaluated` `FillLayoutProps` `FillLayoutPropsPossiblyEvaluated` `FillPaintProps` `FillPaintPropsPossiblyEvaluated` `FillExtrusionPaintProps` `FillExtrusionPaintPropsPossiblyEvaluated` `HillshadePaintProps` `HillshadePaintPropsPossiblyEvaluated` `ColorReliefPaintProps` `ColorReliefPaintPropsPossiblyEvaluated` `ColorRampTextures` `LineClips` `GradientTexture` `LineLayoutProps` `LineLayoutPropsPossiblyEvaluated` `LinePaintProps` `LinePaintPropsPossiblyEvaluated` `TypedStyleLayer` `BinderUniform` `AttributeBinder` `UniformBinder` `SkyProps` `SkyPropsPossiblyEvaluated` `TerrainPreludeUniformsType` `ProjectionPreludeUniformsType` `DrawMode` `ClearArgs` `TextureFormat` `TextureFilter` `TextureWrap` `EmptyImage` `DataTextureImage` `TextureImage` `Pattern` `LightPosition` `LightProps` `LightPropsPossiblyEvaluated` `ProjectionGPUContext` `TileMeshUsage` `Projection` `BucketParameters` `PopulateParameters` `IndexedFeature` `BucketFeature` `QueryIntersectsFeatureParams` `GeoJSONWorkerOptions` `LoadGeoJSONParameters` `RTLPluginStatus` `PluginState` `ClusterIDAndSource` `GetClusterLeavesParams` `GeoJSONWorkerSourceLoadDataResult` `RemoveSourceParams` `UpdateLayersParameters` `GetImagesParameters` `GetGlyphsParameters` `GetGlyphsResponse` `GetImagesResponse` `ActorTarget` `MessageData` `ResolveReject` `MessageHandler` `MapControlsDeltas` `CameraForBoxAndBearingHandlerResult` `EaseToHandlerOptions` `EaseToHandlerResult` `FlyToHandlerOptions` `FlyToHandlerResult` `ICameraHelper` `EventInProgress` `EventsInProgress` `DragRotateHandlerOptions` `WebGLSupportedVersions` `CompleteMapOptions` `GeoJSONSourceOptions` `VectorTileSourceOptions`
- Legacy browser compatibility code targetting pre-2016 browsers and IE11 was removed from MapLibre GL JS

### ✨ Features and improvements
- Adds session-based billing to geocoding module
- Planet V4 Base map styles are now the default styles when used in `MapStyle`. V2 Map styles are still available under the `_V2` suffix.
- Adds new value `compact: "auto"` to `attributionControl` options that collapses an attribution control on narrow maps.

### 🐛 Bug Fixes
- Fix for language switching in older styles [RD-611](https://maptiler.atlassian.net/browse/RD-611)
- Fixes discrepancies in `AttributionControlOptions` type, only object or undefined allowed
- Fixes a bug where enabling terrain sometimes happened only after map has been moved

### ⚙️ Others
- Bumps `@maptiler/client` to 3.0.0
- Bumps MapLibre GL JS to 5.21.1
- Bumps MapLibre Style Spec to 24.7.0

## 3.11.1

### ✨ Features and improvements
- None

### 🐛 Bug Fixes
- Adds a fix to prevent `requestIdleCallback` iife polyfill from failing on non-browser imports of the SDK.

### ⚙️ Others
- None

## 3.11.0

### ✨ Features and improvements
- Adds the new `MapTilerAnimation` module and associated helpers for creating and managing animations, lerping between values and 'smoothing' arrays.
- Adds the new `AnimatedRouteLayer` module and associated helpers for animating camera movement along GeoJSON features paths.
- Adds better validation of space specifications in CubemapLayer
- Adds new signature to `Map.setProjection` that allows to use just `"globe"` and `"mercator"` instead of projection specification object
- Adds new option to `Map.setProjection` that allows it to persist the projection even after style change (like `Map.enableGlobeProjection` and `Map.enableMercatorProjection` do)
- Adds new method `Map.forgetPersistedProjection` that forgets a persisted projection
- Bumps MapLibre to version 3.16.0
- Bump MapLibre Style Spec to 24.4.1

### 🐛 Bug Fixes
- Fixes a bug where `map.getProjection()` did not return a value when default projection was used.
- Fixes bugs in space and halo where precedence of constructor options vs remote styles was not enforced correctly.
- Fixes a bug where space would not load correctly if a new remote style spec was undefined.
- Fixes some bugs in `AnimatedRouteLayer` and `animation-helpers.ts` where the first and final points in a list of coordinates were removed during path smoothing.
- Fixes a bug on Safari where requestIdleCallback is not supported.
- Fixes a bug on `ImageViewer` where initialising would time out on Safari.

### ⚙️ Others
- Better e2e Test coverage for Space & Halo
- Deprecates `Map.enableGlobeProjection` and `Map.enableMercatorProjection` in favour of `Map.setProjection` with `persist` option set to `true`
- Fixes a typo in ImageViewer typedefs

## 3.10.2
### ✨ Features and improvements
- None

### 🐛 Bug Fixes
- Fixes a merge artefact where a call to enableRTL was removed, disabling rtl text by default. Re-enables RTL by default and adds e2e tests.

### ⚙️ Others
- None

## 3.10.1

### ✨ Features and improvements
- MapLibre GL dependency was updated to `5.14`
  - Types that were removed in a minor version of MapLibre GL, breaking semver, were moved into MapTiler SDK to not break compatibility for MapTiler SDK users
  - Overpanning and underzooming patch for `ImageViewer` was updated to use a new standard MapLibre GL approach instead of monkey-patching it

### 🐛 Bug Fixes
- Reworks `setStyle` logic for halo and space
- Fixes bug where remote styles where not updating halo / space specs.

### ⚙️ Others
- Adds clearer type docs for `mapTilerLogo` constructor option.
- Add console.info informing SDK consumers of current version.

## 3.10.0
### ⚠️ Warning This version is deprecated use 3.10.1 instead

## 3.9.0

### ✨ Features and improvements
- Additions and improvements to ImageViewer
 - ImageViewer `set` methods now return the ImageViewer instance for chaining.
 - `ImageViewer.destroy()` added for cleanup of internal resources and removal of listeners.
 - `ImageViewer.getImageMetadata()` returns the imagedata for the image being viewed.
 - `ImageViewer.getImageBounds()` returns the current bounds of the viewport in image pixels (note: _not_ screen pixels, image pixels are pixels in relation to the intrinsic image size, not it's size on the screen).
 - `ImageViewer.fitImageBounds(bounds)` fits the viewer to `bounds`.
 - `ImageViewerMarker` class added. `ImageViewer`can now have markers positioned in image pixels.
 - `ImageViewer` now has the `getCanvas` method to retrieve the `HTMLCanvasElement`used by the viewer.
 - Exports `ImageMarkerEvents` type.
 - Configs passed to `setSpace` and `setHalo` are now validated ahead fo time.


### 🐛 Bug Fixes

- Fixes a bug where `setStyle(<JSON>)` would not update.
- Fixes a bug where `map.getProjection()` did not return a value when default projection was used
- Fixes a bug where "Style Not Done Loading" error is thrown when an Image is used in conjunction with Spacebox.
- Fixes a bug where switching between remote styles causes flickering in Halo.
- Fixes a bug where Webgl would throw a texture error when two maps are rendered on the page due to a race condition loading images.

### ⚙️ Others
- Right to left text is now opt-out. `rtlTextPlugin` can be passed in the constructor options to opt-out of installing the RTL text-plugin or install a different RTL text-plugin. Without this option the behaviour will remain the same.
- Version bunp of @maptiler/client to 2.6.0

## 3.8.0

### ✨ Features and improvements
- Adds a new `ImageViewer` class for viewing tiled non-georeferenced images from MapTiler Engine in the same way you would a map. See [the docs](https://docs.maptiler.com/sdk-js/examples/image-viewer/) for more info.
- Adds `enableHaloAnimations`, `enableSpaceAnimations`, `disableHaloAnimations`, `disableSpaceAnimations` to Map instance for toggling halo and space animations.
- Adds custom controls that can be styled however you wish and can do whatever you need, in both declarative (auto-detected) and programmatic way. See [the section in the readme](https://github.com/maptiler/maptiler-sdk-js#-custom-controls) for more info.

### 🐛 Bug Fixes
- Fixes a bug on `halo` where sharp edged stops cause noise to surface when scaled down.
- Fixes bug where space would not load correctly when style is a URI.
- Fixes a bug in the UMD module where space crashes when only a color is set.
- Fixes a bug when `space: true` and no style is passed, `space` becomes unset.


⚙️ Others
- Removes superfluous dependencies from package.json

## 3.7.0

### ✨ Features and improvements
- Version Bump @maptiler/client to 2.5.0 adding `at`, `batch`, `computeOn`, `canParsePixelData` functions for working with elevations.

### 🐛 Bug Fixes
- Includes workaround where internal event is not fired correctly and causes breaking of space box.

### Others
- None

## 3.6.1

### ✨ Features and improvements
- None 

### 🐛 Bug Fixes
- Fixes a bug that breaks spacebox when projection is changed in style.json

### Others
- None

## 3.6.0

### ✨ Features and improvements
- None 

### 🐛 Bug Fixes
- Fixes bug where terrain does not load when `map.enableTerrain()` is called directly after `.flyTo`
- Adds `StyleDefinitionWithMetadata` as an accepted type to `setStyle` ([#216](https://github.com/maptiler/maptiler-sdk-js/issues/216))
- Adds condition to log calls in `extractCustomLayerStyle` ([#216](https://github.com/maptiler/maptiler-sdk-js/issues/216))
- Fix to spacebox where image was fading in and out when only color was changed.
- Fix to spacebox when, having been set from setStyle, with terrain activated, the map breaks
- Fix to spacebox where changes made via to setStyle were not always being propogated
- Resolved a race condition in `loadCubemapTexture` where WebGL draw calls could occur before all cubemap face textures were fully loaded. Texture setup is now performed only after _all_ cubemap faces have finished loading, rather than processing each face as it loads.

### Others
- None

## 3.5.0
### ✨ Features and improvements
- Now able to include cubemap background images and Earth radial gradient halo via `space` and `halo` in map 
constructor _or_ via `setSpace` or `setHalo` methods _or_ via incoming MT style spec.

### Others
- Version bump client-js to the latest version

## 3.4.1 

### ✨ Features and improvements
- Update Maplibre to 5.6.0

### 🐛 Bug Fixes
- Fix for [RD-900](https://maptiler.atlassian.net/browse/RD-900?atlOrigin=eyJpIjoiOTRjZGRhYjg2Y2JhNGY2NGI2NzM2M2E1MGNkNjBmYWYiLCJwIjoiaiJ9)

### Others
- None

## 3.4.0
### ⚠️ Warning This version is deprecated use 3.4.1 instead

## 3.3.0
### ✨ Features and improvements
- Maplibre-gl version bump to 5.5.0

## 3.2.3
### ✨ Features and improvements
None

### 🐛 Bug Fixes
- Fixes incorrect exports of some types from sdk helper functions.

### 🔧 Others
- Migrates Demos to use vite for better dx

## 3.2.2
### ✨ Features and improvements
None

### 🐛 Bug Fixes
- [RD-902](https://maptiler.atlassian.net/browse/RD-902?atlOrigin=eyJpIjoiNGM2NGQxNzg0ZjEzNGJlMGI3M2Y1YTM3YTIyNjdkMDkiLCJwIjoiaiJ9) Changes to use default import for maplibre-gl as it uses commonjs modules under the hood.

### 🔧 Others
- Adds linting config to check for non default maplibre defaults. Named imports from CJS modules fail on some build pipelines.

## 3.2.1
### ⚠️ Warning
- This version was published in error. Please use `3.2.2` instead.

## 3.2.0
### ✨ Features and improvements
- Updates Maplibre-gl to 5.3.1
- Updates MapTiler Client to 2.3.2

## 3.1.1
### ✨ Features and improvements
None

### 🐛 Bug Fixes
None

### 🔧 Others
Version bump for maptiler-client-js

## 3.1.0
### ✨ Features and improvements
Updates MapTiler Client JS version to include new MapStyles

### 🐛 Bug Fixes
None

### 🔧 Others
None

## 3.0.3
### ✨ Features and improvements
None

### 🐛 Bug Fixes
Fixes a bug that accesses undefined `projection` object in `Map.getProjection` method

### 🔧 Others
None

## 3.0.2
### ✨ Features and improvements
None

### 🐛 Bug Fixes
None

### 🔧 Others
Restructuring of repo, additon of tests to check consistency of library exports.

## 3.0.1
### New Features
- Update Maplibre to v5.0.1


## 3.0.0
⚠️ Please keep in mind that if you use any additional [MapTiler modules](https://docs.maptiler.com/sdk-js/modules/), you must update them to a version that supports MapTiler SDK JS v3.

### ✨ Features and improvements
* Globe projection support
* `MaptilerProjectionControl`  to toggle Globe/Mercator projection

### 🐛 Bug Fixes
* Navigation now relies on `Map` methods instead of `Transform` methods for bearing due to globe projection being available

### 🔧 Others
* Using MapLibre GL JS 5.0.0
* Using MapTiler Client JS 2.2.0


## 2.5.1
### Bug Fixes
- Better control of the status of `monitoredStyleUrls` in Map instance when error is caught (https://github.com/maptiler/maptiler-sdk-js/pull/141)
- Added extra integrity checks on style object when updating language (https://github.com/maptiler/maptiler-sdk-js/pull/142)
- The Geolocate control no longer throwing error when window is lost (issue on Firefox only) (https://github.com/maptiler/maptiler-sdk-js/pull/140)


## 2.5.0
### others
- Update MapTiler Client library to v2.5.0


## 2.4.2
### Bug Fixes
- The language switching is now more robust and preserves the original formatting from the style (`Map.setPrimaryLangage()`) (https://github.com/maptiler/maptiler-sdk-js/pull/134)
### Others
- Now able to GitHub action a beta on NPM from the GH release creation process
- Updated GH action to v4


## 2.4.1
### Bug Fixes
- The class `AJAXError` is now imported as part of the `maplibregl` namespace (CommonJS limitation from Maplibre GL JS) (https://github.com/maptiler/maptiler-sdk-js/pull/129)
- The `Map` constructor can now also take a language as a string (https://github.com/maptiler/maptiler-sdk-js/pull/131)

## 2.4.0
### New Features
- Shows a warning message in the map container if WebGL context is lost
- The event `"webglContextLost"` is now exposed
- The `Map` class instances now have a `.setTerrainAnimationDuration(d: number)` method
- The `Map` class instances now have events related to terrain animation `"terrainAnimationStart"` and `"terrainAnimationStop"`
- expose the function `getWebGLSupportError()` to detect WebGL compatibility
- Adding detection of invalid style objects of URLs and falls back to a default style if necessary.
- Updating to Maplibre v4.7.1


## 2.3.0
### Bug Fixes
- Updating from MapLibre v4.4.1 to v4.7.0. See Maplibre changelogs for [v4.5.0](https://github.com/maplibre/maplibre-gl-js/blob/main/CHANGELOG.md#450), [v4.5.1](https://github.com/maplibre/maplibre-gl-js/blob/main/CHANGELOG.md#451), [v4.5.2](https://github.com/maplibre/maplibre-gl-js/blob/main/CHANGELOG.md#452), and [v4.6.0](https://github.com/maplibre/maplibre-gl-js/blob/main/CHANGELOG.md#460)
- Fixed the elevation shift glitch happening with terrain animation after calling `.easeTo()` (https://github.com/maptiler/maptiler-sdk-js/pull/110)
- The heatmap layer helper missed the `beforeId` option
### New Features
- Updating from MapLibre v4.4.1 to v4.7.0, adding the following features. See Maplibre changelogs for for [v4.5.0](https://github.com/maplibre/maplibre-gl-js/blob/main/CHANGELOG.md#450), [v4.5.1](https://github.com/maplibre/maplibre-gl-js/blob/main/CHANGELOG.md#451), [v4.5.2](https://github.com/maplibre/maplibre-gl-js/blob/main/CHANGELOG.md#452), [v4.6.0](https://github.com/maplibre/maplibre-gl-js/blob/main/CHANGELOG.md#460) and [v4.7.0](https://github.com/maplibre/maplibre-gl-js/blob/main/CHANGELOG.md#470)
### Others
- Updating from MapLibre v4.4.1 to v4.7.0
- Updating `MapTilerGeolocateControl` to match latest Maplibre update (https://github.com/maptiler/maptiler-sdk-js/pull/104)
- Now sourcing language list from `@maptiler/client` (https://github.com/maptiler/maptiler-client-js/pull/42)


## 2.2.2
### Bug Fixes
- No longer using named imports from Maplibre (https://github.com/maptiler/maptiler-sdk-js/issues/99)
- Exporting types with classes for Maplibre types (https://github.com/maptiler/maptiler-sdk-js/issues/99)
### Others
- Bundling now made with ViteJS (no longer Rollup)


## 2.2.1
### Bug Fixes
- The types from classes defined in Maplibre are now exposed more reliably (https://github.com/maptiler/maptiler-sdk-js/pull/98)
### Others
- Loading (lazy) the RTL plugin ealier and outside Map instance to prevent display glitch


## 2.2.0
### New Features
- Displays a message in the map div when WebGL2 is not supported (https://github.com/maptiler/maptiler-sdk-js/pull/92)
- Fails quietly if caching API is not usable (non https, non localhost) (https://github.com/maptiler/maptiler-sdk-js/pull/93)
### Bug Fixes
- Removed `Inflight` as a second degree dependency (https://github.com/maptiler/maptiler-sdk-js/pull/95)
- Removed double export of class+type from Maplibre (https://github.com/maptiler/maptiler-sdk-js/pull/95)
- Fixing the loading of the RTL plugin (https://github.com/maptiler/maptiler-sdk-js/pull/96)
### Others
- Replaced Eslint and Prettier by BiomeJS (ang got rid of tons of dependencies, some were problematic) (https://github.com/maptiler/maptiler-sdk-js/pull/95)
- Fixed many formatting and linting issues pointed by BiomeJS (https://github.com/maptiler/maptiler-sdk-js/pull/95)


## 2.1.0
### New Features
- Update from Maplibre v4.1.3 to v4.4.1 (see Maplibre's [changelog](https://github.com/maplibre/maplibre-gl-js/blob/main/CHANGELOG.md#441))
### Bug Fixes
- Floating buildings, fixed with the above update


## 2.0.3
### Bug Fixes
- Fixed issue in attribution control


## 2.0.2
### Bug Fixes
- Fix for the client-side caching breaking GeoJSON sources [#82](https://github.com/maptiler/maptiler-sdk-js/pull/82)
- Improved attribution management
### Others
- Update to MapLibre GL JS v4.1.3


## 2.0.1
### Bug Fixes
- Bundling issue solved by [#79](https://github.com/maptiler/maptiler-sdk-js/pull/79)


## 2.0.0
### New Features
- Updating with MapLibre GL JS v4.1
- Added client-side caching mechanism for tiles and fonts
### Bug Fixes
- Language switching now only occurs on layers fueled by a MapTiler Cloud source
### Others
- Removed `Map.loadImageAsync()` as MapLibre's `.loadImage()` is now promise based.
- Added all the exports that are now exposed from MapLibre
- Adapted some newly exported classes to make them TypeScript-compatible with the `Map` classes from both MapLibre and MapTiler SDK


## 1.2.1
### New Features
- Elevation lookup at `maptilersdk.elevation` with the function `.at()`, `.batch()` and for geojson payloads. From the update of the MapTiler Client library
- the new `ready` event. Called only once after `load` and wait for all the controls managed by the Map constructor to be dealt with (as one relies on async logic)
- the new Map lifecycle method `.onReadyAsync()` corresponding to a promise-based equivalent of the the `ready` event.
### Bug Fixes
- The index now exposes the geocoding option types from the Client library
### Others
- Update of the Maptiler Client library to v1.8.0 that brings the elevation and math module
- Update with the last version of MapLibre GL JS (v3.6.2)


## 1.2.0
### New Features
- Added the Minimap control https://github.com/maptiler/maptiler-sdk-js/pull/54
- Added vector layer helpers to create easier:
  - point layer (https://github.com/maptiler/maptiler-sdk-js/pull/61)
  - heatmap layer (https://github.com/maptiler/maptiler-sdk-js/pull/61)
  - polyline layer, including parsing from GPX/KML (https://github.com/maptiler/maptiler-sdk-js/pull/51)
  - polygon layer (https://github.com/maptiler/maptiler-sdk-js/pull/56)
- Add the `ColorRamp` class to create and customize color ramps, as well as `ColorRampCollection` with many predefined ones (as part of https://github.com/maptiler/maptiler-sdk-js/pull/61)
- Improved the language management for increased compatibility with [MapTiler Customize](https://cloud.maptiler.com/maps/editor/) (https://github.com/maptiler/maptiler-sdk-js/pull/58)
### Bug Fixes
- Fixed type export (https://github.com/maptiler/maptiler-sdk-js/pull/47)
### Others
- Upgrade to MapLibre v3.5.2 (https://github.com/maptiler/maptiler-sdk-js/pull/63)
- Update of TypeScript configuration `moduleResolution` to `Bundler` (https://github.com/maptiler/maptiler-sdk-js/pull/62)


## 1.1.2
### Bug Fixes
- Now using a fixed version of MapLibre GL. No longer use `^` because this caused issues as MapLibre made minor/patch update that were not backward compatible


## 1.1.1
### Others
- Update to `maplibre-gl@3.1.0`


## 1.1.0
### New Features
- Bringing back Map's `options.transformRequest` and `.setTransformRequest()`
### Bug Fixes
- Fixed the MapTiler logo rel name and its nofollow feature
- Made the few necessary changes acording to updating the ML v3. No braking change for SDK API
### Others
- Updated from `maplibre-gl@3.0.0-pre.4` to `maplibre-gl@3.0.1` (this includes the switch to WebGL2)


## 1.0.12
### New Features
- Added a new language flag `Language.STYLE_LOCK` to force keep the language form the style and prevent any further update. Can be at a sigle map instance level (via constuctor option `language`) or via global config (`config.primaryLanguage`)
### Bug Fixes
- The fallback language was `{name:latin}`, it is now replaced by `{name}`, which is for the local name (present by default for many places while `latin` is less frequent).


## 1.0.11
### Bug Fixes
- Now exporting `MaptilerNavigationControl`
### Others
- Documentation update for `Map`'s `option.maptilerLogo` that was a bit unclear


## 1.0.10
### New Features
- Terrain growing animation on enabling/disabling
- Added `Map` custom event `loadWithTerrain`
- Added `Map` lifecycle methods `.onLoadAsync()` and `.onLoadWithTerrainAsync()`
### Others
- Readme section was added about the event an methods above
- Updated from `maplibre-gl@3.0.0-pre.3` to `maplibre-gl@3.0.0-pre.4`
- Updated from `typedoc@0.23.21` to `typedoc@0.24.4`, which changes slightly the look of the reference documentation.
- Updated from `typescript@4.8.4` to `typescript@5.0.4`
- Updated from `rollup@2.79.0` to `rollup@3.20.6` as well as all the Rollup plugins


## 1.0.9
### New Features
- Added new styles:
  - `MapStyle.STREETS.NIGHT`
  - `MapStyle.WINTER.DARK`
  - `MapStyle.OUTDOOR.DARK`
### Bug Fixes
- If the geolocate option is missing from `Map` constructor, then it's considered `false`
- The instance types for the following MapLibre classes are now fully exported:
  - `NavigationControl`
  - `GeolocateControl`
  - `AttributionControl`
  - `LogoControl`
  - `ScaleControl`
  - `FullscreenControl`
  - `TerrainControl`
  - `Popup`
  - `Marker`
  - `Style`
  - `LngLat`
  - `LngLatBounds`
  - `MercatorCoordinate`
  - `Evented`
  - `AJAXError`
  - `CanvasSource`
  - `GeoJSONSource`
  - `ImageSource`
  - `RasterDEMTileSource`
  - `RasterTileSource`
  - `VectorTileSource`
  - `VideoSource`
  - `MapMLGL`
- The following class have been extended to provide greater compatibility with SDK,s MapL
  - `Popup`
  - `Marker`
  - `Style`
  - `CanvasSource`
  - `GeoJSONSource`
  - `ImageSource`
  - `RasterDEMTileSource`
  - `RasterTileSource`
  - `VectorTileSource`
  - `VideoSource`
  - `NavigationControl`
  - `GeolocateControl`
  - `AttributionControl`
  - `LogoControl`
  - `ScaleControl`
  - `FullscreenControl`
  - `TerrainControl`


## 1.0.8
### Bug Fixes
- Since v1.0.7, the `Map` primary language (when custom) was no longer persistant on style update.


## 1.0.7
### New Features
- The `apiKey` can now be specified in the `Map` constructor (will propagate to `config`)
- The `language` can now be speficifed in the `Map` constructo (will **not** propagete to `config` and will apply only to this specific instance)
- `Map` now has the method `.getSdkConfig()` to retrieve the config object.
- `Map` now has the method `.getMaptilerSessionId()` to retrieve the MapTiler session ID
Both `.getSdkConfig()` and `.getMaptilerSessionId()` are handy for layers or control built outside of the SDK that still need some of the configuration to interact with the server. Those components do not always have access to the internal of the SDK (especially that the config is scoped) but can access to the `Map` instance to which they are added with the implementation of the `.onAdd()` method.


## 1.0.6
### New Features
- Now exposing `MaptilerGeolocateControl` for external initialization if needed
- Now exposing `MaptilerTerrain` for external initialization if needed


## 1.0.5
### New Features
- Terrain elevation is now using MapTiler's `terrain-rgb-v2`


## 1.0.4
### Others
- Improved the geolocate control behavior by not zooming out


## 1.0.3
### Bug Fixes
- Fixed the usage of relative path style JSON (in `Map` constructor and `.setStyle()`)


## 1.0.2
### Bug Fixes
- Fixed the dependency scheme of MapLibre import.


## 1.0.1
### Others
- Reducing the NPM size by ignoring documentation images


## 1.0.0
### Others
- First public version!
