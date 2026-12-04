import { Map, StyleSpecificationWithMetaData, type ImageViewer, type ImageViewerConstructorOptions, type MapOptions } from "../src";

declare global {
  interface Window {
    __map: Map;
    __imageViewer: ImageViewer;
    __pageObjects: Record<string, any>;
    __pageLoadTimeout: number;
    notifyScreenshotStateReady: (data: TTestTransferData) => Promise<void>;
    notifyTest: (data: TTestTransferData) => Promise<void>;
    setFixtureWithConfig: (config: { id: string; options: MapOptions; requiresScreenShot?: boolean }) => Promise<void>;
    setFixtureMapStyle: (style: string | StyleSpecificationWithMetaData) => Promise<void>;
    createImageViewer: (options?: Partial<ImageViewerConstructorOptions>) => Promise<void>;
    waitForImageViewerIdle: () => Promise<void>;
    __MT_SDK_VERSION__: string;
    __MT_NODE_ENV__: string | undefined;
    __MT_BUILD_FORMAT__: "es" | "umd" | "dev";
    __missingImageResolvers: {
      points: Record<string, [number, number]>;
      colors: Record<string, [number, number, number]>;
      calls: { sdk: string[]; user: string[] };
      missing: string[];
      styleLoads: number;
      idleStyleLoads: number;
      reset: () => void;
      swapStyle: () => void;
    };
    __dataLayer: {
      datasetId: string;
      circleColor: [number, number, number];
      point: [number, number];
      layerId: string;
      sourceId: string;
      events: string[];
      loads: number;
      idleLoads: number;
      reset: () => void;
      swapStyle: (kind: "url" | "object") => void;
      getSublayerIds: () => string[];
    };
    __testUtils?: {
      getHaloConfig: () => any;
      getSpaceConfig: () => any;
      hasHalo: () => boolean;
      hasSpace: () => boolean;
    };
  }

  type TTestTransferData = string | number | boolean | string[] | number[] | boolean[] | null | Record<string, unknown> | [number, number];
}

export {};
