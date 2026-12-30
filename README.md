<img src="images/maptiler-sdk-logo.svg" alt="Company Logo" height="32"/>

# MapTiler SDK JS

The **MapTiler SDK JS** extends MapLibre GL JS, exposes all its features, and adds new ones on top. The SDK is designed to work with the well-established [MapTiler service](https://www.maptiler.com/cloud/), which provides all the data required to fuel a complete web mapping experience: vector tiles, satellite raster tiles, DEM with Terrain RGB, custom styles with an editor, etc.

**Why are we creating a new SDK?** To make things simpler for developers working in the MapTiler ecosystem! With **MapTiler SDK JS**, there is no need to load external plugins for the most basic things, copy-paste complex data source URLs, or look up the syntax to enable 3D terrain every time you start a project. All this is built-in, loaded when needed, or exposed with simple functions. Under the hood, this SDK is opinionated as it's being fed by [MapTiler service](https://www.maptiler.com/cloud/) data, but its MapLibre core makes it 100% compatible with other sources.

In addition, the MapTiler SDK JS provides well-documented and easy-to-use wrapper functions to the [MapTiler API services](https://docs.maptiler.com/cloud/api) such as: geocoding, routing, static maps, geolocation, as well as a search engine for coordinate reference systems and transforming coordinates from one CRS to another.

> 📣 _**Note:**_ If you need <ins>only the API Client library</ins> to use in a headless fashion and without any map display, check out [MapTiler Client JS](https://github.com/maptiler/maptiler-client-js) library for browser and NodeJS.

[![npm](https://img.shields.io/npm/v/@maptiler/sdk?style=for-the-badge&labelColor=D3DBEC&color=f2f6ff&logo=npm&logoColor=333359)](https://www.npmjs.com/package/@maptiler/sdk) ![](https://img.shields.io/badge/-white?style=for-the-badge&logo=javascript)![](https://img.shields.io/badge/-white?style=for-the-badge&logo=typescript)

---

📖 [Documentation](https://docs.maptiler.com/sdk-js/) &nbsp; 📦 [NPM Package](https://www.npmjs.com/package/@maptiler/sdk) &nbsp; 🌐 [Website](https://www.maptiler.com/interactive-maps/) &nbsp; 🔑 [Get API Key](https://cloud.maptiler.com/account/keys/)

---

<br>

<details> <summary><b>Table of Contents</b></summary>
<ul>
<li><a href="#-installation">Installation</a></li>
<li><a href="#-basic-usage">Basic Usage</a></li>
<li><a href="#-related-examples">Examples</a></li>
<li><a href="#-api-reference">API Reference</a></li>
<li><a href="#migration-guide">Migration Guide</a></li>
<li><a href="#-support">Support</a></li>
<li><a href="#-contributing">Contributing</a></li>
<li><a href="#-license">License</a></li>
<li><a href="#-acknowledgements">Acknowledgements</a></li>
</ul>
</details>

<p align="center">
<img src="images/screenshots/lake-louise.jpg" alt="Demo Screenshot" width="80%"/>
<br />
<a href="https://docs.maptiler.com/sdk-js/examples/ts-get-started/">See live interactive demo</a> 
</p>
<br>

## 📦 Installation

```shell
npm install --save @maptiler/sdk
```

⚠️ Please keep in mind that if you use any additional [MapTiler modules](https://docs.maptiler.com/sdk-js/modules/), you must update them to a version that supports MapTiler SDK JS v5.

### Setting up the map worker with a bundler

Since MapLibre GL JS v6, the map runs its background worker from separate files that most bundlers don't pick up on their own.

By default, the SDK installed from npm loads the worker from the MapTiler CDN (`https://cdn.maptiler.com/maptiler-sdk-js/v<VERSION>/`), which works with any bundler. If your site uses a Content Security Policy, it needs `worker-src 'self' blob: https://cdn.maptiler.com`.

To bundle the worker with your app instead (e.g. for offline or intranet use, or a stricter CSP), import the helper for your bundler once, before creating a map:

**Vite**

```ts
import "@maptiler/sdk/vite-worker";
import { Map } from "@maptiler/sdk";
```

For the Vite dev server, also exclude the helper from dependency pre-bundling:

```ts
// vite.config.ts
import { defineConfig } from "vite";

export default defineConfig({
  optimizeDeps: { exclude: ["@maptiler/sdk/vite-worker"] },
});
```

**webpack 5 / rspack**

```ts
import "@maptiler/sdk/webpack-worker";
import { Map } from "@maptiler/sdk";
```

**Next.js** (Turbopack and webpack)

```ts
// next.config.mjs (or `require("@maptiler/sdk/next")` in next.config.js)
import { withMaptilerWorker } from "@maptiler/sdk/next";

export default withMaptilerWorker({
  // your Next.js config
});
```

```tsx
// the client component creating the map
"use client";
import "@maptiler/sdk/next-worker";
import { Map } from "@maptiler/sdk";
```

`withMaptilerWorker` copies the worker files into `public/_maptiler/` on every `next dev` and `next build`, you may want to add that folder to your `.gitignore`.

**Other setups**

Copy `node_modules/@maptiler/sdk/dist/bundler/maplibre-gl-worker.mjs` into your build output (it is self-contained, and works the same with npm, yarn or pnpm), and set the worker URL before creating a map:

```ts
import { setWorkerUrl } from "@maptiler/sdk";

setWorkerUrl("/path/to/maplibre-gl-worker.mjs");
```

### From CDN

From CDN and using the UMD bundle, in the `<head></head>` section of your HTML file:

```html
<script src="https://cdn.maptiler.com/maptiler-sdk-js/<VERSION>/maptiler-sdk.umd.min.js"></script>
<link href="https://cdn.maptiler.com/maptiler-sdk-js/<VERSION>/maptiler-sdk.css" rel="stylesheet" />
```

Or from CDN and using the ES module bundle, importing the SDK from a module script:

```html
<link href="https://cdn.maptiler.com/maptiler-sdk-js/<VERSION>/maptiler-sdk.css" rel="stylesheet" />
<script type="module">
  import { config, Map } from "https://cdn.maptiler.com/maptiler-sdk-js/<VERSION>/maptiler-sdk.min.mjs";
</script>
```

<br>

## 🚀 Basic Usage

### With ES modules

**Recommended for:** advanced applications

```ts
import { config, Map } from "@maptiler/sdk";

// Add your MapTiler Cloud API key to the config
// (Go to https://cloud.maptiler.com/account/keys/ to get one for free!)
config.apiKey = "YOUR_API_KEY";

// Let's say you have a DIV ready to receive a map
const mapContainer = document.getElementById("my-container-div");

// Instantiate the map
const map = new Map({
  container: mapContainer,
});
```

Alternatively, the `apiKey` can be set as Map option instead of in the `config` object. Yet, this will still internally propagate to the `config` object:

```ts
import { Map } from "@maptiler/sdk";

// Let's say you have a DIV ready to receive a map
const mapContainer = document.getElementById("my-container-div");

// Instantiate the map
const map = new Map({
  container: mapContainer,
  apiKey: "YOUR_API_KEY",
});
```

By default, the map will be initialized with the style [streets-v4](https://www.maptiler.com/maps/#style=streets-v4).

Depending on the framework and environment you are using for your application, you will have to also include the CSS file.

For example, with a [NextJS](https://nextjs.org/) app, this can take place at the top of the file `_app.ts/js`:

```ts
import "@maptiler/sdk/dist/maptiler-sdk.css";
```

#### TypeScript

The SDK is fully typed, including the types re-exported from MapLibre GL JS.

The SDK is an ES module whose entry points (such as `@maptiler/sdk/next`) are declared with `package.json` `exports`. TypeScript only reads `exports` with a modern module resolution, so set one of the following in your `tsconfig.json`:

```js
{
  "compilerOptions": {
    // ...
    "moduleResolution": "Bundler", // or "Node16" / "NodeNext"
  }
}
```

With the legacy `"moduleResolution": "Node"` (or `"Node10"`), the main `@maptiler/sdk` types still resolve, but the entry points under `@maptiler/sdk/...` don't get types.

### With CDN

The SDK hosted on our CDN is bundled both as _[Universal Module Definition](https://github.com/umdjs/umd)_ (UMD), `maptiler-sdk.umd.min.js`, and as an ES module, `maptiler-sdk.min.mjs`. Both are standalone and contain all their dependencies. The CDN also serves the style sheet (CSS).

**Recommended for:** simple map integration example and demos

```html
<html>
  <head>
    <title>MapTiler JS SDK example</title>
    <style>
      html,
      body {
        margin: 0;
      }

      #map-container {
        position: absolute;
        width: 100vw;
        height: 100vh;
      }
    </style>

    <!-- Load the SDK CSS -->
    <link rel="stylesheet" href="build/maptiler-sdk.css" />
  </head>

  <body>
    <div id="map-container"></div>

    <script src="build/maptiler-sdk.umd.min.js"></script>

    <script>
      // Add your MapTiler API key to the config
      // (Go to https://cloud.maptiler.com/account/keys/ to get one for free!)
      maptilersdk.config.apiKey = "YOUR_API_KEY";

      const mapContainer = document.getElementById("my-container-div");

      const map = new maptilersdk.Map({
        container: mapContainer,
        style: maptilersdk.MapStyle.STREETS_DARK,
        hash: true,
      });
    </script>
  </body>
</html>
```

With the ES module bundle, the SDK is imported from a module script instead of being exposed as the `maptilersdk` global:

```html
<script type="module">
  import { config, Map, MapStyle } from "https://cdn.maptiler.com/maptiler-sdk-js/<VERSION>/maptiler-sdk.min.mjs";

  config.apiKey = "YOUR_API_KEY";

  const map = new Map({
    container: "map-container",
    style: MapStyle.STREETS_DARK,
    hash: true,
  });
</script>
```

Check out the minimalist code samples in the [demos](demos) directory.

#### Map worker files and Content Security Policy (CSP)

Since MapLibre GL JS v6, the map loads its background worker as two separate files, `maplibre-gl-worker.mjs` and `maplibre-gl-shared.mjs`. The UMD and ES module bundles look for them in the same folder as `maptiler-sdk.umd.min.js` and `maptiler-sdk.min.mjs`. Our CDN serves them there, so when using the CDN without a CSP, there is nothing to set up.

If you **self-host the UMD or ES module bundle**, copy both `.mjs` files next to `maptiler-sdk.umd.min.js` or `maptiler-sdk.min.mjs`. They must be served with a JavaScript content type (e.g. `text/javascript`).

If your site uses a **Content Security Policy**, the worker needs to be allowed:

- **SDK loaded from our CDN**: since the worker comes from another origin, it is started through a `blob:` URL that then loads the worker from the CDN, so both must be allowed. `blob:` alone is not enough:

  ```
  worker-src 'self' blob: https://cdn.maptiler.com;
  ```

- **CSP that cannot allow `blob:`**: host `maplibre-gl-worker.mjs` and `maplibre-gl-shared.mjs` on your own origin (in the same folder) and point the SDK to the worker before creating any map. Then `worker-src 'self'` is enough:

  ```html
  <script>
    maptilersdk.setWorkerUrl("/path/to/maplibre-gl-worker.mjs");
  </script>
  ```

  With the ES module bundle, import `setWorkerUrl` from it and call it the same way.

`setWorkerUrl` is also needed if the UMD bundle is not loaded with a regular `<script src="...">` tag (e.g. concatenated into another file or loaded with AMD/RequireJS), since the worker location is then no longer known.

<br>

## 💡 Related Examples

- [How to use the MapTiler SDK JS](https://docs.maptiler.com/sdk-js/examples/how-to-use/)
- [Maps SDK with TypeScript](https://docs.maptiler.com/sdk-js/examples/ts-get-started/)
- [Built-in map styles](https://docs.maptiler.com/sdk-js/examples/built-in-styles/)

Check out more than 200 [examples and tutorials](https://docs.maptiler.com/sdk-js/examples/)

<br>

## 🗂️ In-repo demos

Runnable demos of the SDK features, kept in `demos/`. They're separate from the docs examples linked above.

### Run the demos

1. Create a `.env.local` file at the root of the repo (git ignores it) with your MapTiler API key: `VITE_MAPTILER_API_KEY=YOUR_KEY`.
2. Run `npm run dev`.
3. Open the printed URL. It lists every demo.

Instead of `.env.local`, you can add `?key=YOUR_KEY` to a demo URL once, and the browser stores the key for all demos. If several keys are set, the demos use the first of: the key in `.env.local`, the key stored in the browser, the `key` URL parameter.

### Kinds of demos

- **Examples** (`demos/examples/<topic>/<name>/`): short, single-use code with minimal dependencies, e.g. "put a marker on the page and style it".
- **Showcases** (`demos/showcases/<name>/`): more involved, with more comments and inline docs, closer to a guide. May use external dependencies, e.g. a UI library.
- **Playgrounds** (`demos/playgrounds/<name>/`): for comparing feature versions, testing or developing features, and recording code "gotchas". May use external dependencies and lots of UI code. Internal: listed on the `npm run dev` page, but not in the list below.

### Add or change a demo

Each demo is a folder with an `index.html`, a `main.ts` and a `meta.json`:

```json
{
  "title": "Styled marker",
  "description": "Puts a marker on the map and sets its shape and colors.",
  "type": "example",
  "topics": ["markers"],
  "createdWith": "5.0.0-rc.4",
  "lastCheckedWith": "5.0.0-rc.4",
  "lastCheckedOn": "2026-10-30"
}
```

- `type` is `example`, `showcase` or `playground`, matching the folder. An example's first topic matches its `<topic>` folder. Playgrounds stay out of the index below, and their `topics` can be empty.
- `createdWith` is the SDK version the demo was created with.
- `lastCheckedWith` and `lastCheckedOn` record the last time someone ran the demo and saw it working. They stay `null` until then.

Values likely to change go in variables right after the imports of `main.ts`, with the same names in every demo, so they can be updated with grep or a script, e.g. `MAP_STYLE`.

Build any controls a demo needs (buttons, dropdowns, sliders, readouts) with [lil-gui](https://lil-gui.georgealways.com), using `createGui()` from `demos/shared/gui.ts`, rather than hand-written HTML. The exception is UI that is the subject of the demo, such as the custom map controls of the controls examples.

Run `npm run demos:index` after adding or changing a demo. It validates the metadata and regenerates the index below. CI fails if the index is out of date.

### Topics

Use only these labels in `topics`. Add a label here before using it.

<!-- demo-topics:start -->
- `3d`
- `animation`
- `color-ramps`
- `controls`
- `errors`
- `events`
- `getting-started`
- `halo`
- `image-viewer`
- `language`
- `markers`
- `performance`
- `requests`
- `routes`
- `sky`
- `space`
- `styles`
- `worldview`
<!-- demo-topics:end -->

### Index

<!-- demos-index:start -->
#### Examples

| Demo | Description | Topics | Created with | Last checked |
| --- | --- | --- | --- | --- |
| [Available color ramps](./demos/examples/color-ramps/available-ramps) | Displays every built-in color ramp, plus rescaled and resampled variants. | `color-ramps` | 3.2.4 | Not yet |
| [Custom controls: declarative](./demos/examples/controls/declarative) | Builds custom map controls from HTML attributes. | `controls` | 3.5.1-rc1 | Not yet |
| [Custom controls: programmatic](./demos/examples/controls/programmatic) | Builds custom map controls from code. | `controls` | 3.8.0-rc.9 | Not yet |
| [Handling WebGL errors](./demos/examples/errors/handling-webgl-errors) | Reacts to a lost WebGL context and shows a warning. | `errors` | 3.2.4 | Not yet |
| [Ready event](./demos/examples/events/ready-event) | Uses the `ready` event to know when the map can be changed safely. | `events` | 3.2.4 | Not yet |
| [Simple map](./demos/examples/getting-started/simple) | A map with the Streets v4 style. | `getting-started` | 5.0.0-rc.4 | Not yet |
| [Image viewer](./demos/examples/image-viewer/image-viewer) | Displays a tiled, non-georeferenced image with markers. | `image-viewer` `markers` | 3.8.0-rc.9 | Not yet |
| [Language changes](./demos/examples/language/language-changes) | Switches the map language at runtime. | `language` | 3.5.1-rc1 | Not yet |
| [Marker altitude](./demos/examples/markers/altitude) | Raises two draggable markers to 1,300 m above sea level over the terrain, with ground lines (experimental). | `markers` | 5.0.0-beta.m-r.1 | Not yet |
| [Styled marker](./demos/examples/markers/styled-marker) | Puts a marker on the map and sets its shape and colors. | `markers` | 5.0.0-rc.4 | Not yet |
| [Marker UI states](./demos/examples/markers/ui-states) | Markers that change their look on hover, focus, press and drag. | `markers` | 5.0.0-beta.m-r.1 | Not yet |
| [Tile preloading: bounds](./demos/examples/performance/tile-preloading-bounds) | Preloads the tiles of a region with `experimental_preloadTilesForBounds`, then jumps there. Toggle preloading off to compare. | `performance` | 4.1.0 | Not yet |
| [Tile preloading: flyTo](./demos/examples/performance/tile-preloading-flyto) | Preloads the tiles along a `flyTo` path with `experimental_preload` before the flight starts. Toggle preloading off to compare. | `performance` | 4.1.0 | Not yet |
| [Transform request](./demos/examples/requests/transform-request) | Changes outgoing map requests with `transformRequest`. | `requests` | 3.2.4 | Not yet |
| [Sky: day](./demos/examples/sky/day) | Configures the sky on a daytime outdoor style. | `sky` | 3.2.4 | Not yet |
| [Sky: night](./demos/examples/sky/night) | Configures the sky on a dark outdoor style. | `sky` | 3.2.4 | Not yet |
| [Space & halo: simple](./demos/examples/space/orbiting-globe) | A globe turning against a starry space background, with the default halo. | `space` `halo` | 5.0.0-rc.4 | Not yet |
| [Layer categories and legend](./demos/examples/styles/layer-categories) | Builds a legend of the style with `getLegend()`, toggles layer categories, and recolors the water with a layer query. | `styles` | 5.2.0 | Not yet |
| [Worldviews](./demos/examples/worldview/worldview-switch) | Switches the worldview, which shows disputed borders and names as a country recognizes them, and jumps to disputed areas. | `worldview` | 5.3.0 | Not yet |

#### Showcases

| Demo | Description | Topics | Created with | Last checked |
| --- | --- | --- | --- | --- |
| [Animated route around Madeira](./demos/showcases/animated-routes) | Animates the camera along a Madeira route with `AnimatedRouteLayer`, with stops and photos. | `animation` `routes` | 3.11.0 | Not yet |
| [Marker animation in the Sahara](./demos/showcases/marker-animation) | Drives two rally car markers around the Erg Chebbi dunes with a single `MaptilerAnimation`, with playback controls. | `animation` `markers` | 5.0.0-rc.4 | Not yet |
| [Space & halo: transitions](./demos/showcases/spacebox-and-halo) | Switches between every space preset, custom cubemap images, space colors and halo gradients on a globe. | `space` `halo` | 3.5.1-rc1 | Not yet |
<!-- demos-index:end -->

<br>

## 📘 API Reference

In addition to the details and examples provided in this readme, check out the [complete API documentation](https://docs.maptiler.com/sdk-js/api/)

### Many styles to choose from

MapTiler teams maintain a few styles that we have decided to expose from the SDK. This has two advantages:

- they are easier to remember, no need to type along style URL
- if we make an update to a style, you will benefit from it without modifying your codebase

Here is how it works:

```ts
import { Map, MapStyle } from "@maptiler/sdk";

// When instanciating a map
const map = new Map({
  container: document.getElementById("my-container-div"),
  style: MapStyle.OUTDOOR, // <-- the shorthand for the outdoor style
});

// Or later on, updating the style
map.setStyle(MapStyle.STREETS.DARK);
```

The styles with a shorthand provided by the SDK are the following:

|           ID            |                                                                 Screenshot                                                                 |                                                                 Comment                                                                 |
| :---------------------: | :----------------------------------------------------------------------------------------------------------------------------------------: | :-------------------------------------------------------------------------------------------------------------------------------------: |
|   `MapStyle.STREETS`    | [![](images/screenshots/style-streets-v4.jpeg)](https://www.maptiler.com/maps/#style=streets-v4&mode=2d&position=13/51.5/-0.123) |                The classic default style, perfect for urban areas.<p>Also available in **dark** and **light** mode.</p>                 |
| `MapStyle.DATAVIZ.DARK` |   [![](images/screenshots/style-dataviz-dark.jpeg)](https://www.maptiler.com/maps/#style=dataviz-dark&mode=2d&position=2.01/38.7/-27.0)    |                     A minimalist style for data visualization.<p>Also available in **color** and **light** mode</p>                     |
|  `MapStyle.SATELLITE`   |      [![](images/screenshots/style-satellite.jpeg)](https://www.maptiler.com/maps/#style=hybrid&mode=2d&position=7.87/24.518/-77.411)      |                                     Only high resolution satellite raster tiles without any labels                                      |
|    `MapStyle.HYBRID`    |       [![](images/screenshots/style-hybrid.jpeg)](https://www.maptiler.com/maps/#style=hybrid&mode=2d&position=9.4/-26.175/122.6631)       |                                 Satellite tile with labels, landmarks, roads ways and political borders                                 |
|   `MapStyle.OUTDOOR`    |     [![](images/screenshots/style-outdoor.jpeg)](https://www.maptiler.com/maps/#style=outdoor&mode=2d&position=11.96/46.02591/7.7273)      |                                     A solid hiking companion, with peaks, parks, isolines and more                                      |
|     `MapStyle.BASE`     |  [![](images/screenshots/style-base-v4.jpeg)](https://www.maptiler.com/maps/#style=base-v4&mode=2d&position=10.95/53.9/14.25)   | A minimalist alternative to `STREETS`, with a touch of flat design.<p>Also available in **dark** and **light** mode.</p> |

<details>
  <summary>Know more about built-in map styles</summary>

MapTiler provides some **reference styles** as well as some **variants** for each. A **reference style** sets some guidelines about what kind of information is displayed, the granularity of the information, and more generally defines a purpose for which this style is the most relevant: street navigation, outdoor adventure, minimalist dashboard, etc. Then, each **reference style** offers a range of **variants** that contain the same level of information and have the same purpose but use different color schemes.

Here is the full list:

- `MapStyle.STREETS`, reference style for navigation and city exploration
  - `MapStyle.STREETS.DARK` (variant)
  - `MapStyle.STREETS.PASTEL` (variant)
- `MapStyle.SATELLITE` reference style satellite and airborne imagery
  - `MapStyle.SATELLITE.DARK` (variant)
- `MapStyle.HYBRID` reference style satellite and airborne imagery with labels
  - `MapStyle.HYBRID.DARK` (variant)
- `MapStyle.OUTDOOR` reference style for adventure
  - `MapStyle.OUTDOOR.DARK` (variant)
- `MapStyle.WINTER` reference style for winter adventure
  - `MapStyle.WINTER.DARK` (variant)
- `MapStyle.DATAVIZ`, the perfect style for data visualization, with very little noise
  - `MapStyle.DATAVIZ.DARK` (variant)
  - `MapStyle.DATAVIZ.LIGHT` (variant)
- `MapStyle.BACKDROP`, great style for data visualization when hillshading matters!
  - `MapStyle.BACKDROP.DARK` (variant)
  - `MapStyle.BACKDROP.LIGHT` (variant)
- `MapStyle.BASE` reference style for minimalist design and general purpose
  - `MapStyle.BASE.DARK` (variant)
  - `MapStyle.BASE.LIGHT` (variant)
- `MapStyle.BRIGHT` reference style for high-contrast navigation
  - `MapStyle.BRIGHT.DARK` (variant)
  - `MapStyle.BRIGHT.LIGHT` (variant)
  - `MapStyle.BRIGHT.PASTEL` (variant)
- `MapStyle.TOPO` reference style for topographic study
  - `MapStyle.TOPO.DARK` (variant)
  - `MapStyle.TOPO.PASTEL` (variant)
  - `MapStyle.TOPO.TOPOGRAPHIQUE` (variant)
- `MapStyle.VOYAGER` reference style for stylish yet minimalist maps (deprecated, with all its variants)
  - `MapStyle.VOYAGER.DARK` (variant)
  - `MapStyle.VOYAGER.LIGHT` (variant)
  - `MapStyle.VOYAGER.VINTAGE` (variant)
- `MapStyle.TONER` reference style for very high contrast stylish maps (deprecated, with all its variants)
  - `MapStyle.TONER.BACKGROUND` (variant)
  - `MapStyle.TONER.LITE` (variant)
  - `MapStyle.TONER.LINES` (variant)
- `MapStyle.OCEAN` reference style with bathymetric highlights
  - `MapStyle.OCEAN.DARK` (variant)
- `MapStyle.LANDSCAPE` reference style terrain map for data overlays and visualisations
  - `MapStyle.LANDSCAPE.DARK` (variant)
  - `MapStyle.LANDSCAPE.VIVID` (variant)
- `MapStyle.AQUARELLE` reference style watercolor map for creative use
  - `MapStyle.AQUARELLE.DARK` (variant)
  - `MapStyle.AQUARELLE.VIVID` (variant)
- `MapStyle.OPENSTREETMAP` (reference style)
  - `MapStyle.OPENSTREETMAP.DARK` (variant)

All reference styles (instances of `ReferenceMapStyle`) and style variants (instances of `MapStyleVariant`) have methods to know the alternative styles and variants that belong to the same reference style (`.getVariants()`). This is handy to provide a default/dark/light alternative color scheme, yet preserving the same level of details as in the reference style. Read more about about [ReferenceMapStyle](https://docs.maptiler.com/sdk-js/api/map-styles/#referencemapstyle) and [MapStyleVariant](https://docs.maptiler.com/sdk-js/api/map-styles/#mapstylevariant).

</details>

---

You can also use classic styles with just a _string_ if you know their MapTiler ID:

```ts
map.setStyle("outdoor-v4");
```

And finally, you can use your own custom styles designed with [our style editor](https://cloud.maptiler.com/maps/). Every custom style is given a unique ID, for instance: `c912ffc8-2360-487a-973b-59d037fb15b8`.

This ID can be provided as such:

```ts
map.setStyle("c912ffc8-2360-487a-973b-59d037fb15b8");
```

Or in its extended form:

```ts
map.setStyle("https://api.maptiler.com/maps/c912ffc8-2360-487a-973b-59d037fb15b8/style.json");
// this could be suffixed with the API token as well
```

And can even be provided in the URI form:

```ts
map.setStyle("maptiler://c912ffc8-2360-487a-973b-59d037fb15b8");
```

### Globe or Mercator projection?

The **Web Mercator projection** [_(Wikipedia)_](https://en.wikipedia.org/wiki/Web_Mercator_projection) has been the go-to standard in cartography since the early days or web mapping. Partly for technical reasons but also because it is great for navigation as well as for showing the entire world in one screen, with no hidden face. That being said, Mercator's heavy distorsion at high latitudes, as well a the discontinuity at the poles can be a limitation for data visualization and has been critisized for providing a biased view of the world.

The **globe projection**, available starting from MapTiler SDK v3, does not suffer from these biases and can feel overall more playful than Mercator. It can be a great choice for semi-global data visualization, especially for data close to the poles, thanks to its geographic continuity.

|               Mercator projection                |               Globe projection                |
| :----------------------------------------------: | :-------------------------------------------: |
| ![](images/screenshots/mercator_projection.jpeg) | ![](images/screenshots/globe_projection.jpeg) |

The choice between Mercator and Globe can be done at different levels and moments in the lifecycle of the map, yet, unless stated otherwise, **Mercator remains the default**.

- In the style, using the `projection` top-level property.  
  This projection is used when the style loads unless it has been overriden by one of the options below.

  ```js
  {
    "version": ...,
    "id": ...,
    "name": ...,
    "sources": ...,
    "layers": ...,

    // Make the style use the globe projection at load time
    "projection": {
      "type": "globe"
    }

    // ...
  }

  // or

  {
    "version": ...,
    "id": ...,
    "name": ...,
    "sources": ...,
    "layers": ...,

    // Make the style use the mercator projection at load time
    "projection": {
      "type": "mercator"
    }

    // ...
  }
  ```

- In the constructor of the `Map` class, using the `projection` option.  
  This overrides the `projection` property from the style (if any) and will persist it if the map style changes later, even if the style contains its own projection.

  ```ts
  const map = new maptilersdk.Map({
    container: "map",
    projection: "globe", // Force a globe projection
  });

  // or

  const map = new maptilersdk.Map({
    container: "map",
    projection: "mercator", // Force a mercator projection
  });
  ```

- Using the built-in methods.  
  This changes the projection for the current style and optionally also persists it if the map style changes later.

  ```ts
  map.setProjection("mercator", { persist: true });
  // or
  map.setProjection("globe", { persist: true });
  ```

  Without persistance, when the style next changes, the projection is reset to a previously persisted projection, or a projection specified in the `Map` options, or a projection specified in `projection` property of the style itself, or the default (Mercator) projection.
  
  ```ts
  map.setProjection("mercator");
  // or
  map.setProjection("globe");
  ```

  The signature built in Maplibre GL JS is also usable, however a style specification other than `"mercator"` or `"globe"` can't be persisted.

  ```ts
  map.setProjection({ type: "mercator" });
  // or
  map.setProjection({ type: "globe" });
  // or
  map.setProjection({ type: ["step", ["zoom"], "vertical-perspective", 3, "mercator"] });
  ```

- Using the `MaptilerProjectionControl`. Not mounted by default, it can easily be added with a single option in the `Map` constructor:

  ```ts
  const map = new maptilersdk.Map({
    container: "map",
    projectionControl: true, // or the position such as "top-left", "top-right",
  }); // "bottom-right" or "bottom-left"
  ```

  This dedicated control will show a globe icon <img src="images/screenshots/globe_icon.png" width="30px"/> to transition from Mercator to globe projection and will show a flat map icon <img src="images/screenshots/mercator_icon.png" width="30px"/> to transition from globe to Mercator projection. The chosen projection persist with future style changes.

- You can also forget the persisted projection. This is the only way how to make projection specified inside style itself work again if `Map` constructor `projection` option was specified, or `map.setProjection(..., { persist: true })` was called, or `MaptilerProjectionControl` was used, starting from the next style change.

  ```ts
  map.forgetPersistedProjection();
  ```

#### Field of view (FOV)

The internal camera has a default vertical field of view [_(wikipedia)_](https://en.wikipedia.org/wiki/Field_of_view) of a wide ~36.86 degrees. In globe mode, such a large _FOV_ reduces the amount of the Earth that can be seen at once and exaggerates the central part, comparably to a fisheye lens. In many cases, a narrower _FOV_ is preferable. Here is how to update if:

```ts
// Ajust de FOV, with values from 1 to 50
map.setVerticalFieldOfView(10);
```

> 📣 _**Note:**_ with the Mercator projection, it is possible to set a FOV of `0`, which yields a true orthographic projection [_(wikipedia)_](https://en.wikipedia.org/wiki/Orthographic_projection), but the globe projection does not allow this.

Here is a table of FOV comparison:
| 01° | 10° | 20° | 30° | 40° | 50° |
| :--------: | :-------: |:-------: |:-------: |:-------: |:-------: |
| ![](images/screenshots/fov_1.jpeg) | ![](images/screenshots/fov_10.jpeg) | ![](images/screenshots/fov_20.jpeg) | ![](images/screenshots/fov_30.jpeg) | ![](images/screenshots/fov_40.jpeg) | ![](images/screenshots/fov_50.jpeg) |

### Globe screenshots

![](images/screenshots/globe_topo_arctica.jpeg)
![](images/screenshots/globe_hybrid.jpeg)
![](images/screenshots/globe_outdoor_alaska.jpeg)
![](images/screenshots/globe_outdoor_emea.jpeg)
![](images/screenshots/globe_outdoor_panamerica.jpeg)

> 📣 _**Note:**_ Terrain is not fully compatible with the globe projection yet so it's better to disable it at low zoom level (from afar) and to choose the Mercator projection at higher zoom level (from up close).

### Centering the map on visitors

It is sometimes handy to center the map on the visitor's location, and there are multiple ways of doing it but for the SDK, we have decided to make this extra simple by using the [IP geolocation](#%EF%B8%8F%EF%B8%8F-geolocation) API provided by [MapTiler Geolocation API](https://docs.maptiler.com/cloud/api/geolocation/), directly exposed as a single option of the `Map` constructor. There are two strategies:

1. `POINT`: centering the map on the actual visitor location, optionally using the `zoom` option (zoom level `13` if none is provided). As a more precise option, if the user has previously granted access to the browser location (more precise) then this is going to be used.
2. `COUNTRY`: fitting the map view on the bounding box of the visitor's country. In this case, the `zoom` option, if provided, will be ignored

Here is how the map gets centered on the visitor's location:

```js
new maptilersdk.Map({
  // ... other options

  geolocate: maptilersdk.GeolocationType.POINT,
});
```

Here is how the map fits the visitor's country bounds:

```js
new maptilersdk.Map({
  // ... other options

  geolocate: maptilersdk.GeolocationType.COUNTRY,
});
```

The `geolocation` options will not be taken into consideration in the following cases:

- if the `center` option is provided, then it prevails
- if the `hash` option is provided with the value `true` **AND** a location hash is already part of the URL. If `hash` is `true` but there is not yet a location hash in the URL, then the geolocation will work.

> 📣 _**Note:**_ if none of the options `center` or `hash` is provided to the `Map` constructor, then the map will be centered using the `POINT` strategy, unless the `geolocate` has the value `false`.

> 📣 _**Note 2:**_ the term _IP geolocation_ refers to finding the physical location of a computer using its _IP address_. The _IP address_ is a numerical identifier of a computer within a network, just like the phone number for a telephone. The _IP geolocation_ is **not** using the GPS of a device and usually provides a precision in the order of a few hundred meters. This precision may vary based on many local parameters such as the density of the network grid or the terrain, this is why it is generally better not to use a zoom level higher than `14`.

### Easy to add controls

The term "control" is commonly used for all sorts of buttons and information displays that take place in one of the corners of the map area. The most well-known are probably the `[+]` and `[-]` zoom buttons as well as the attribution information. Plenty of others are possible and we have made a few easy to add and directly accessible from the `Map` constructor options:

- `navigationControl`
  - Shows the `[+]`, `[-]` and tilt/bearing/compass buttons
  - a boolean or a corner position. Showing on the top-right by default. Hidden if `false`.
- `geolocateControl`
  - Shows an arrow-shaped locate button. When clicked, it adds a marker and centers the map. If clicked again, the marker disappears (unless the map was moved since first clicked)
  - a boolean or a corner position. Showing on the top-right by default. Hidden if `false`.
- `terrainControl`
  - Shows a button to enable/disable the 3D terrain (does not tilt the map)
  - a boolean or a corner position. Hidden by default, showing on top-right if `true`.
- `scaleControl`
  - Shows a distance scale. The unit (`"metric"`, `"imperial"` or `"nautical"`) can be set in the config object `config.unit` (default: `"metric"`)
  - a boolean or a corner position. Hidden by default, showing on bottom-right if `true`.
- `fullscreenControl`
  - Shows a button that toggles the map into fullscreen
  - a boolean or a corner position. Hidden by default, showing on top-right if `true`.

The corner positions possible are:

- `"top-left"`
- `"top-right"`
- `"bottom-left"`
- `"bottom-right"`

**Example:**

```ts
import { Map } from "@maptiler/sdk";

const map = new Map({
  container: document.getElementById("my-container-div"),
  terrainControl: false,
  scaleControl: true,
  fullscreenControl: "top-left",
});
```

### 🧩 Custom Controls

MapTiler SDK JS supports two flexible ways to add custom controls to your map interface. Whether you're building a dynamic application or integrating with static HTML, there's a matching approach for both.

#### Programmatic Controls

Use `map.addControl()` with `MaptilerExternalControl` to register custom UI elements manually. This approach is ideal for dynamic logic, event-driven behavior, or integration with frameworks like React. The control element can be provided either as a reference to the **element itself**, or as its **CSS selector**. Optionally, two callback functions can be provided:

- `onClick` function that is called when the element is clicked, and
- `onRender` function that is called every time the map renders a new state.

Both callbacks receive the active `Map` instance, the associated control element itself, and an event object associated with the original event (`PointerEvent` and `MapLibreEvent` respectively).

##### Example

```ts
const panControl = new maptilersdk.MaptilerExternalControl(
  ".pan-control",
  (map) => map.panBy([10, 10]), // Move southeast on click
  (map, el) =>
    el.classList.toggle(
      // Style based on hemisphere
      "northern-hemisphere",
      map.getCenter().lat > 0,
    ),
);
map.addControl(panControl);

const element = document.createElement("button");
element.textContent = "Pan NW";
map.addControl(
  new maptilersdk.MaptilerExternalControl(
    element,
    (map) => map.panBy([-10, -10]), // Move northwest
  ),
  "top-left",
);
```

##### Behavior Overview

- On add, control element is moved into the map UI
- `onClick` binds user interaction
- `onRender` enables state-based styling or logic
- Control maintains its own DOM context
- On removal, element is returned to its original DOM position (if any) to not interfere with DOM handling of frameworks like React

#### Declarative Controls

Add controls using HTML attributes – no JavaScript required. This is perfect for simple UI setups.

##### Enabling Detection

```ts
const map = new maptilersdk.Map({
  container: "map",
  customControls: true, // or ".custom-ui"
});
```

You can pass `true` to enable detection globally, or a CSS selector to scope it.

##### Declaring Controls

Use `data-maptiler-control` attribute:

```html
<button data-maptiler-control="zoom-in">+</button>
```

Supported values:

| Value               | Description                                      |
| ------------------- | ------------------------------------------------ |
| `zoom-in`           | Zooms in                                         |
| `zoom-out`          | Zooms out                                        |
| `toggle-projection` | Switches Mercator ↔ Globe                       |
| `toggle-terrain`    | Toggles terrain layer                            |
| `reset-view`        | Resets bearing, pitch, and roll                  |
| `reset-bearing`     | Resets bearing only                              |
| `reset-pitch`       | Resets pitch only                                |
| `reset-roll`        | Resets roll only                                 |
| _(empty)_           | Registers control without built-in functionality |

> ⚠️ An error is thrown if an unrecognized value is used.

##### Grouping Controls

Use `data-maptiler-control-group` to group buttons:

```html
<div data-maptiler-control-group>
  <button data-maptiler-control="zoom-in">+</button>
  <button data-maptiler-control="zoom-out">−</button>
</div>
```

Groups are styled and positioned together but don't add functionality themselves. Functional behavior is attached to valid descendant elements.

##### Positioning Controls

Use `data-maptiler-position` to set placement:

```html
<button data-maptiler-control="reset-view" data-maptiler-position="top-left">↻</button>
<div data-maptiler-control-group data-maptiler-position="bottom-right">
  <button data-maptiler-control="zoom-in">+</button>
  <button data-maptiler-control="zoom-out">−</button>
</div>
```

Valid positions: `'top-left'`, `'top-right'`, `'bottom-left'`, `'bottom-right'`

##### Styling with CSS Variables

When declarative controls are enabled, the map container exposes dynamic CSS variables:

| Variable                         | Description                                      | Type            |
| -------------------------------- | ------------------------------------------------ | --------------- |
| `--maptiler-center-lng`          | Longitude of center                              | unitless number |
| `--maptiler-center-lat`          | Latitude of center                               | unitless number |
| `--maptiler-zoom`                | Zoom level                                       | unitless number |
| `--maptiler-bearing`             | Map rotation                                     | unitless number |
| `--maptiler-pitch`               | Pitch angle                                      | unitless number |
| `--maptiler-roll`                | Roll angle                                       | unitless number |
| `--maptiler-is-globe-projection` | `true` if globe is active<br>`false` otherwise   | string          |
| `--maptiler-has-terrain`         | `true` if terrain is active<br>`false` otherwise | string          |

##### Example

```css
.compass-icon {
  transform: rotateX(calc(var(--maptiler-pitch) * 1deg)) rotateZ(calc(var(--maptiler-bearing) * -1deg));
}

@container style(--maptiler-is-globe-projection: true) {
  .projection-icon {
    content: "globe";
  }
}
```

### 3D terrain in one call

<p align="center">
  <img src="images/screenshots/grandcanyon.gif" width="48%"></img>
  <img src="images/screenshots/alps.gif" width="48%"></img>
</p>

Do you want to enable 3D terrain? That's easy now with a single function call:

```ts
// With the default exaggeration factor of 1
map.enableTerrain();

// Or, if you want to boost some volume a little
map.enableTerrain(1.5);
```

The terrain can also be enabled directly from the `Map` constructor, with the options `terrain` (a boolean, `false` by default) and `terrainExaggeration` (a number, `1` by default):

```ts
const map = new Map({
  // some options...
  terrain: true,
  terrainExaggeration: 1.5,
});
```

At any point, you can modify the exaggeration factor:

```ts
map.setTerrainExaggeration(2);
```

Or simply disable it:

```ts
map.disableTerrain();
```

> 📣 _**Note:**_ Keep in mind that setting an exaggeration factor at `0` will result in the same result as disabling the elevation but that terrain RGB tiles will still be fetched in the background.

> 📣 _**Note 2:**_ please be aware that due to the volume and elevation of the map floor in 3D space, the navigation with the terrain enabled is slightly different than without.

By default, enabling, disabling or even just updating the terrain exaggeration will result in a 1-second animation. This is possible to modify with the following `Map` method:

```ts
// Duration in milliseconds
map.setTerrainAnimationDuration(500);
```

#### Terrain events

- `"terrain"` event

As an extension of Maplibre GL JS, MapTiler SDK is also exposing the terrain event `"terrain"`. This event is triggered when a terrain source is added or removed:

```ts
map.on("terrain", (e) => {
  // your logic here
});
```

Since MapTiler SDK adds animation and the terrain data is necessary all along, the `"terrain"` event will be called at the very beginning of the terrain animation when enabling and at the very end when disabling.

- `"terrainAnimationStart"` and `"terrainAnimationStop"` events

With the animation of the terrain, it can sometimes be convenient to know when the animation starts and ends. These two events are made just for that, here are how they work:

```ts
map.on("terrainAnimationStart", (event) => {
  console.log("Terrain animation is starting...");
});

map.on("terrainAnimationStop", (event) => {
  console.log("Terrain animation is finished");
});
```

The `event` argument is an object that contains (among other things) a `terrain` attribute. In the case of `"terrainAnimationStop"`, this terrain attribute is `null` if the animation was about disabling the terrain, otherwise, this is just a propagation of `map.terrain`.

In the following example, we decide to associate the terrain animation with a change of camera, e.g. from clicking on the terrain control:

- when the terrain is enabled, it pops up with an animation and only **then** the camera is animated to take a lower point of view
- when the terrain is disabled, it is flattened with an animation and only **then** the camera is animated to a top view

```ts
map.on("terrainAnimationStop", (e) => {
  map.easeTo({
    pitch: e.terrain ? 60 : 0,
    duration: 500,
  });
});
```

### Halo and Space Options

The `halo` and `space` options allow for enhanced visual customization of the map, especially for globe projections.

#### `halo` (Atmospheric Glow)

The `halo` option adds a gradient-based atmospheric glow around the globe, simulating the visual effect of Earth's atmosphere when viewed from space.

##### Usage:

You can enable a simple halo by setting it to `true`:

```ts
const map = new maptilersdk.Map({
  container: document.getElementById("map"),
  style: maptilersdk.MapStyle.OUTDOOR,
  halo: true,
});
```

For more customization, you can define a radial gradient with scale and stops:

```ts
const map = new maptilersdk.Map({
  container: document.getElementById("map"),
  style: maptilersdk.MapStyle.OUTDOOR,
  halo: {
    scale: 1.5, // Controls the halo size
    stops: [
      [0.2, "transparent"],
      [0.2, "red"],
      [0.4, "red"],
      [0.4, "transparent"],
      [0.6, "transparent"],
      [0.6, "red"],
      [0.8, "red"],
      [0.8, "transparent"],
      [1.0, "transparent"],
    ],
  },
});
```

You can also set the halo dynamically after the map loads:

```ts
map.on("load", () => {
  map.setHalo({
    scale: 2,
    stops: [
      [0.0, "rgba(135,206,250,1)"],
      [0.5, "rgba(0,0,250,0.75)"],
      [0.75, "rgba(250,0,0,0.0)"],
    ],
  });
});
```

To disable state transitions for halo or space:

```ts
map.disableHaloAnimations();
map.disableSpaceAnimations();
```

#### `space` (Background Environment)

The space option allows customizing the background environment of the globe, simulating deep space or skybox effects.

##### Usage

You can enable a simple space background with a solid color:

```ts
const map = new maptilersdk.Map({
  container: document.getElementById("map"),
  style: maptilersdk.MapStyle.OUTDOOR,
  space: {
    color: "#111122", // Dark space-like color
  },
});
```

Alternatively, you can provide a cubemap for a space backround using one of the following methods:

###### Predefined Presets:

- `space`: Dark blue hsl(210, 100%, 4%) background and white stars (transparent background image). Space color changes the background color, stars always stay white.
- `stars` (default): Black background (image mask), space color changes the stars color, background always stays black.
- `milkyway`: Black half-transparent background with standard milkyway and stars. Space color changes the stars and milkyway color, background always stays black.
- `milkyway-subtle`: Black half-transparent background with subtle milkyway and less stars. Space color changes the stars and milkyway color, background always stays black.Black half-transparent background with standard milkyway and stars. Space color changes the stars and milkyway color, background always stays black.
- `milkyway-bright`: Black half-transparent background with bright milkyway and more stars. Space color changes the stars and milkyway color, background always stays black.
- `milkyway-colored`: Full background image with natural space colors. Space color doesn’t change anything (non transparent image).

```ts
const map = new maptilersdk.Map({
  container: document.getElementById("map"),
  style: maptilersdk.MapStyle.OUTDOOR,
  space: {
    preset: "space",
  },
});
```

###### Cubemap Images (Custom Skybox):

```ts
const map = new maptilersdk.Map({
  container: document.getElementById("map"),
  style: maptilersdk.MapStyle.OUTDOOR,
  space: {
    faces: {
      nX: "/path-to-image/nX.png",
      nY: "/path-to-image/nY.png",
      nZ: "/path-to-image/nZ.png",
      pX: "/path-to-image/pX.png",
      pY: "/path-to-image/pY.png",
      pZ: "/path-to-image/pZ.png",
    },
  },
});
```

###### Cubemap Path with image format

This fetches all images from a path, this assumes all files are named px, nx, py, ny, pz, nz and suffixed with the appropriate extension specified in `format`.

```ts
const map = new maptilersdk.Map({
  container: document.getElementById("map"),
  style: maptilersdk.MapStyle.OUTDOOR,
  space: {
    path: {
      baseUrl: "spacebox/transparent",
      format: "png", // Defaults to PNG
    },
  },
});
```

###### Set the space background dynamically:

```ts
map.on("load", () => {
  map.setSpace({
    color: "red",
    path: {
      baseUrl: "spacebox/transparent",
    },
  });
});
```

Note: if `space.color` or `space.<faces | path | preset>` are not explicitly set in the call to `setSpace`, then the previous value will remain for this field.

See [`demos/examples/space/orbiting-globe`](./demos/examples/space/orbiting-globe) for a simple example, and [`demos/showcases/spacebox-and-halo`](./demos/showcases/spacebox-and-halo) for every preset and option.

### `ImageViewer`

MapTiler's `ImageViewer` component allows you to display tiled, non-georeferenced images but interact with them in almost the same way you would if you were displaying map. These can be handy for zoomable non-georeferenced, geographically "inaccurate" maps such as hotel maps, golf courses, theme parks etc. Think pixels instead of lattitudes and longtidues.

```ts
  export type ImageViewerConstructorOptions = {
    imageUUID: string; // the unique UUID of the image object you are displaying
    center?: [number, number]; // the center you want the viewer to init on, defaults to the center of the image.
    container: string | HTMLElement // the container element you want to mount the viewer on
    apiKey: string; // your MapTiler API Key
    zoom?: number;
    maxZoom?: number;
    minZoom?: number;
    bearing?: number;
    debug?: boolean; // whether you want to debug the tiles
  };

  const imageViewer = new ImageViewer({
    container: document.getElementById("map")!, // the container element you want to use
    apiKey: "YOUR_MAPTILER_API_KEY", // your api key
    imageUUID: "11111111-2222-3333-4444-555555555555", // unique UUID of the image object
    // ...other options, see below
  }: ImageViewerConstructorOptions);

  await imageViewer.onReadyAsync()

  // OR

  imageViewer.on("imageviewerready", () => { console.log('Ready!') })
```

#### Methods

`ImageViewer` provides a subset of methods for interaction with the map. A major caveat is that the `ImageViewer` component works in pixels and not in LngLat. Thus, when using methods such as `setCenter` or `flyTo` the pixel values provided refer to the _absolute pixel position_ on the image, not screen pixel position.

Imagine your image is 10,000px x 10,000px, if regardless if your zoom is 2 or 4, calling `.setCenter(500,500)` will always position the viewer over the same part of the image.

For full details on supported methods see the type declaration for `ImageViewer` or visit the (docs)[https://docs.maptiler.com/sdk-js/examples/image-viewer/].

#### Events

In a similar manner, a subset of map events are fired by the image viewer. All UI interaction events that would normally include a `LngLat` in the event data instead receive an `imageX` and `imageY` field, representing an absolute pixel position of the image. This is same for `flyTo`, `jumpTo`, `panTo` etc.

A full list of supported events can be found in the exported type declaration `ImageViewerEventTypes`

#### Cutline

A cutline is a polygon on the image, in _image pixels_, that crops it: for example the outline of the map on a scanned sheet. By default the image outside of the cutline is hidden, showing whatever is behind the viewer. It can instead stay visible under a color overlay, for example while the cutline is being edited.

```ts
const imageViewer = new ImageViewer({
  // ...
  cutline: [
    [100, 100],
    [900, 100],
    [900, 700],
    [100, 700],
  ], // at least 3 points, the ring can be open or closed
  outsideCutlineStyle: { type: "overlay", color: "rgba(0, 0, 0, 0.6)" }, // defaults to { type: "hidden" }
});

imageViewer.on("cutlinechange", (e) => {
  console.log("new cutline", e.cutline); // `null` when removed
});

imageViewer.setCutline([
  [0, 0],
  [500, 0],
  [500, 500],
]);
imageViewer.getCutline(); // a copy of the cutline, or `null`
imageViewer.setOutsideCutlineStyle({ type: "hidden" }); // hides the image outside of the cutline
imageViewer.setCutline(null); // removes the cutline, the whole image is shown again
```

#### Markers with `ImageViewerMarker`

An `ImageViewerMarker` can also be added and used like the usual `Marker`class, the main difference being it operates in _image pixels_, not LngLat coordinates.

```ts
const marker = new ImageViewerMarker({ draggable: true });

marker
  .setPosition([100, 100]) // position in image pixels.
  .addTo(imageViewer)
  .on("dragend", (e) => {
    console.log("e.target.isWithinImageBounds()", e.target.isWithinImageBounds());
  });
```

Full API documentation can be found in the typedocs: `npm run doc`

### Easy language switching

The language generally depends on the style but we made it possible to easily set and update from a built-in list of languages.

The built-in list of supported languages is accessible from the `Language` object:

```ts
import { Language } from "@maptiler/sdk";
```

In the UMD bundle, it will be directly at `maptilersdk.Language`.

There are three distinct ways to set the language of a map:

1. **Global way, using the config object:**

```ts
import { config } from "@maptiler/sdk";

config.primaryLanguage = Language.ENGLISH;
```

Then, if any further language setting is applied, all the map instances created afterward will use this language.

2. **Set the language at instantiation time:**

```ts
const map = new Map({
  // some options...
  language: Language.ENGLISH, // the ISO codes can also be used (eg. "en")
});
```

It will only apply `ENGLISH` as the language of this specific map instance (and will not alter the global `config`).

3. **Set the language after the map has been instantiated:**

```ts
map.setLanguage(Language.ENGLISH);
```

Again, it will only apply `ENGLISH` as the language of this specific map instance (and will not alter the global `config`).

The list of supported languages is built-in and can be found [here](src/language.ts). In addition, there are special language _flags_:

- `Language.AUTO` **[DEFAULT]** uses the language defined in the web browser
- `Language.STYLE_LOCK` to strictly use the language defined in the style. Prevents any further language update
- `Language.LOCAL` uses the language local to each country
- `Language.LATIN` uses a default with Latin characters
- `Language.NON_LATIN` uses a default with non-Latin characters

Whenever a label is not supported in the defined language, it falls back to `Language.LOCAL`.

Here is a sample of some compatible languages:
![](images/screenshots/multilang.gif)

#### Built-in support for right-to-left languages

Languages that are written right-to-left such as Arabic and Hebrew, as well as complex scripts such as Devanagari, Khmer or Burmese, are fully supported by default. MapLibre shapes them natively, no need to install any plugins!

If you still need a custom RTL text plugin, `setRTLTextPlugin` is re-exported from MapLibre. Note that it is deprecated by MapLibre and a plugin *replaces* the built-in shaping.

<p align="center">
  <img src="images/screenshots/lang-arabic.jpeg" width="48%"></img>
  <img src="images/screenshots/lang-hebrew.jpeg" width="48%"></img>
</p>

#### Visitor language modes

The _visitor_ language modes are special built-in modes made to display labels in two different languages, concatenated when available:

- `Language.VISITOR` concatenates labels in the language of your system and the _local_ language
- `Language.VISITOR_ENGLISH` concatenates labels in English and the _local_ language

```ts
const map = new Map({
  // some options...
  language: Language.VISITOR,
});

// or

const map = new Map({
  // some options...
  language: Language.VISITOR_ENGLISH,
});
```

We believe these two modes can be very handy to help the end users identify places, especially when the local labels are not using a latin charset. Here is how it looks like:

![](images/screenshots/visitor_athen.png)
![](images/screenshots/visitor_osaka.png)

### Worldviews: disputed borders and names

Some borders and names are disputed: two or more countries claim the same area, or name the same place differently (e.g. Sea of Japan and East Sea). The worldview of the map shows them as a country recognizes them:

- the labels of disputed areas (e.g. seas, regions) are those the country recognizes
- the disputed borders it recognizes are drawn as country borders, those it doesn't recognize are hidden, and the others stay drawn as disputed

The worldviews are those of the MapTiler Planet v4 tiles, as lowercase ISO 3166-1 alpha-2 codes. When this version of the SDK was released, they were (all of them in `WORLDVIEWS`): `ae`, `at`, `be`, `ca`, `ch`, `cz`, `de`, `es`, `fi`, `fr`, `gb`, `ie`, `in`, `it`, `jp`, `kr`, `kw`, `pl` and `us`. With `"default"`, the labels are those of the style and every disputed border is drawn as disputed, which is how the MapTiler styles are made.

A worldview added to the tiles later works without an update of the SDK: any two-letter code is set (in TypeScript, with a cast: `code as Worldview`), and a worldview the tiles don't have is drawn as the default one. A value that isn't a two-letter code is ignored, with a warning.

> [!NOTE]
> The default worldview of the MapTiler maps is that of Switzerland (`ch`): with `"default"`, their labels of disputed areas are those Switzerland recognizes. Their disputed borders are all drawn as disputed, though, while `"ch"` draws them as Switzerland recognizes them.

```ts
import { Map } from "@maptiler/sdk";

const map = new Map({
  // some options...
  worldview: "in",
});

map.setWorldview("us");
map.getWorldview(); // "us"
```

It works with the MapTiler styles on MapTiler Planet v4 tiles (e.g. Streets v4, Outdoor v4) and with the styles made from them, which read the worldview of a single country in their filters, e.g. `["get", "worldview:ch"]`. Until a worldview is set, the style isn't modified. The first time one is, and again each time the style changes:

- the filters that read the worldview of the style read the `"worldview"` global state instead, `["global-state", "worldview"]`, so a change of worldview is a change of the global state. `map.setGlobalStateProperty("worldview", "in")` is the same as `map.setWorldview("in")`, and a layer of yours can read the worldview too. Only the filters are changed: a worldview attribute read in a paint or layout property keeps reading the worldview of the style. Let us know if you need these to change too.
- a condition is added to the filter of the disputed border layers (source layer `country_border_disputed`), also of a layer of yours, except those that read the worldview themselves. A layer is also added above each country border line layer, for the disputed borders that the worldview recognizes. It's named after the layer it copies, e.g. `"Country border (worldview)"`, and follows its changes: to hide or restyle it, change the layer it copies, as a change made to the added layer itself is undone.

A style that has a `"worldview"` global state of its own reads it itself: its layers aren't changed, and once it has loaded, `map.setGlobalStateProperty("worldview", …)` sets the value as it is, e.g. `"US"`.

### Style layers: categories, queries and legend

The layers of the MapTiler styles are in 11 categories, so they can be changed without knowing their ids, which differ from style to style: `water`, `nature`, `landuse`, `roads`, `transit`, `buildings`, `aeroways`, `boundaries`, `places`, `poi` and `terrain` (all of them in `LAYER_CATEGORIES`). A layer is in a category by its vector tile source layer (e.g. `water` or `road`), not by its id. The MapTiler styles read two kinds of vector tiles, with different source layers, and the categories know both: MapTiler Planet v4 (e.g. Streets, Outdoor) and OpenMapTiles (e.g. OpenStreetMap, Dataviz). In the OpenMapTiles tiles, the railways and ferries share a source layer with the roads, so they are in `roads`.

A `LayerQuery` selects layers by `ids`, `idContains`, `types`, `sources`, `sourceLayers` and `categories`. A layer matches when it matches all the criteria that are set, and one of the values of each. An empty query matches all the layers.

An unknown category or query criterion (e.g. `category` in place of `categories`) matches no layer, and logs a warning.

```ts
import { Map } from "@maptiler/sdk";

// snapshots of the layers (id, type, source, source layer, visibility, zoom range), in drawing order
const waterLines = map.getStyleLayers({ categories: ["water"], types: ["line"] });

// a category, or a query
map.setVisibility(false, "poi");
map.toggleVisibility({ categories: ["roads"], types: ["symbol"] });

// a query in place of the layer id sets the property in all the matching layers whose type has it
map.setPaintProperty({ categories: ["water"] }, "fill-color", "#1e5aa8");
map.setLayoutProperty({ categories: ["places"] }, "text-size", 16);
```

`map.getLegend()` returns an entry for each category in the style: its `name`, the `layerIds`, whether it is `visible`, and a `color` that represents it, read from the style (or `null`). Pass categories to choose them and their order.

```ts
for (const { category, name, color, visible } of map.getLegend()) {
  // e.g. a row with a swatch of `color` and a checkbox that calls `map.toggleVisibility(category)`
}
```

The layers drawn by data layers (e.g. `PointLayer`) are left out: change them with the data layer. The visibility and properties set this way are part of the style, so they are reset when the style changes.

### Custom Events and Map Lifecycle

#### Events

##### The `ready` event

The `ready` event happens just after the `load` event but waits until all the controls managed by the `Map` constructor are dealt with, some having an asynchronous logic to set up.  
Since the `ready` event waits until all the basic controls are nicely positioned, it is **safer** to use `ready` than `load` if you plan to add other custom controls with the `.addControl()` method.

This event works exactly the same way as `load` and you can safely replace those by `"ready"`. Here is a usage example:

```js
const map = new maptilersdk.Map({
  container: "map-container",
});

map.on("ready", (evt) => {
  const terrainControl = new maptilersdk.MaptilerTerrainControl();
  map.addControl(terrainControl);
});
```

##### The `loadWithTerrain` event

The `loadWithTerrain` event is triggered only _once_ in a `Map` instance lifecycle, when both the `ready` event and the `terrain` event **with non-null terrain** are fired.

**Why a new event?**
When a map is instantiated with the option `terrain: true`, then MapTiler terrain is directly added to it and some animation functions such as `.flyTo()` or `.easeTo()` if started straight after the map initialization will actually need to wait a few milliseconds that the terrain is properly initialized before running.  
Relying on the `ready` or `load` event to run an animation with a map with terrain may fail in some cases for this reason, and this is why waiting for `loadWithTerrain` is safer in this particular situation.

#### Lifecycle Methods

The events `load`, `ready` and `loadWithTerrain` are both called _at most once_ and require a callback function to add more elements such as markers, layers, popups and data sources. Even though MapTiler SDK fully supports this logic, we have also included a _promise_ logic to provide a more linear and less nested way to wait for a Map instance to be usable. Let's compare the two ways:

- Classic: with a callback on the `load` event:

```ts
function init() {
  const map = new Map({
    container,
    center: [2.34804, 48.85439], // Paris, France
    zoom: 14,
  });

  // We wait for the event.
  // Once triggered, the callback is ran in its own scope.
  map.on("load", (evt) => {
    // Adding a data source
    map.addSource("my-gps-track-source", {
      type: "geojson",
      data: "https://example.com/some-gps-track.geojson",
    });
  });
}
```

- Modern: with a promise returned by the method `.onLoadAsync()`, used in an `async` function:

```ts
async function init() {
  const map = new Map({
    container,
    center: [2.34804, 48.85439], // Paris, France
    zoom: 14,
  });

  // We wait for the promise to resolve.
  // Once triggered, the rest of the init function runs
  await map.onLoadAsync();

  // Adding a data source
  map.addSource("my-gps-track-source", {
    type: "geojson",
    data: "https://example.com/some-gps-track.geojson",
  });
}
```

We deployed exactly the same logic for the `loadWithTerrain` event. Let's see how the two ways compare.

- Classic: with a callback on the `loadWithTerrain` event:

```ts
function init() {
  const map = new Map({
    container,
    center: [2.34804, 48.85439], // Paris, France
    zoom: 14,
    terrain: true,
  });

  // We wait for the event.
  // Once triggered, the callback is ran in its own scope.
  map.on("loadWithTerrain", (evt) => {
    // make an animation
    map.flyTo({
      center: [-0.09956, 51.50509], // London, UK
      zoom: 12.5,
    });
  });
}
```

- Modern: with a promise returned by the method `.onLoadWithTerrainAsync()`, used in an `async` function:

```ts
async function init() {
  const map = new Map({
    container,
    center: [2.34804, 48.85439], // Paris, France
    zoom: 14,
    terrain: true,
  });

  // We wait for the promise to resolve.
  // Once triggered, the rest of the init function runs
  await map.onLoadWithTerrainAsync();

  // make an animation
  map.flyTo({
    center: [-0.09956, 51.50509], // London, UK
    zoom: 12.5,
  });
}
```

And finally, the lifecycle method corresponding to the `ready` event:

- Classic: with a callback on the `ready` event:

```ts
function init() {
  const map = new Map({
    container,
    center: [2.34804, 48.85439], // Paris, France
    zoom: 14,
  });

  // We wait for the event.
  // Once triggered, the callback is ran in its own scope.
  map.on("ready", (evt) => {
    // Adding a data source
    map.addSource("my-gps-track-source", {
      type: "geojson",
      data: "https://example.com/some-gps-track.geojson",
    });
  });
}
```

- Modern: with a promise returned by the method `.onReadyAsync()`, used in an `async` function:

```ts
async function init() {
  const map = new Map({
    container,
    center: [2.34804, 48.85439], // Paris, France
    zoom: 14,
  });

  // We wait for the promise to resolve.
  // Once triggered, the rest of the init function runs
  await map.onReadyAsync();

  // Adding a data source
  map.addSource("my-gps-track-source", {
    type: "geojson",
    data: "https://example.com/some-gps-track.geojson",
  });
}
```

We believe that the _promise_ approach is better because it does not nest scopes and will allow for a linear non-nested stream of execution. It also corresponds to more modern development standards.

> 📣 _**Note:**_ Generally speaking, _promises_ are not a go to replacement for all event+callback and are suitable only for events that are called only once in the lifecycle of a Map instance. This is the reason why we have decided to provide a _promise_ equivalent only for the `load`, `ready` and `loadWithTerrain` events but not for events that may be called multiple time such as interaction events.

##### The `webglContextLost` event

The map is rendered with WebGL, that leverages the GPU to provide high-performance graphics. In some cases, the host machine, operating system or the graphics driver, can decide that continuing to run such high performance graphics is unsustainable, and will abort the process. This is called a "WebGL context loss". Such situation happens when the resources are running low or when multiple browser tabs are competing to access graphics memory.

The best course of action in such situation varies from an app to another. Sometimes a page refresh is the best thing to do, in other cases, instantiating a new Map dynamically at application level is more appropriate because it hides a technical failure to the end user. The event `webglContextLost` is exposed so that the most appropriate scenario can be implemented at application level.

Here is how to respond to a WebGL context loss with a simple page refresh:

```ts
// Init the map
const map = new maptilersdk.Map({
  container: "map-container",
  hash: true,
});

// Refresh the page if context is lost.
// Since `hash` is true, the location will be the same as before
map.on("webglContextLost", (e) => {
  location.reload();
});
```

### Color Ramps

A color ramp is a color gradient defined in a specific interval, for instance in [0, 1], and for any value within this interval will retrieve a color. They are defined by at least a color at each bound and usually additional colors within the range.

Color ramps are super useful to represent numerical data in a visual way: the temperature, the population density, the average commute time, etc.

The SDK includes many built-in ready-to-use color ramps as well as extra logic to manipulate them and create new ones, here is the full list:

![](images/colorramps.png)

To use an already existing color ramp and access some of its values:

```ts
import { ColorRampCollection } from "@maptiler/sdk";

// The TURBO color ramp, just like all the built-ins, is defined in [0, 1],
// but we can rescale it to fit the range of temperature [-18, 38]°C (equivalent to [0, 100]F)
// and this actually creates a clone of the original TURBO
const temperatureTurbo = ColorRampCollection.TURBO.scale(-18, 38);

// What's the color at 0°C (or 32F) ?
const zeroColor = temperatureTurbo.getColor(0);
// The color is an array: [45, 218, 189, 255]

// Alternatively, we can ask for the hex color:
const zeroColorHex = temperatureTurbo.getColorHex(0);
// The color is a string: "#2ddabdff"
```

Creating a new one consists of defining all the colors for each _color stops_. The values can be in the range of interest and _do not_ have to be in [0, 1]. For example, let's recreate a _Viridis_ color ramp but with a range going from 0 to 100:

```ts
import { ColorRamp } from "@maptiler/sdk";

const myCustomRamp = new ColorRamp({
  stops: [
    { value: 0, color: [68, 1, 84] },
    { value: 13, color: [71, 44, 122] },
    { value: 25, color: [59, 81, 139] },
    { value: 38, color: [44, 113, 142] },
    { value: 5, color: [33, 144, 141] },
    { value: 63, color: [39, 173, 129] },
    { value: 75, color: [92, 200, 99] },
    { value: 88, color: [170, 220, 50] },
    { value: 100, color: [253, 231, 37] },
  ],
});
```

When defining a new _ramp_, the colors can be an RGB array (`[number, number, number]`) or an RGBA array (`[number, number, number, number]`).

Many methods are available on color ramps, such as getting the `<canvas>` element of it, rescaling it, flipping it or [resampling it in a non-linear way](colorramp.md). Read more on [our reference page](https://docs.maptiler.com/sdk-js/api/color-ramp/) and have a look at our [examples](https://docs.maptiler.com/sdk-js/examples/?q=colorramp) to see how they work.

### Markers

The SDK's `Marker` is designed for MapTiler maps. It is built on the MapLibre marker and adds built-in shapes and sizes, colours that follow the active MapTiler style, collision handling, interaction states, transitions and animations.

#### Adding markers

Create a marker, give it a position, and add it through the map. Markers added this way take part in collision handling and follow the style's colours:

```ts
import { Map, Marker } from "@maptiler/sdk";

const marker = new Marker({ lngLat: [8.54, 47.37], shape: "bubble-circle", size: "m", content: "A1" });
map.addMarker(marker);

// or straight from options
map.addMarker({ lngLat: [8.55, 47.38], shape: "circle" });
map.addMarkers([
  { lngLat: [8.53, 47.36], shape: "square" },
  new Marker({ shape: "circle" }).setLngLat([8.56, 47.39]),
]);

map.getMarker(marker.id);
map.getMarkers();
map.removeMarker(marker.id);
map.removeMarkers(); // all markers, or pass a list of ids
```

Removing a marker plays its exit animation first, if it has one (see [Animations](#animations)). Pass `{ immediate: true }` to `removeMarker()` or `removeMarkers()` to remove markers straight away.

To hide a marker without removing it, set `visible: false` or call `setVisible()`. A hidden marker fades out, and takes no part in collisions until it is shown again:

```ts
const marker = new Marker({ lngLat: [8.54, 47.37], visible: false });
map.addMarker(marker); // added, but not shown

marker.setVisible(true); // fades in
marker.isVisible(); // true
```

A hidden marker pauses its idle animation, and is removed without its exit animation. A marker added hidden plays its enter animation when it is first shown. Hiding a marker closes its popup.

> [!WARNING]
> `marker.addTo(map)` is deprecated. It now delegates to `map.addMarker(marker)` and logs a one-time warning. Use `map.addMarker()` instead.

#### Appearance

```ts
const marker = new Marker({
  shape: "maptiler", // "circle" | "square" | "bubble-circle" | "bubble-square" | "maptiler" | "maptiler-full"
  size: "l", // "xs" | "s" | "m" | "l"
  shadow: "soft", // "none" | "soft" | "medium" | "strong"
  content: "42", // text shown inside the marker
  outline: true,
  scale: [1.2, 1.2],
  title: "Zurich", // native tooltip
});
```

The appearance options have matching setters and getters, such as `setShape()`, `setSize()` or `getContent()`.

Unless you set them, the marker's colours (`innerColor`, `outerColor`, `contentColor` and `outlineColor`) are picked for the current MapTiler style and update when the style changes. A colour you set explicitly stays fixed, and setting it back to `undefined` returns it to the style's colour:

```ts
marker.setInnerColor("#ff5a1f");
marker.setInnerColor(undefined); // back to the style's colour
```

To match other UI to these colours, read the style's colours with `map.getAdaptiveColorsForCurrentStyle()`, or with `getAdaptiveColorsForStyle()` for any style id. They are named by role: `primary` (the accent), `secondary` (the surface paired with it), `tertiary` (text and icons on `primary`) and `outline`. Ordinary shapes use `primary` for the inner fill and `secondary` for the body. The default `maptiler` shape swaps them.

```ts
import { getAdaptiveColorsForStyle } from "@maptiler/sdk";

const { primary, secondary } = map.getAdaptiveColorsForCurrentStyle();
getAdaptiveColorsForStyle("streets-v4-dark").primary; // "#4D97FF"
```

The old part names (`innerColor`, `outerColor`, `contentColor`, `outlineColor`) are still returned but deprecated.

Instead of text, a marker can show a built-in icon, an image, or any HTML or SVG element, for example one managed by React:

```ts
new Marker({ icon: "cafe" });
new Marker({ url: "https://example.com/icon.svg" });
new Marker({ element: myElement });
```

A marker shows one content at a time. Change the icon with `setIcon()`: it replaces text, an image or template content, and `setContent()` replaces the icon. Clearing the icon brings back the shape's default content:

```ts
marker.setIcon("star");
marker.getIcon(); // "star"
marker.setContent("A1"); // the text replaces the icon
marker.setIcon(undefined); // clears the icon
```

The icon is drawn in the `contentColor`, at 16, 12 and 8 px for the `l`, `m` and `s` sizes. `xs` markers show no content.

With `element`, the shape and size options and `setIcon()` do not apply. The colour and shadow options are set on the element as CSS custom properties, so its own styles can use them.

#### Collisions

By default, markers are always shown even when they overlap. To declutter the map, choose what happens when markers collide. Where markers overlap, the one with the higher `priority` wins:

```ts
// default for every marker on the map
map.setMarkerCollisionOptions({ behaviour: "hide-by-priority" });

// or per marker
new Marker({ priority: 10, collisionBehaviour: "minimize-by-priority" });
```

- `always-show`: never hidden (the default)
- `hide-by-priority`: hidden behind a higher-priority marker
- `minimize-by-priority`: shrinks to a small dot behind a higher-priority marker. `minimizedOptions` changes how the minimized marker looks.

`setMarkerCollisionOptions()` also sets the `proximityPadding` used for `markerproximity` events and the duration and easing of the hide and show fade. `marker.getCollisionDisplayState()` returns `"visible"`, `"hidden"` or `"minimized"`.

Markers fire `markeroverlap` and `markerproximity` when other markers start or stop colliding with them:

```ts
marker.on("markeroverlap", ({ entered, exited, current }) => {
  console.log(`${current.length} markers overlap this one`);
});
```

#### Interaction states

Change a marker's look while it is hovered, focused, pressed or dragged. The marker returns to its own values when the state ends:

```ts
const marker = new Marker({
  draggable: true,
  states: {
    hover: { scale: [1.2, 1.2] },
    active: { shadow: "strong" },
    dragging: { opacity: 0.6 },
  },
});

marker.setUIState("focus", { outline: 3 });
```

#### Transitions

Ease a property to its new value instead of jumping to it. `position`, `scale`, `rotation` and the four colours can be transitioned, each with `[duration, easing?, delay?]`:

```ts
const marker = new Marker({
  transitions: {
    position: [600, "QuadraticInOut"],
    innerColor: [300],
  },
});

marker.setLngLat([8.6, 47.4]); // glides to the new position
marker.setTransitionForProperty("scale", [200, "CubicOut"]);
```

The `transitionstart` and `transitionend` events report the property being transitioned.

#### Animations

Play an animation when a marker is added, loop one while it is on the map, and play another when it is removed:

```ts
const marker = new Marker({
  animations: {
    enter: { preset: "drop" }, // "grow" | "drop" | "pop" | "bounce" | "fade"
    idle: { preset: "pulsescale", iterations: 3 }, // "pulsescale" | "pulseopacity" | "ring" | "bounce"
    exit: { preset: "fade", duration: 300 }, // "shrink" | "fade" | "pop" | "explode"
  },
});

map.addMarker(marker); // plays "drop"
map.removeMarker(marker.id); // plays "fade", then removes the marker
map.removeMarker(marker.id, { immediate: true }); // removes it without the exit animation
```

Each animation also accepts `duration`, `delay`, `easing` and `magnitude`. Instead of a preset, `custom` takes a function called every frame with the animation's progress (`0` to `1`) and the marker. Animations fire events such as `enteranimationstart`, `idleanimationiteration` and `exitanimationend`.

#### Altitude (experimental)

Raise a marker above the ground. The marker is placed in 3D, so it stays in the right place as the camera moves, with terrain and under globe projection:

```ts
marker.setAltitude(500); // 500 m above the terrain under the marker
marker.setAltitude(1200, { relativeTo: "sea" }); // 1200 m above sea level
marker.setAltitude(false); // back on the map surface

marker.setGroundLine(true); // dashed line from the marker down to the ground
```

Style the ground line with your own CSS on the `maptiler-marker-groundline` class, or add a class of your own with `setGroundLine(true, { className: "my-line" })`.

See [`demos/examples/markers/altitude`](./demos/examples/markers/altitude) for an example.

#### The MapLibre marker

Compared with the MapLibre marker:
- The `color` option is removed. Use `innerColor`, `outerColor`, `contentColor` and `outlineColor`.
- `scale` is a 2D vector, `[x, y]`.
- `setRotation()` rotates the marker's shape rather than its container.

The plain MapLibre marker is still available as `MarkerMLGL`:

```ts
import { MarkerMLGL } from "@maptiler/sdk";

new MarkerMLGL({ color: "#f00" }).setLngLat([8.54, 47.37]).addTo(map);
```

See [`demos/examples/markers/styled-marker`](./demos/examples/markers/styled-marker) for an example, and `demos/playgrounds/markers*` for every option.

### Camera routes and animations

The SDK comes with several classes to help with animations, particularly route animations.

See [`demos/showcases/animated-routes`](./demos/showcases/animated-routes) and [`demos/showcases/marker-animation`](./demos/showcases/marker-animation) for examples.

#### 🧩 `MaptilerAnimation`

MaptilerAnimation is a utility class for smoothly animating between keyframes using custom easing and playback control. It supports event-based hooks for frame updates and completion, and works well within rendering loops or UI transitions.

##### 🚀 Usage

```ts
// linearly animated between values
const animation = new MaptilerAnimation({
  keyframes: [
    // `props` are interpolated across the duration
    { delta: 0, props: { lon: -7.445, } },
    // `userData` can hold any type of custom data to pass with the keyframe
    { delta: 0.5, userData: { mydata: "whoa!" } },
    { delta: 1, props: { lon: -7.473 } }
  ],
  duration: 1000, // 1 second
  iterations: Infinity // loop forever
});

const marker = new Marker().setLngLat(
  new LngLat(
    -7.449346225791231,
    39.399728941536836,
  )
);
map.addMarker(marker);

// TimeUpdate is fired every frame
animation.addEventListener(AnimationEventTypes.TimeUpdate, (e) => {
  marker.setLngLat(
    new LngLat(
      e.props.lon,
    39.399728941536836,
    )
  )
})
// fired when the keyframe changes
animation.addEventListener(AnimationEventTypes.Keyframe, ({ userData }) => {
  console.log(userData.mydata) // "whoa!"
});

animation.play();
```
![](images/animate-linear-trimmed.gif)

```ts
// eased between values
const animation = new MaptilerAnimation({
  keyframes: [
    // `props` are interpolated across the duration
    { delta: 0, easing: EasingFunctionName.ElasticInOut, props: { lon: -7.445, } },
    { delta: 1, props: { lon: -7.455 } }
  ],
  duration: 1000, // 1 second
  iterations: Infinity // loop forever
});
```
![](images/animate-elastic-trimmed.gif)

####  🗺️ `AnimatedRouteLayer`

`AnimatedRouteLayer` is custom layer that animates a path or route on the map based on keyframes or GeoJSON data. It supports animated line styling and camera following, making it ideal for visualizing routes, playback tracks, or timeline-based geographic events.

Note: At present, to avoid problems arising from the camera being manipulated by two animations at any one time, there can only ever be one instance of `AnimatedRouteLayer` on the map at any time. This API may change in the future, but at present you must remove each instance of `AnimatedRouteLayer` from the map before adding another.

##### ✨ Features
  - Animate a path using keyframes or GeoJSON data
  - Optional animated stroke styles to indicate progress
  - Camera movement smoothing, following along the route
  - Configurable duration, easing, delay, and iterations via geojson properties
  - Event-based lifecycle hooks for adaptability.
  - Optional manual frame advancement (e.g., for scrubbing or syncing with map events, scroll etc etc)

##### 🚀 Basic Usage
```ts
const myGeoJSONSource = {
  "type": "FeatureCollection",
  "features": [
    {
      "type": "Feature",
      "geometry": {
        "type": "LineString",
        "coordinates": [
          [-74.0060, 40.7128],
          [-73.9352, 40.7306],
          [-73.9851, 40.7580]
        ]
      },
      "properties": {
        "@duration": 5000, // animation params are prepended with '@'
        "@iterations": 3,
        "@delay": 1000,
        "@autoplay": true,
        "bearing": [
          40,
          30,
          10,
          10,
          20,
          40,
        ]
      }
    }
  ]
}

map.addSource("my-geojson-source", {
  type: "geojson",
  data: myGeoJSONSource,
});

const animatedRoute = new AnimatedRouteLayer({
  source: {
    // assumes that the source is already added to the map with the given layer ID
    id: "my-geojson-source", // the name of the source
    layerID: "route-layer", // the name of the layer
  },
  // OR
  keyframes: [], // an array of keyframes

  duration: 5000,
  pathStrokeAnimation: {
    // will only be applied to LineString GeoJSON types
    activeColor: [0, 128, 0, 1], // color of the line that has already been traversed
    inactiveColor: [128, 128, 128, 0.5],
  },
  cameraAnimation: {
    follow: true, // should the camera follow the route?
    pathSmoothing: {
      resolution: 20, // the resolution of the smoothness 
      epsilon: 10, // how much the path is simplified before smoothing
    },
  },
  autoplay: true,
});

// Add to map
map.addLayer(animatedRoute);

// Playback controls
animatedRoute.play();
animatedRoute.pause();
```

For a full example of how to use this, look at [the showcase](./demos/showcases/animated-routes)

### Point Layer

`PointLayer` displays a dataset of points, like the `addPoint` helper (see [Point Layer Helper](#point-layer-helper)), but as a layer that keeps its state: its data, style and display can be changed at any time after it's added, and it survives map style changes. It's added and removed like any other layer:

```ts
import { Map, PointLayer, ColorRampCollection } from "@maptiler/sdk";

const layer = new PointLayer({
  data: "public-schools.geojson", // GeoJSON, a URL to GeoJSON, or the UUID of a MapTiler dataset
  style: {
    property: "students",
    color: ColorRampCollection.PORTLAND.scale(200, 2000), // required in circles mode
  },
});
map.addLayer(layer); // or map.addLayer(layer, beforeId)

// later
layer.setStyle({ opacity: 0.8 }).setZoomRange(4, 22).setVisible(true);
layer.setData(otherSchools);

map.removeLayer(layer.id);
```

Changes made in the same frame are applied together, through the cheapest update available. `setStyle()` merges into the current style, and a key set to `undefined` goes back to its default — except a required one like `color`, which keeps its value. `getStyle()` returns the style in effect, defaults included.

Only Point and MultiPoint features are drawn. Lines and polygons in the data are skipped.

#### Circles and markers

Points are drawn in one of two modes, fixed when the layer is created:

- `circles` (the default) draws GL circles. Its style options are the visual options of `addPoint`, with the same meaning and defaults, under the names all data layers share: `color`, `radius`, `minRadius`, `maxRadius` and `opacity` for `addPoint`'s `pointColor`, `pointRadius`, `minPointRadius`, `maxPointRadius` and `pointOpacity`. `color` is required for now, as there's no default colour yet. `color`, `radius` and `opacity` also take a MapLibre expression, used as is.
- `markers` draws each point as a MapTiler marker image (see [Markers](#markers)), drawn by the map rather than as DOM elements, so it suits larger datasets than `Marker`. A `label` is drawn into each marker, so markers and their labels overlap correctly.

```ts
const quakes = new PointLayer({
  mode: "markers",
  data: "earthquakes.geojson",
  style: {
    marker: { shape: "bubble-circle", size: "m" }, // unset colours follow the map style
    label: ["number-format", ["get", "mag"], { "max-fraction-digits": 1 }], // a property name, or an expression
    priority: ["get", "mag"], // bigger quakes win where markers collide
  },
});
```

`marker` and `clusterMarker` take a marker's visual options, as `Marker.getStyle()` returns them: `shape`, `size`, the colours, `outline`, `shadow`, `opacity`, and `content` or `icon`. A `label` replaces the marker's `content` or `icon`.

Each distinct label is drawn as its own image, so labels should have a modest number of distinct values. Marker interaction states, transitions and animations are not available in markers mode.

#### Collisions

`collisionBehaviour` sets what happens where points overlap, and can be changed with `setCollisionBehaviour()`:

- `always-show`: every point shows. Nearer markers are drawn over further ones.
- `hide-by-priority` (markers only): a marker overlapping a higher-`priority` one is hidden.
- `minimize-by-priority` (markers only, and their default): a marker overlapping a higher-`priority` one shrinks to a dot. `style.minimized` changes how the dot looks.
- `cluster`: nearby points are grouped into clusters showing their count. In markers mode, `style.clusterMarker` sets the cluster markers' look.

Circles default to `always-show`. Marker collisions use the map's own symbol placement, so markers also collide with the style's labels and icons placed before them, and priority applies within a tile rather than across the whole map.

#### Events

```ts
layer.on("click", (e) => console.log(e.features?.[0]?.properties)); // also mouseenter, mouseleave and mousemove
layer.on("dataloading", () => showSpinner());
layer.on("data", () => hideSpinner()); // once per load
layer.on("error", (e) => console.error(e.error));

layer.on("stylechange", (e) => console.log(e.keys, e.style)); // keys set since the last stylechange, and the style in effect
layer.on("zoomrangechange", (e) => console.log(e.minzoom, e.maxzoom, e.fade));
layer.on("visibilitychange", (e) => console.log(e.visible));
layer.on("move", (e) => console.log(e.beforeId)); // after map.moveLayer(layer.id, beforeId)
layer.on("add", (e) => console.log(e.map));
layer.on("remove", (e) => console.log(e.map)); // also when the map itself is removed
```

`stylechange`, `zoomrangechange` and `visibilitychange` fire once the change shows on the map, at the next frame, with one event for all the changes made in that frame. `zoomrangechange` and `visibilitychange` only fire when the value differs from the last one reported. Changes made before the layer is added fire nothing, as `add` covers them. Putting itself back after `map.setStyle()` fires none of `add`, `remove` or `move`.

#### Moving data layers

A data layer draws through style layers placed directly beneath it. `map.moveLayer(layer.id, beforeId)` moves them together, and passing a data layer's id as the `beforeId` of `map.addLayer()` or `map.moveLayer()` places the other layer beneath everything the data layer draws.

```ts
map.moveLayer(heatmap.id, firstSymbolLayerId); // beneath the labels
map.moveLayer(points.id, heatmap.id); // the points go beneath the heatmap
```

#### Zoom range fade

A data layer fades in after its `minzoom` and out before its `maxzoom`, over `fade` zooms (`0.25` by default, `0` turns it off), except at zoom `0` and `24`, the map's own limits. The fade applies to a fixed or data-driven opacity. An opacity zoom ramp, or an opacity expression that reads the zoom, replaces it.

```ts
const layer = new PointLayer({ data, style: { color: "#e63946" }, minzoom: 8, fade: 1 });
layer.setZoomRange(6, 22, 2); // the fade can change with the range
```

#### Sharing data between layers

A data layer can draw another data layer's source, by being given that layer as its `data`. The data is then loaded and parsed once per map, and `setData()` on either layer updates both, on whichever maps they're on. The source stays on the map while any layer drawing it does. On one map, a clustered layer can't draw a source with other layers, as clustering changes the source: a layer can't be made from one that clusters, a layer can't start clustering while another layer draws its source on its map, and `map.addLayer()` throws for a layer that would break this. A removed layer no longer counts, so the layer it shared with can cluster again.

```ts
const quakes = new PointLayer({ data: "earthquakes.geojson", style: { color: "#e63946" } });
const labels = new PointLayer({ mode: "markers", data: quakes, style: { label: "mag" }, minzoom: 10 });
```

#### GPX and KML data

A data layer's `data` can also be GPX or KML, as content or as the URL of a `.gpx` or `.kml` file (told by its extension, with or without a query). It's converted to GeoJSON, as MapLibre only reads GeoJSON. A URL is fetched when the layer is added, through the map's `transformRequest` as a GeoJSON URL is. Until it's loaded, the source holds no features and `data` is held back, and a failed fetch fires `error`.

```ts
const run = new LineLayer({ data: "morning-run.gpx", style: { color: "#e63946", width: 4 } });
```

### Heatmap Layer

`HeatmapLayer` draws a heatmap of points, like the `addHeatmap` helper (see [Heatmap Layer Helper](#heatmap-layer-helper)), but as a layer that keeps its state, as `PointLayer` does. Its style options are those of `addHeatmap`, with the same meaning and defaults, and `colorRamp` named `color`, as for all data layers. `color` is required for now, as there's no default ramp yet.

```ts
import { Map, HeatmapLayer, ColorRampCollection } from "@maptiler/sdk";

const heatmap = new HeatmapLayer({
  data: "earthquakes.geojson",
  style: {
    color: ColorRampCollection.MAGMA, // read along the density, scaled to [0, 1] with a transparent start
    property: "mag", // each quake weighs its magnitude
  },
});

// heatmaps usually sit beneath the style's labels
const firstSymbolLayerId = map.getStyle().layers.find((layer) => layer.type === "symbol")?.id;
map.addLayer(heatmap, firstSymbolLayerId);

heatmap.setStyle({ radius: 25, intensity: 1.5 });
```

`property` on its own weights each point by its value, missing and negative values counting as `0`. A `weight` of `PropertyValues` maps the property's values to weights instead, as in `addHeatmap`. `weight`, `radius`, `intensity` and `opacity` also take MapLibre expressions. Only Point and MultiPoint features are drawn.

Pointer events report every point whose radius covers the pointer, including the heatmap's faint edges.

#### Handing over to points

Zoomed in, a heatmap is usually replaced by its points. Draw them with a `PointLayer` on the heatmap's source, and split the zoom range between the two, fading across the split:

```ts
const heatmap = new HeatmapLayer({
  data: "earthquakes.geojson",
  style: { color: ColorRampCollection.MAGMA, property: "mag" },
  maxzoom: 9.5,
  fade: 1,
});
const points = new PointLayer({
  data: heatmap, // the heatmap's source
  style: { color: ColorRampCollection.MAGMA.scale(0, 8), property: "mag" },
  minzoom: 8.5,
  fade: 1,
});
map.addLayer(heatmap, firstSymbolLayerId);
map.addLayer(points, firstSymbolLayerId); // above the heatmap, beneath the style's labels
```

The heatmap fades out over its last zoom, as the points fade in over their first, so the two cross-fade between zooms 8.5 and 9.5. They're separate layers, styled, hidden and removed on their own.

### Polygon Layer

`PolygonLayer` draws a dataset of polygons, like the `addPolygon` helper (see [Polygon Layer Helper](#polygon-layer-helper)), but as a layer that keeps its state, as `PointLayer` does. Its style options are those of `addPolygon`, with the same meaning and defaults, under the data layers' shared names: `color` for `fillColor`, `opacity` for `fillOpacity`.

```ts
import { Map, PolygonLayer, ColorRampCollection } from "@maptiler/sdk";

const countries = new PolygonLayer({
  data: "countries.geojson",
  style: {
    color: ColorRampCollection.VIRIDIS.scale(0, 1e8), // read at `property`
    property: "population",
    opacity: 0.8,
    outline: { position: "inside", dash: true }, // or `true` for the defaults
  },
});
map.addLayer(countries);

countries.setStyle({ glow: true });
```

`color` is required, or a `pattern` in its place: the URL of an image repeated across the polygons, served with CORS. If the pattern fails to load, `color` is used, and it's tried again when `pattern` is set again. With both set, one of them can be reset, but not both.

`outline` draws a line along the edges, over the fill, centred on the edge or `inside` or `outside` it, and optionally dashed. `glow` draws a soft halo along the edges, beneath the fill. Each turns on with `true`, or with an object of values over its defaults.

Polygons are filled, and lines are filled as rings closed back to their start. Points are skipped. To draw the polygons' edges as lines too, add a `LineLayer` on the same source (`data: countries`).

### Line Layer

`LineLayer` draws a dataset of lines, like the `addPolyline` helper (see [Polyline Layer Helper](#polyline-layer-helper)), but as a layer that keeps its state, as `PointLayer` does. Its style options are those of `addPolyline`, with the same meaning and defaults, under the data layers' shared names: `color` for `lineColor`, `width` for `lineWidth`, and so on.

```ts
import { Map, LineLayer } from "@maptiler/sdk";

const subway = new LineLayer({
  data: "subway-lines.geojson",
  style: {
    color: ["get", "color"], // required — a colour, a zoom ramp, a ColorRamp read at `property`, or an expression
    width: 4,
    outline: { color: "#000", width: 1 }, // a casing on each side, beneath the line
  },
});
map.addLayer(subway);

subway.setStyle({ dash: "dotted", glow: true });
```

`width` also takes `PropertyValues`, mapping the values of `property` to widths. `dash` takes `true` or `"dashed"`, `"dotted"`, an array of dash and gap lengths in multiples of the line's width, or a string of underscores and spaces such as `"___ _ "` (`[3, 1, 1, 1]`). The outline stays solid under dashes. `glow` draws a soft halo beneath the line and its outline.

Lines are drawn, and so are polygons' rings. Points are skipped.

### Vector Layer Helpers

**Let's make vector layers easy!** Originally, you'd have to add a source and then proceed to the styling of your layer, which can be tricky because there are a lot of `paint` and `layout` options and they vary a lot from one type of layer to another. **But we have helpers for this!** 🖋️
![](images/screenshots/point-layer.jpg)

#### Shared logic

Helpers come with a lot of **built-in defaults** and some fail-proof logic that makes creating vector layers much easier! As a result, a dataset can be displayed in one call, creating both the datasource and the layer(s) in one go!

Depending on the type of feature to add (point, polyline, polygon or heatmap), a different helper function needs to be used, but datasource could contain mixed types of feature and the helper will only display a specific type.

All the helpers are made available under the `helpers` object. If you are using ES Modules, this is how you access them:

```ts
import { Map, helpers } from "@maptiler/sdk";
```

If you are using the UMD bundle of the SDK, for example from our CDN, you will find the `helpers` with:

```js
maptilersdk.helpers;
```

**Example:** we have a _geoJSON_ file that contains both _polygons_ and _point_ and we use it as the `data` property on the `helpers.addPoint(map, { options })`, this will only add the _points_.

In addition to easy styling, the helpers' datasource can be:

- a URL to a geoJSON file or its string content
- a URL to a GPX or KML file or its string content (only for the polyline helper; every [data layer](#gpx-and-kml-data) takes it too)
- a UUID of a MapTiler dataset

##### Multiple Layers

The key design principle of these vector layer helpers is **it's easy to make what you want**, which is very different from **making MapLibre easier to use**.

> For example, to create a road with an outline, one must draw two layers: a wider base layer and a narrower top layer, fueled by the same polyline data. This requires ordering the layers properly and computing not the width of the outline, but rather the width of the polyline underneath so that it outgrows the top road layer of the desired number of pixels.

With the polyline helper, you just say if you want an outline and specify its size (or even a zoom-dependent size) and everything is handled for you. As a result, calling the method `helpers.addPolyline` will return an object with **multiple IDs**: the ID of the top/main layer, the ID of the outline layer (could be `null`) and the ID of the data source. This makes further layer and source manipulation possible.

##### Input

The vector layer helper also shares some _I/O_ logic: each of them can take many options but a subset of them is common across all the helpers:

```ts
/**
 * A geojson Feature collection or a URL to a geojson or the UUID of a MapTiler dataset.
 */
data: FeatureCollection | string;

/**
 * ID to give to the layer.
 * If not provided, an auto-generated ID of the for "maptiler-layer-xxxxxx" will be auto-generated,
 * with "xxxxxx" being a random string.
 */
layerId?: string;

/**
 * ID to give to the geojson source.
 * If not provided, an auto-generated ID of the for "maptiler-source-xxxxxx" will be auto-generated,
 * with "xxxxxx" being a random string.
 */
sourceId?: string;

/**
 * The ID of an existing layer to insert the new layer before, resulting in the new layer appearing
 * visually beneath the existing layer. If this argument is not specified, the layer will be appended
 * to the end of the layers array and appear visually above all other layers.
 */
beforeId?: string;

/**
 * Zoom level at which it starts to show.
 * Default: `0`
 */
minzoom?: number;

/**
 * Zoom level after which it no longer show.
 * Default: `22`
 */
maxzoom?: number;
```

#### Polyline Layer Helper

> `helpers.addPolyline` is deprecated. Use [`LineLayer`](#line-layer) instead: it takes the same style options under shorter names (`color` for `lineColor`, …), and can be updated after it's added.

The method `helpers.addPolyline` is not only compatible with the traditional GeoJSON source but also with **GPX** and **KML** files and the `.data` options can be a MapTiler dataset UUID and will be resolved automatically.

here is the minimal usage, with the default line width and a random color (within a selected list):

```ts
helpers.addPolyline(map, {
  // A URL, relative or absolute
  data: "some-trace.geojson",
});
```

![](images/screenshots/default-trace.jpg)

We can add many options, such as specific color, a custom width or a dash pattern, this time sourcing the data from MapTiler, using the UUID of a dataset:

```ts
helpers.addPolyline(map, {
  data: "74003ba7-215a-4b7e-8e26-5bbe3aa70b05",
  lineColor: "#FF6666",
  lineWidth: 4,
  lineDashArray: "____ _ ",
  lineCap: "butt",
});
```

![](images/screenshots/custom-trace.jpg)
As you can see, we've come up with a fun and easy way to create **dash arrays**, just use _underscores_ and _white spaces_ and this pattern will repeat!

Adding an outline is also pretty straightforward:

```ts
helpers.addPolyline(map, {
  data: "74003ba7-215a-4b7e-8e26-5bbe3aa70b05",
  lineColor: "#880000",
  outline: true,
});
```

![](images/screenshots/polyline-outline.png)

Endless possibilities, what about a glowing wire?

```ts
helpers.addPolyline(map, {
  data: "74003ba7-215a-4b7e-8e26-5bbe3aa70b05",
  lineColor: "#fff",
  lineWidth: 1,
  outline: true,
  outlineColor: "#ca57ff",
  outlineWidth: 10,
  outlineBlur: 10,
  outlineOpacity: 0.5,
});
```

![](images/screenshots/polyline-glow.png)

All the other options are documented on [our reference page](https://docs.maptiler.com/sdk-js/api/helpers/#polyline) and more examples are available [here](https://docs.maptiler.com/sdk-js/examples/?q=polyline+helper).

#### Polygon Layer Helper

> `helpers.addPolygon` is deprecated. Use [`PolygonLayer`](#polygon-layer) instead: it takes the same style options under shorter names (`color` for `fillColor`, …), and can be updated after it's added.

The polygon helper makes it easy to create vector layers that contain polygons, whether they are *multi*polygons, *holed*polygons or just simple polygons. Whenever it's possible and it makes sense, we use the same terminology across the different helpers.

Here is a minimalist example, with a half-transparent polygon of Switzerland, from a local file:

```ts
helpers.addPolygon(map, {
  data: "switzerland.geojson",
  fillOpacity: 0.5,
});
```

Again, if no color is specified, a random one from a list is being picked:
![](images/screenshots/polygon-transparent.png)

Plenty of options are available to create interesting thematic visualizations:

```ts
helpers.addPolygon(map, {
  data: "switzerland.geojson",
  pattern: "cheese512.png",
  outline: true,
  outlineWidth: 3,
  outlineColor: "white",
  outlineDashArray: "_ ",
  fillOpacity: 0.7,
});
```

![](images/screenshots/swiss-cheese.png)

All the other options are documented on [our reference page](https://docs.maptiler.com/sdk-js/api/helpers/#polygon) and more examples are available [here](https://docs.maptiler.com/sdk-js/examples/?q=polygon+helper).

#### Point Layer Helper

> [!WARNING]
> `helpers.addPoint` is deprecated. Use [`PointLayer`](#point-layer) instead: it takes the same style options under shorter names (`color` for `pointColor`, …), and can be updated after it's added.

A point visualization may appear like the simplest of all, but we noticed this is where people get the most creative: cluster, data-driven variable radius, but also scaled with zoom, with or without labels, data-driven colors, etc. Our helper supports all of these and will fill-in with built-in default for what's missing.

Here is the simplest example, with a dataset loaded from a local file:

```ts
helpers.addPoint(map, {
  data: "public-schools.geojson",
});
```

if no color is specified, a random color is used and the default radius is ramped over the zoom level:
![](images/screenshots/points.png)

Here is the same dataset, but with _point clustering_ enabled:

```ts
helpers.addPoint(map, {
  data: "public-schools.geojson",
  cluster: true,
});
```

On the other hand, if clusters are enabled, the default color is fueled by the color ramp `TURBO` scaled from `10` to `10000` non-linearly resampled with the method `"ease-out-square"`. The size also varies from `minPointradius` (default: `10`) to `maxPointRadius` (default: `50`):
![](images/screenshots/points-clustered.png)

With the point helper, it's also possible to adapt the color and the radius based on a property. In the following example, we display a point for each public school, with the scaling factor being the number of students:

```ts
helpers.addPoint(map, {
  data: "public-schools.geojson",
  property: "students",
  pointColor: ColorRampCollection.PORTLAND.scale(200, 2000).resample("ease-out-sqrt"),
  pointOpacity: 0.8,
  minPointRadius: 6,
  maxPointRadius: 30,
  showLabel: true,
  zoomCompensation: false,
});
```

![](images/screenshots/nyc-schools.png)

Here, the`PORTLAND` color ramp is going to be used so that schools with `200` students or less will have the colors at the very beginning of the color ramp and schools with `2000` or more will have the color defined at the very end. Schools in between will be attributed a color in a non-linear fashion, following the `"ease-out-sqrt"` method (read **Color Ramps** section above for more info).

All the other options are documented on [our reference page](https://docs.maptiler.com/sdk-js/api/helpers/#point) and more examples are available [here](https://docs.maptiler.com/sdk-js/examples/?q=point+helper).

#### Heatmap Layer Helper

> [!WARNING]
> `helpers.addHeatmap` is deprecated. Use [`HeatmapLayer`](#heatmap-layer) instead: it takes the same style options (`color` for `colorRamp`), and can be updated after it's added.

The heatmap layer is a great alternative for visualizing a collection of sparse data, but it can be challenging to use, especially when one has to come up with their own color ramp from scratch. **The helper makes this much easier!**

Here is a minimalist example, using the default built-in `TURBO` color ramp:

```ts
helpers.addHeatmap(map, {
  data: "public-schools.geojson",
});
```

![](images/screenshots/heatmap-schools.png)

Some visualizations are created with a fixed geographic extent or zoom level in mind, whether it's a survey at the scale of a single neighborhood or statistics at a country scale. In this case, we want to tailor the color, radius, weight and intensity of the heatmap blobs exactly for these precise settings. In the following example, we disable the _zoom compensation_ to make sure radio and intensity are never zoom-dependant:

```ts
helpers.addHeatmap(map, {
  data: "public-schools.geojson",
  property: "students",
  // radius: how wide are the blobs
  radius: [
    { propertyValue: 100, value: 15 },
    { propertyValue: 800, value: 50 },
  ],
  // weight: how intense are the blob, as fueled by a property
  weight: [
    { propertyValue: 100, value: 0.1 },
    { propertyValue: 800, value: 1 },
  ],
  // A custom color ramp, must be used with its default interval of [0, 1]
  colorRamp: ColorRampCollection.MAGMA,
  zoomCompensation: false,
  opacity: 0.6,
  // a global factor applied to all the blobs, regardless of the property or zoom
  intensity: 1.2,
});
```

![](images/screenshots/heatmap-colorramp.png)
Turning off _zoom compensation_ allows for more accurate adjustments to the visualization at a specific zoom level, but it may not adapt as smoothly when zooming in or out.

All the other options are documented on [our reference page](https://docs.maptiler.com/sdk-js/api/helpers/#heatmap) and more examples are available [here](https://docs.maptiler.com/sdk-js/examples/?q=heatmap+helper).

### Other helpers

#### Convert GPX and KML to GeoJSON

In the [Polyline helper section](#polyline-layer-helper) above, we have seen that one can feed the helper directly with a path to a GPX or KML file, that is then converted under the hood client-side into a GeoJSON `FeatureCollection` object. This conversion feature is also exposed and can be used as such:

```ts
import { gpx } from "@maptiler/sdk";

// ... assuming inside an async function

// Fetching the GPX file as a string:
const gpxFilePath = "some_gps_trace.gpx";
const gpxResponse = await fetch(gpxFilePath);
const gpxStr = await res.text();

// Converting the GPX payload into a GeoJSON FeatureCollection:
const features = maptilersdk.gpx(gpxStr);
```

And for KML files:

```ts
import { kml } from "@maptiler/sdk";

// ... assuming inside an async function

// Fetching the KML file as a string:
const kmlFilePath = "some_gps_trace.kml";
const kmlResponse = await fetch(kmlFilePath);
const kmlStr = await res.text();

// Converting the KML payload into a GeoJSON FeatureCollection:
const features = maptilersdk.gpx(kmlStr);
```

#### Take Screenshots, programmatically

There are two different ways to create screenshot, corresponding to two very different usecases. Note that screenshots will not contain _DOM elements_ such as `Marker` and `Popup`, since those are not part of the rendering context.

**1. Get a `blob` of a screenshot, PNG encoded:**

```ts
import { Map, helpers } from "@maptiler/sdk";

// ... initialize a Map instance, wait for the "load" or "ready" event ...

// Inside an async function, or with using .then()
const blob = await helpers.takeScreenshot(map);
```

The returned `Blob` of a PNG image file can be very handy if the goal is to programmatically further manipulate the screenshot, such as sending it to some feedback endpoint with a POST request.

**2. Download a PNG file:**

```ts
import { Map, helpers } from "@maptiler/sdk";

// ... initialize a Map instance, wait for the "load" or "ready" event ...

// No need to be inside an async function, the download will be triggered when the file is ready
maptilersdk.helpers.takeScreenshot(map, {
  download: true,
  filename: "map_screenshot.png",
});
```

Getting a file directly is a nice option that can be useful to share some debugging context with colleagues, compare multiple styles, or share your creation on social media.

> 📣 _**Note:**_ Keep in mind that MapTiler data are copyrighted and their usage is restricted. This include MapTiler built-in styles and tilesets, among others. In case of doubt, do not hesitate to read our [terms](https://www.maptiler.com/terms/) or to ask our [support team](https://www.maptiler.com/contacts/).

### Caching

Starting from v2, MapTiler SDK introduced the **caching** of tiles and fonts served by MapTiler, which can represent a large chunk of the data being fetched when browsing a map. This caching leverages modern browsers caching API so it's well-managed and there is no risk of bloating! When we update **MapTiler Planet** or our **official styles**, the caching logic will detect it and automatically invalidate older versions of the tiles that were previously cached.

Caching greatly improves the performance at load time and positively impacts the user experience, for this reason, it is **enabled by default**. If for debugging purposes or for a very specific use-case caching needs to be disabled, then it is possible:

```ts
import { config } from "@maptiler/sdk";

config.caching = false;
```

### Prefetching (experimental)

The SDK can prefetch tiles ahead of camera movements and store them in the browser cache, so they render instantly when the map arrives at the destination. This is an **experimental** feature — the API may change in future releases.

> ⚠️ **API Key Usage**: Every prefetched tile counts against your MapTiler Cloud API key quota. Use narrow zoom ranges and small geographic areas where possible.

#### Enabling

Pass `useExperimentalTilePreloading: true` when creating the map:

```ts
import { Map } from "@maptiler/sdk";

const map = new Map({
  container: "map",
  useExperimentalTilePreloading: true,
});
```

#### Prefetching on camera animations

Once enabled, pass `experimental_preload` in the options of any camera animation method. Tiles are fetched before the animation starts, so they are ready when the camera arrives.

**`flyTo`** — prefetches tiles visible at the destination:

```ts
map.flyTo({
  center: [-74.006, 40.7128],
  zoom: 14,
  experimental_preload: { maxTiles: 256 },
});
```

**`panTo`** — prefetches tiles along the pan path:

```ts
map.panTo([-74.006, 40.7128], {
  experimental_preload: {},
});
```

**`easeTo`** — prefetches tiles along the ease path:

```ts
map.easeTo({
  center: [-74.006, 40.7128],
  zoom: 12,
  experimental_preload: {},
});
```

**`fitBounds`** — prefetches tiles for the destination viewport:

```ts
map.fitBounds([[-74.1, 40.6], [-73.9, 40.8]], {
  experimental_preload: { maxTiles: 128 },
});
```

**`zoomTo`** — prefetches tiles for the target zoom level:

```ts
map.zoomTo(15, {
  experimental_preload: {},
});
```

The `experimental_preload` object accepts these options:

| Option | Type | Default | Description |
|---|---|---|---|
| `maxTiles` | `number` | `512` | Maximum tiles to fetch. Tiles beyond this limit are silently dropped. |
| `onProgress` | `(done, total, tileID?) => void` | — | Called after each tile fetch attempt (success or failure). |
| `onError` | `(error) => void` | — | Called when a tile fails to load. |

#### Prefetching manually

Three methods let you prefetch tiles independently of camera animations.

**`experimental_preloadTilesForBounds`** — fetches all tiles within a bounding box across a zoom range:

```ts
await map.experimental_preloadTilesForBounds({
  bounds: map.getBounds(),
  minZoom: 8,
  maxZoom: 12,
  onProgress: (done, total) => console.log(`${done}/${total}`),
});
```

**`experimental_preloadTilesForCameraPositions`** — fetches tiles visible from one or more camera viewpoints:

```ts
await map.experimental_preloadTilesForCameraPositions({
  positions: [
    { lng: -74.006, lat: 40.7128, zoom: 12 },
    { lng: -73.935, lat: 40.730,  zoom: 14, pitch: 45 },
  ],
  maxTiles: 256,
});
```

**`experimental_preloadTiles`** — fetches a specific list of tiles by ID (`"z/x/y"` format):

```ts
await map.experimental_preloadTiles({
  tileIDs: ["12/1205/1540", "12/1206/1540"],
  onError: (err) => console.error(err),
});
```

#### Global config options

Two `config` properties tune the prefetching behaviour globally:

```ts
import { config } from "@maptiler/sdk";

// Number of camera positions sampled along a path for panTo/easeTo/fitBounds/zoomTo (default: 4)
config.experimental_defaultPathSampleSteps = 6;

// Number of concurrent tile fetch workers (default: 4)
config.experimental_defaultWorkerCount = 8;
```

### Easy access to MapTiler API

Our map SDK is not only about maps! We also provide plenty of wrappers to our API calls!

> 📣 _**Note:**_ If you need <ins>only the API Client library</ins> to use in a headless fashion and without any map display, check out out [API Client library](https://docs.maptiler.com/client-js/) for browser and NodeJS. It's exactely what is down below and only that, in a minimalistic [TypeScript package](https://github.com/maptiler/maptiler-client-js) 🐙.

#### 🔍 Geocoding

> ✅ Please, use geocoding functions only from client-side (browser) and do not 🚫 **store** or **redistribute** MapTiler API data. In case of doubt, consult the [terms](https://www.maptiler.com/cloud/terms/#explicitly-prohibited-use) ⚖️

##### Forward

You want to know the longitude and latitude of a specific place, use the forward geocoding:

```ts
// in an async function, or as a 'thenable':
const result = await maptilersdk.geocoding.forward("paris");
```

You can provide some options such as:

- the proximity, given a lon-lat position, to sort the results
- one of more languages to get the results into
- a bounding geo box, to restrict the search to a given window

Read more about forward geocoding on our [official documentation](https://docs.maptiler.com/client-js/geocoding/#forward).

##### Reverse

You want to know the name of a place, given a longitude-latitude? Use the reverse geocoding:

```ts
// in an async function, or as a 'thenable':
const result = await maptilersdk.geocoding.reverse([6.249638, 46.402056]);
```

The same option object as the forward geocoding can be provided.

Read more about reverse geocoding on our [official documentation](https://docs.maptiler.com/client-js/geocoding/#reverse).

##### Language

For both _forward_ and _reverse_ geocoding, this library provides a list of supported languages as shorthands to [ISO language codes](https://en.wikipedia.org/wiki/ISO_639-1). The result will be provided in multiple languages if the `language` option is an array:

```ts
const result = await maptilersdk.geocoding.forward("paris", { language: [maptilersdk.geocoding.languages.SPANISH, maptilersdk.geocoding.languages.KOREAN] });
```

The special language `AUTO` will detect the platform/browser preferred language.

#### 🕵️‍♂️ Geolocation

The geolocation service provides location information of a visitor using its IP address.

The geolocation uses the IP address of a visitor to provide information about their location, such as city, region, country, timezone, etc. The precision is lower than GPS but does not require visitors to explicitly enable the location service from their web browser.

There is only a single function:

```ts
// in an async function, or as a 'thenable':
const result = await maptilersdk.geolocation.info();
```

Read more about geolocation on our [official documentation](https://docs.maptiler.com/client-js/geolocation/).

#### 🌐 Coordinates

If you are already familiar with [epsg.io](https://epsg.io/) (created by MapTiler), then you may find it convenient to access the details of more than 10 thousands coordinate reference systems (CRS) programmatically, as well as transform coordinates from one system to another!

##### Search

The `search` lets you perform a query in a free-form fashion. Here are some examples:

```ts
// in an async function, or as a 'thenable':
const resultA = await maptilersdk.coordinates.search('mercator');
const resultB = await maptilersdk.coordinates.search('plate carree');
const resultC = await maptilersdk.coordinates.search('france');
const resultD = await maptilersdk.coordinates.search('code:4326', {transformations: true}));
```

The `transformations` options retrieve a lot more details about the CRS that MapTiler API is able to transform to/from than just their IDs.

Read more about searching coordinate systems on our [official documentation](https://docs.maptiler.com/client-js/coordinates/#search).

##### Transform

Transforming a couple of coordinates from one system to another can be challenging, for example, most countries have their own official system, yet web mapping tools are more often than not exclusive to [WGS84](https://epsg.io/4326).

If not provided, both the source (`sourceCrs`) and the destination (`targetCrs) are defaulted to **EPSG:4326\*\*** (in other words, [WGS84](https://epsg.io/4326)). Here is how to use this feature:

```ts
// in an async function, or as a 'thenable':

// Providing one coordinate to transform, with a target CRS being EPSG:9793 (RGF93 v2 / Lambert-93, France official CRS)
const resultA = await maptilersdk.coordinates.transform([1, 45], { targetCrs: 9793 });

// Using the same logic, we can pass up to 50 coordinates to be transformed
const resultB = await maptilersdk.coordinates.transform(
  [
    [10, 48],
    [1, 45],
  ],
  { targetCrs: 9793 },
);
```

Read more about transforming coordinates on our [official documentation](https://docs.maptiler.com/client-js/coordinates/#transform).

#### 💽 Data

MapTiler gives its users the possibility to [upload and create data](https://cloud.maptiler.com/data/), manually with a user interface or by uploading a GPX, GeoJSON, KML or shp file. A unique ID is associated with each dataset so that we can later access it programmatically to retrieve a GeoJSON equivalent of it:

```ts
// in an async function, or as a 'thenable':
const result = await maptilersdk.data.get("my-dataset-unique-id");
```

Since the result is a GeoJSON, it can easily be added to a `map` with `.addSource()` and `.addLayer()`.

Read more about fetching your own data on our [official documentation](https://docs.maptiler.com/client-js/data/).

#### 🗺️ Static maps

> ✅ Please, use static maps URLs only from client side `<img>` elements, and do not 🚫 store or redistribute the static map files. In case of doubt, consult the [terms](https://www.maptiler.com/cloud/terms/#explicitly-prohibited-use) ⚖️

Maptiler provides many possibilities for creating static maps as PNG, JPEG or WebP images. They all offer the possibilities to:

- Choose from one of the MapTiler styles or your own
- Add markers with a custom icon (or default icon with a custom color)
- Add a path or polygon, with a parametric line width and color and a parametric filling color

Three modes are available: `centered`, `bounded` and `automatic`.

> 📣 _**important:**_ <span style="text-decoration: underline">only image **URLs** are returned.</span>  
> Contrary to the other functions of this library, the static map functions **do not** perform any query to MapTiler API, instead they build the image URL for you to use in `<img>` elements.

##### Map Styles

In the following static map functions, the `option` object features a `style` property that can be a string or one of the built-in style shorthands, listed in [Many styles to choose from](#many-styles-to-choose-from).

##### Centered static maps

This type of map is centered on a longitude-latitude coordinate and the zoom level must also be provided (from `0`: very zoomed out, to `22`: very zoomed in).  
Note that if a path or markers are provided, the framing of the map will not automatically adapt to include those (use the `automatic` mode for that).

```ts
const imageLink = maptilersdk.staticMaps.centered(
  // center position (Boston)
  [-71.0608, 42.362114],

  // zoom level
  12.5,

  // Options
  {
    // Request a hiDPI/Retina image
    hiDPI: true,

    // Output image size
    width: 1000,
    height: 1000,

    // Map style
    style: maptilersdk.MapStyle.OUTDOOR,
  },
);
```

Read more about centered static maps on our official [API documentation](https://docs.maptiler.com/cloud/api/static-maps/#center-based-image).

##### Bounded static maps

This type of map requires a bounding box made of two points: the south-west bound and the north-east bound. The zoom level cannot be provided and is automatically deduced from the size of the bounding box.

```ts
const imageLink = maptilersdk.staticMaps.bounded(
  // The bounding box on Europe
  [
    -24, // west bound (min x)
    34.5, // south bound (min y)
    32, // east bound (max x)
    71, // north bound (max y)
  ],

  // Options
  {
    hiDPI: true,
    width: 2048,
    height: 2048,
    style: maptilersdk.MapStyle.STREETS.DARK,

    // Extra space that will add around the bounding box, in percentage
    // (0.1 = 10% is actually the dafault)
    padding: 0.1,
  },
);
```

Since the zoom level cannot be provided, the level of details is dictated by the size of the output image. here is an example:

|                      `2048 x 2048`                      |                      `1024 x 1024`                      |
| :-----------------------------------------------------: | :-----------------------------------------------------: |
| ![](images/screenshots/static-bounded-europe-2048.jpeg) | ![](images/screenshots/static-bounded-europe-1024.jpeg) |

As you may notice, the geo bounding box could have very different proportions than the output image size. In the following example, we place the very same bounding box around Portugal, which has a this particular strip looking shape. We also add a `path` that repeats exactly the same bounding box to show the difference between the provided bounding box and the final image. We kept the default padding of 10%:

|                         `2048 x 2048`                          |                         `1024 x 2048`                          |
| :------------------------------------------------------------: | :------------------------------------------------------------: |
| ![](images/screenshots/static-bounded-portugal-2048x2048.jpeg) | ![](images/screenshots/static-bounded-portugal-1024x2048.jpeg) |

Read more about bounded static maps on our official [API documentation](https://docs.maptiler.com/cloud/api/static-maps/#bounds-based-image).

##### Automatic static maps

As we have seen with centered and bounded maps, providing all the parameters is nice but can be cumbersome for the simplest use cases. This is why MapTiler also provides static maps that fit automatically whatever you need to place inside: path or markers.

In the following example, we are going to load a cycling track recorded by one of our team members in Montreal, Canada. The track, originally a GPX file, was pushed to MapTiler Data and is now made available as a GeoJSON:

```ts
// Fetching the GeoJSON
const bikeTrack = await maptilersdk.data.get("the-id-of-a-bike-track-in-montreal");

// Extracting the track points with the shape [[lng, lat], [lng, lat], ...]
const trackPoints = bikeTrack.features[0].geometry.coordinates[0].map((p) => p.slice(0, 2));

const imageLink = maptilersdk.staticMaps.automatic({
  // hiDPI/Retina precision
  hiDPI: true,

  // A fairly large output image
  width: 2048,
  height: 1024,

  // A grey style on which the track will pop!
  style: maptilersdk.MapStyle.BASE.LIGHT,

  // Draw a path with the trackpoints
  path: trackPoints,

  // Adding a marker for the starting point, with a custom color (array of shape [lng, lat, color])
  markers: [trackPoints[0][0], trackPoints[0][1], "#0a0"],

  // Showing the track in red
  pathStrokeColor: "red",
});
```

And voila!

![static map with bike path](images/screenshots/static-with-path.jpeg)

> 📣 _**Note:**_ The GeoJSON for this track contains 9380 couples of coordinates, which is a lot! In order to send the track to MapTiler static maps API, the client simplifies the long paths while keeping a high degree of precision using a very fast [Ramer-Douglas-Peucker algorithm](https://en.wikipedia.org/wiki/Ramer%E2%80%93Douglas%E2%80%93Peucker_algorithm).

Read more about bounded static maps on our official [API documentation](https://docs.maptiler.com/cloud/api/static-maps/#auto-fitted-image).

#### 🏔️ Elevation

With the elevation API, it's possible to get the elevation in meters from any location. It's possible to lookup and compute elevation for a single location, to provide a batch of points, from a GeoJSON LineString or a GeoJSON MultiLineString!

> ℹ️ Under the hood, the elevation API is fueled by MapTiler **RGB Terrain** raster tileset, which is a composite of many high-resolution DEMs from all over the world, currated and processed by our geodata team! The same dataset is also fueling our SDK's elevation (3D terrain) and the hillshading we use in many of our styles.

> 📣 Note for **TypeScript** users: internaly, the elevation feature relies on some _GeoJSON_ types definitions that can be found in this NPM package: `@types/geojson`. Namely `LineString`, `MultiLineString` and `Position`. It may improve your developer experience to also use these types.

Let's see how to use it:

##### At a single location

```ts
// Not mandatory, but it's to explain where the type comes from:
import { Position } from "geojson";

const montBlancPeak: Position = [6.864884, 45.832743];
const elevatedPosition = await maptilersdk.elevation.at(montBlancPeak);
```

The returned value is also a _GeoJSON_ `Position` array, but with three elements: `[lng, lat, elevation]`.

Read more about elevation lookup for a single location in our [official documentation](https://docs.maptiler.com/client-js/elevation/#at).

##### Batch mode

```ts
// Not mandatory, but it's to explain where the type comes from:
import { Position } from "geojson";

const peaks: Position[] = [
  [6.864884, 45.832743], // Mont Blanc, Alps
  [86.925, 27.9881], // Mount Everest, Himalayas
  [-70.0109, -32.6532], // Aconcagua, Andes
  [-151.0064, 63.0695], // Denali, Alaska
  [37.3556, -3.0674], // Mount Kilimanjaro
  [42.4453, 43.3499], // Mount Elbrus, Caucasus
  [137.1595, -4.0784], // Puncak Jaya, Sudirman Range
  [-140.4055, 60.5672], // Mount Logan, Saint Elias Mountains
  [138.73111, 35.358055], // Mount Fuji
];

const elevatedPeaks = await maptilersdk.elevation.batch(peaks);
```

Read more about elevation lookup for a batch of locations in our [official documentation](https://docs.maptiler.com/client-js/elevation/#batch).

##### From a GeoJSON LineString

In the _GeoJSON_ LineString case, it clones the entire structure and the position arrays of the clone will contain three elements: `[lng, lat, elevation]`. The original LineString is not mutated nor pointed at.

```ts
// Not mandatory, but it's to explain where the type comes from:
import { LineString } from "geojson";

const someLineString: LineString = {
  type: "LineString",
  coordinates: [
    [6.864884, 45.832743],
    [86.925, 27.9881],
    [-70.0109, -32.6532],
  ],
};

const someElevatedLineString = await maptilersdk.elevation.fromLineString(someLineString);
// someElevatedLineString is also of type LineString
```

Read more about elevation lookup for a `LineString` in our [official documentation](https://docs.maptiler.com/client-js/elevation/#linestring).

##### From a GeoJSON MultiLineString

In the _GeoJSON_ MultiLineString case, it clones the entire structure and the position arrays of the clone will contain three elements: `[lng, lat, elevation]`. The original MultiLineString is not mutated nor pointed at.

```ts
// Not mandatory, but it's to explain where the type comes from:
import { MultiLineString } from "geojson";

const someMultiLineString: MultiLineString = {
  type: "LineString",
  coordinates: [
    [
      [6.864884, 45.832743],
      [86.925, 27.9881],
      [-70.0109, -32.6532],
    ],
    [
      [-151.0064, 63.0695],
      [37.3556, -3.0674],
      [42.4453, 43.3499],
    ],
    [
      [137.1595, -4.0784],
      [-140.4055, 60.5672],
      [138.73111, 35.358055],
    ],
  ],
};

const someElevatedMultiLineString = await maptilersdk.elevation.fromMultiLineString(someMultiLineString);
// someElevatedMultiLineString is also of type MultiLineString
```

Read more about elevation lookup for a `MultiLineString` in our [official documentation](https://docs.maptiler.com/client-js/elevation/#multilinestring).

##### Caching

In order to increase performance while reducing unnecessary elevation data fetching, the elevation tiles are cached. This is particularly important for the LineString and MultiLineString lookups because GeoJSON data are likely to come from a recorded or planned route, where position points are very close to one another.

#### 🧭 Routing

The `routing` module wraps the MapTiler Routing API, with a set of functions for each of its services. All of them share the same [request options and error handling](#request-options-and-errors).

##### Directions

The directions service computes a route between two or more locations, by car, truck, bicycle or on foot. The response contains a summary of the route (travel time, distance, bounding box), the geometry of each leg between waypoints and turn-by-turn steps with navigation instructions.

Directions are available with both HTTP methods: `directionsPost` supports every feature of the API, and `directionsGet` sends the request as URL query parameters, with a few features left out.

###### Using POST

The only mandatory parts are the `profile` (`car`, `truck`, `bicycle` or `pedestrian`) and at least two `locations`:

```ts
// in an async function, or as a 'thenable':
const result = await maptilersdk.routing.directionsPost({
  profile: "car",
  locations: [
    { lon: 14.4213, lat: 50.0875 }, // Prague
    { lon: 16.6068, lat: 49.1951 }, // Brno
  ],
});

// Travel time in seconds and distance in the response units
const { totalTime, totalLength } = result.route.summary;
```

You can provide many more options, such as:

- the `profileOptions` matching the chosen profile, e.g. the car routing mode (fastest, shortest or balanced), the truck dimensions and weight, the bicycle type or the walking speed
- `avoidances` of toll roads, ferries or highways, as part of the car and truck `profileOptions`
- either a `departureTime` or an `arrivalTime`
- a `heading` (preferred direction of travel) and a `waypoint` flag on each location
- `avoidLocations`, a GeoJSON `MultiPoint` or `MultiPolygon` of places the route must not go through
- `response` options: distance units (`km` or `mi`), language of the instructions, number of alternate routes (up to 3) and the level of detail (`legs`, `steps` or `instructions`)

```ts
const result = await maptilersdk.routing.directionsPost({
  profile: "truck",
  profileOptions: {
    height: 4,
    weight: 18,
    hazmat: true,
    avoidances: { tolls: true },
  },
  locations: [
    { lon: 14.4213, lat: 50.0875 },
    { lon: 16.6068, lat: 49.1951 },
  ],
  departureTime: "2026-12-01T08:00",
  response: {
    units: "km",
    language: "en",
    alternates: 2,
    additionalData: { detailLevel: "instructions" },
  },
});

// Turn-by-turn instructions of the first leg
for (const step of result.route.legs[0].steps ?? []) {
  console.log(step.maneuver?.instruction);
}

// Alternate routes have the same shape as the main route
const alternateRoutes = result.alternates ?? [];
```

> 📣 Note for **TypeScript** users: `profileOptions` are typed according to the `profile`, so passing bicycle options to a car route, or setting both `departureTime` and `arrivalTime`, is caught at compile time.

<!-- Read more about directions with POST in our [official documentation](https://docs.maptiler.com/client-js/api/variables/services_routing.routing/#directionspost). -->

###### Using GET

`directionsGet` accepts the same request as `directionsPost`, except for the fields that cannot be expressed as query parameters: the per-location `heading` and `waypoint`, and `avoidLocations`. Use `directionsPost` if you need any of them.

```ts
const result = await maptilersdk.routing.directionsGet({
  profile: "pedestrian",
  profileOptions: { walkingSpeed: 4 },
  locations: [
    { lon: 14.4005, lat: 50.0909 }, // Prague Castle
    { lon: 14.4213, lat: 50.0875 }, // Old Town Square
  ],
});
```

<!-- Read more about directions with GET in our [official documentation](https://docs.maptiler.com/client-js/api/variables/services_routing.routing/#directionsget). -->

###### Route geometry

The geometry of each route leg is decoded for you into an array of _GeoJSON_ positions `[lng, lat]`, so it can be used right away, for example to display the route on a map with the [polyline helper](#polyline-layer-helper), or as the `path` of an [automatic static map](#automatic-static-maps):

```ts
// Not mandatory, but it's to explain where the type comes from:
import { LineString } from "geojson";

const routeLine: LineString = {
  type: "LineString",
  coordinates: result.route.legs.flatMap((leg) => leg.geometry),
};

maptilersdk.helpers.addPolyline(map, {
  data: {
    type: "FeatureCollection",
    features: [{ type: "Feature", properties: {}, geometry: routeLine }],
  },
  outline: true,
});
```

##### Request options and errors

All routing functions accept a second argument with options applying to the request itself:

- `apiKey` to use a different API key than the one in `config`
- `fetchExtras` with extra options for the underlying `fetch()` call, e.g. a `signal` to abort the request
- `adjustSearchParams`, a callback that can modify the URL search parameters before the request is sent
- `session` to override the global `config.session` setting for this request. When enabled, the MapTiler session ID is added to the request, which allows session-based billing

When the API returns an error, a `ServiceError` is thrown. Its message includes the error message from the API, and its `res` property holds the HTTP response, from which you can read the error `code` (see the `ApiErrorCode` type for the known values):

```ts
const controller = new AbortController();

try {
  const result = await maptilersdk.routing.directionsPost(request, {
    fetchExtras: { signal: controller.signal },
  });
} catch (error) {
  if (error instanceof maptilersdk.ServiceError) {
    const { code } = await error.res.json(); // e.g. "MT_PATH_NOT_FOUND"
  }
}
```

#### 🧮 Math

Some operations can be fairly repetitive: WGS84 to Mercator, WGS84 to _zxy_ tile index, the distance between two points with the Haversine formula, etc. As a result, we have decided to expose a `math` package providing the most recurrent feature, so that, just like us at MapTiler, you no longer need to copy-paste the same function from your previous project!

The `math` package differs from the others in the sense that it does not call the MapTiler API, instead, it operates fully on the machine it's running on.

Here are some examples:

```ts
// Not mandatory, but it's to explain where the type comes from:
import { Position } from "geojson";

// Some constants
const earthRadius = maptilersdk.math.EARTH_RADIUS;
const earthCircumference = maptilersdk.math.EARTH_CIRCUMFERENCE;

const montBlancPeakWgs84: Position = [6.864884, 45.832743];

// From WGS84 to Mercator
const montBlancPeakMerc = maptilersdk.math.wgs84ToMercator(montBlancPeakWgs84); // also of type Position

// From Mercator to WGS84
const montBlancPeakWgs84Again = maptilersdk.math.mercatorToWgs84(montBlancPeakMerc);

// A great-circle distance in meter:
const from: Position = /* ... */;
const to: Position = /* ... */;
const distance = maptilersdk.math.haversineDistanceWgs84(from, to);

// Full distance of a route made of many positions
const route: Position[] = /* ... */;
const totalDistance = maptilersdk.math.haversineCumulatedDistanceWgs84(route);

// Lon lat to tile index, given a zoom level. An [x, y] array is returned
const tileXY = maptilersdk.math.wgs84ToTileIndex(montBlancPeakWgs84, 14);
// Possible to have floating point tile indices with a third argument to `false`

// and many more!
```

Please find out more about the math package in our [official documentation](https://docs.maptiler.com/client-js/math):

### Telemetry

The telemetry is very valuable to the team at MapTiler because it shares information about where to add the extra effort. It also helps spotting some incompatibility issues that may arise between the SDK and a specific version of a module.

It consists in sending metrics about usage of the following features:

- SDK version [string]
- API key [string]
- MapTiler session ID [string]
- if sessions are enabled (`config.session`) [boolean]
- if tile caching is enabled [boolean]
- if language specified at initialization [boolean]
- if terrain is activated at initialization [boolean]
- if globe projection is activated at initialization [boolean]
- viewer type, `Map` or `ImageViewer` [string]
- SDK build format, `umd`, `esm-cdn`, `es` or `dev` [string]

In addition, each official module will be added to a list, alongside its version number.

Telemetry is enabled by default but can be opted-out by setting `telemetry` value of `config` to `false`.

```ts
import * as maptilersdk from "@maptiler/sdk";

maptilersdk.config.telemetry = false;
```

<br>

## Migration Guide

- [How to migrate/switch from Mapbox to MapTiler](https://docs.maptiler.com/sdk-js/examples/switch-from-mapbox/)
- [How to migrate/switch from MapLibre to MapTiler](https://docs.maptiler.com/sdk-js/examples/switch-from-maplibre/)

<br>

## 💬 Support

- 📚 [Documentation](https://docs.maptiler.com/sdk-js/) - Comprehensive guides and API reference
- ✉️ [Contact us](https://maptiler.com/contact) - Get in touch or submit a request
- 🐦 [Twitter/X](https://twitter.com/maptiler) - Follow us for updates

<br>

---

<br>

## 🤝 Contributing

We love contributions from the community! Whether it's bug reports, feature requests, or pull requests, all contributions are welcome:

- Fork the repository and create your branch from `main`
- If you've added code, add tests that cover your changes
- Ensure your code follows our style guidelines
- Give your pull request a clear, descriptive summary
- Open a Pull Request with a comprehensive description

<br>

## 📄 License

This project is licensed under the BSD 3-Clause License – see the [LICENSE](./LICENSE) file for details.

<br>

## 🙏 Acknowledgements

This project is built on the shoulders of giants:

- [MapLibre GL JS](https://maplibre.org/) – The open-source mapping library
- [OpenStreetMap](https://openstreetmap.org/) – The free wiki world map

<br>

<p align="center" style="margin-top:20px;margin-bottom:20px;"> <a href="https://cloud.maptiler.com/account/keys/" style="display:inline-block;padding:12px 32px;background:#F2F6FF;color:#000;font-weight:bold;border-radius:6px;text-decoration:none;"> Get Your API Key <sup style="background-color:#0000ff;color:#fff;padding:2px 6px;font-size:12px;border-radius:3px;">FREE</sup><br /> <span style="font-size:90%;font-weight:400;">Start building with 100,000 free map loads per month ・ No credit card required.</span> </a> </p>

<br>

<p align="center"> 💜 Made with love by the <a href="https://www.maptiler.com/">MapTiler</a> team <br />
<p align="center">
  <a href="https://www.maptiler.com/interactive-maps/">Website</a> •
  <a href="https://docs.maptiler.com/sdk-js/">Documentation</a> •
  <a href="https://github.com/maptiler/maptiler-sdk-js/">GitHub</a>
</p>
