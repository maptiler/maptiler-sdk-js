import { defineConfig } from 'vite';
import packagejson from './package.json';

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        mapLoad: 'public/mapLoad.html',
        rtlTextPlugin: 'public/rtlTextPlugin.html',
        animatedRouteLayer: 'public/animatedRouteLayer.html',
        haloSpace: 'public/haloSpace.html',
        pointLayer: 'public/pointLayer.html',
        markerCanvas: 'public/markerCanvas.html',
        missingImageResolvers: 'public/missingImageResolvers.html',
        dataLayer: 'public/dataLayer.html',
        dataLayers: 'public/dataLayers.html',
        imageViewer: 'public/imageViewer.html',
        languageExpressions: 'public/languageExpressions.html',
        markers: 'public/markers.html',
        terrain: 'public/terrain.html',
        contextLoss: 'public/contextLoss.html',
        markerVisibility: 'public/markerVisibility.html',
        markerVisibilityEffects: 'public/markerVisibilityEffects.html',
      },
    },
  },
  root: './e2e',
  define: {
    __MT_SDK_VERSION__: JSON.stringify(packagejson.version),
    __MT_BUILD_FORMAT__: JSON.stringify("dev"),
    __MT_NODE_ENV__: JSON.stringify(process.env.NODE_ENV),
  },
});
