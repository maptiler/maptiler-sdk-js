import { describe, expect, it, vi } from "vitest";
import type { CustomRenderMethodInput } from "maplibre-gl";
import type { Map as MapSDK } from "../src/Map";
import { CubemapLayer } from "../src/custom-layers/CubemapLayer";
import { RadialGradientLayer } from "../src/custom-layers/RadialGradientLayer";

// Space and halo are added on every style load. On a map whose WebGL context is lost, adding
// them threw "Cannot compile shader" (RD-2528). They now skip setup and drawing, and are set up
// again when the map re-adds them to the restored context.

/** A lost WebGL context: every call is a no-op, as a lost context's are. */
function createLostGL() {
  const calls: string[] = [];
  const gl = new Proxy(
    { isContextLost: () => true },
    {
      get(target, prop: string) {
        if (prop in target) return target[prop as keyof typeof target];
        return () => {
          calls.push(prop);
          return null;
        };
      },
    },
  );
  return { gl: gl as unknown as WebGL2RenderingContext, calls };
}

function createMap() {
  return { isGlobeProjection: () => true, fire: vi.fn(), triggerRepaint: vi.fn() } as unknown as MapSDK;
}

const renderOptions = {} as CustomRenderMethodInput;

describe("custom layers on a lost WebGL context", () => {
  it("CubemapLayer is added and drawn without compiling or throwing", () => {
    const { gl, calls } = createLostGL();
    const layer = new CubemapLayer(true);

    expect(() => {
      layer.onAdd(createMap(), gl);
      layer.prerender(gl, renderOptions);
      layer.render(gl, renderOptions);
    }).not.toThrow();
    expect(calls).not.toContain("compileShader");
    expect(calls).not.toContain("drawElements");
  });

  it("RadialGradientLayer is added and drawn without compiling or throwing", () => {
    const { gl, calls } = createLostGL();
    const layer = new RadialGradientLayer(true);

    expect(() => {
      layer.onAdd(createMap(), gl);
      layer.render(gl, renderOptions);
    }).not.toThrow();
    expect(calls).not.toContain("compileShader");
    expect(calls).not.toContain("drawArrays");
  });
});
