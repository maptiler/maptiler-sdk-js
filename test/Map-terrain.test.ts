import { afterEach, describe, expect, it, vi } from "vitest";
import type { TerrainSpecification } from "maplibre-gl";
import { Map } from "../src/Map";

// `enableTerrain` called before the map has loaded used to also add the terrain
// on "moveend". MapLibre 6 fires "moveend" from `resize()`, which can run before
// the style has loaded, so `addSource` threw "Style is not done loading.".

const TERRAIN_SOURCE_ID = "maptiler-terrain";

/**
 * An SDK Map with no WebGL behind it, still loading. Its sources live in a set, and
 * `addSource` throws as MapLibre's does when the style is not loaded or the id is taken.
 */
function createLoadingMap() {
  const map = Object.create(Map.prototype) as Map;
  const style = { _loaded: false };
  const sources = new Set<string>();
  let terrain: TerrainSpecification | null = null;

  // class field initialisers and the style do not exist without the constructor
  Object.assign(map, { style, isTerrainEnabled: false, terrainExaggeration: 1 });

  vi.spyOn(map, "loaded").mockReturnValue(false);
  vi.spyOn(map, "getTerrain").mockImplementation(() => terrain);
  vi.spyOn(map, "getSource").mockImplementation(((id: string) => (sources.has(id) ? { id } : undefined)) as never);
  const addSource = vi.spyOn(map, "addSource").mockImplementation((id: string) => {
    if (!style._loaded) throw new Error("Style is not done loading.");
    if (sources.has(id)) throw new Error(`Source "${id}" already exists.`);
    sources.add(id);
    return map;
  });
  const setTerrain = vi.spyOn(map, "setTerrain").mockImplementation((spec: TerrainSpecification | null) => {
    terrain = spec;
    return map;
  });
  const on = vi.spyOn(map, "on");

  const loadStyle = () => {
    style._loaded = true;
    map.fire("style.load");
  };

  const dataListenerCount = () => on.mock.calls.filter(([type]) => type === "data").length;

  return { map, style, addSource, setTerrain, loadStyle, dataListenerCount };
}

describe("Map.enableTerrain before the map has loaded", () => {
  it("does not add the terrain source when moveend fires before the style has loaded", () => {
    const { map, addSource, setTerrain } = createLoadingMap();

    map.enableTerrain();

    // MapLibre's resize() fires movestart / move / resize / moveend
    expect(() => map.fire("moveend")).not.toThrow();
    expect(addSource).not.toHaveBeenCalled();
    expect(setTerrain).not.toHaveBeenCalled();
  });

  it("adds the terrain once the style has loaded", () => {
    const { map, addSource, setTerrain, loadStyle, dataListenerCount } = createLoadingMap();

    map.enableTerrain();
    map.fire("moveend");
    loadStyle();

    expect(addSource).toHaveBeenCalledOnce();
    expect(addSource).toHaveBeenCalledWith(TERRAIN_SOURCE_ID, expect.objectContaining({ type: "raster-dem" }));
    expect(setTerrain).toHaveBeenCalledOnce();
    expect(setTerrain).toHaveBeenCalledWith({ source: TERRAIN_SOURCE_ID, exaggeration: 0 });
    expect(dataListenerCount()).toBe(1);
  });

  it("adds the terrain once when enableTerrain is called several times before the style has loaded", () => {
    const { map, addSource, setTerrain, loadStyle, dataListenerCount } = createLoadingMap();

    map.enableTerrain();
    map.enableTerrain(2);
    map.enableTerrain(3);
    loadStyle();

    expect(addSource).toHaveBeenCalledOnce();
    expect(setTerrain).toHaveBeenCalledOnce();
    expect(dataListenerCount()).toBe(1);
  });

  it("adds the terrain when a style loads without the map firing load, as during setStyle", () => {
    const { map, addSource, loadStyle } = createLoadingMap();

    map.enableTerrain();
    // "load" fires once per map, so it does not come again for a later style
    loadStyle();

    expect(addSource).toHaveBeenCalledOnce();
  });

  it("adds the terrain on the next render when the style is loaded but the map is not", () => {
    const { map, style, addSource, setTerrain } = createLoadingMap();
    style._loaded = true;

    map.enableTerrain();
    expect(addSource).not.toHaveBeenCalled();

    map.fire("render");

    expect(addSource).toHaveBeenCalledOnce();
    expect(setTerrain).toHaveBeenCalledOnce();
  });
});

// The SDK animates the terrain exaggeration by writing MapLibre's terrain internals. Since MapLibre 6.16,
// elevation lookups (markers, project(), queryTerrainElevation()) use a copy of the exaggeration held by
// `terrain.coverage`, which stayed at the 0 the terrain was created with, so markers sat under the terrain.

type FakeTerrain = { exaggeration: number; coverage: { exaggeration: number; reset: () => void } };

function createFakeTerrain(exaggeration: number): FakeTerrain {
  return { exaggeration, coverage: { exaggeration, reset: vi.fn() } };
}

/** An SDK Map with no WebGL behind it, its style loaded and its terrain set up at `exaggeration`. */
function createTerrainMap(exaggeration: number) {
  const map = Object.create(Map.prototype) as Map;
  const style = { _loaded: true };
  let spec: TerrainSpecification | null = { source: TERRAIN_SOURCE_ID, exaggeration };

  Object.assign(map, {
    style,
    terrain: createFakeTerrain(exaggeration),
    isTerrainEnabled: true,
    terrainExaggeration: exaggeration,
    terrainAnimationDuration: 1000,
    terrainGrowing: false,
    terrainFlattening: false,
  });

  vi.spyOn(map, "getTerrain").mockImplementation(() => spec);
  vi.spyOn(map, "getSource").mockReturnValue(undefined);
  vi.spyOn(map, "triggerRepaint").mockImplementation(() => undefined);
  // as MapLibre's: a new terrain, with its coverage, built from the specification
  const setTerrain = vi.spyOn(map, "setTerrain").mockImplementation((next: TerrainSpecification | null) => {
    spec = next ?? null;
    Object.assign(map, { terrain: next ? createFakeTerrain(next.exaggeration ?? 1) : null });
    return map;
  });

  const terrain = () => (map as unknown as { terrain: FakeTerrain | null }).terrain;

  return { map, style, setTerrain, terrain };
}

/** Runs the animation's requestAnimationFrame callbacks on demand, with a controlled clock. */
function createFrames() {
  let now = 0;
  let queue: FrameRequestCallback[] = [];
  vi.spyOn(performance, "now").mockImplementation(() => now);
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    queue.push(callback);
    return queue.length;
  });

  return {
    advance(ms: number) {
      now += ms;
      const callbacks = queue;
      queue = [];
      for (const callback of callbacks) callback(now);
    },
  };
}

describe("Map terrain exaggeration and elevation lookups", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("keeps the elevation lookups' exaggeration in step with the drawn terrain while it grows", () => {
    const { map, terrain } = createTerrainMap(0);
    const frames = createFrames();

    map.enableTerrain(2);
    frames.advance(500);

    const current = terrain();
    expect(current?.exaggeration).toBeGreaterThan(0);
    expect(current?.exaggeration).toBeLessThan(2);
    expect(current?.coverage.exaggeration).toBe(current?.exaggeration);
    expect(current?.coverage.reset).toHaveBeenCalled();
  });

  it("sets the grown exaggeration through setTerrain once the terrain has grown", () => {
    const { map, setTerrain, terrain } = createTerrainMap(0);
    const frames = createFrames();
    const stop = vi.fn();
    map.on("terrainAnimationStop", stop);

    map.enableTerrain(2);
    frames.advance(500);
    frames.advance(500);

    expect(setTerrain).toHaveBeenCalledWith({ source: TERRAIN_SOURCE_ID, exaggeration: 2 });
    expect(map.getTerrain()).toEqual({ source: TERRAIN_SOURCE_ID, exaggeration: 2 });
    expect(terrain()?.coverage.exaggeration).toBe(2);
    expect(stop).toHaveBeenCalledOnce();
  });

  it("keeps the elevation lookups' exaggeration in step with the drawn terrain while it flattens", () => {
    const { map, setTerrain, terrain } = createTerrainMap(2);
    const frames = createFrames();

    map.disableTerrain();
    frames.advance(500);

    const current = terrain();
    expect(current?.exaggeration).toBeGreaterThan(0);
    expect(current?.exaggeration).toBeLessThan(2);
    expect(current?.coverage.exaggeration).toBe(current?.exaggeration);

    frames.advance(500);

    expect(setTerrain.mock.lastCall?.[0]).toBeUndefined();
    expect(terrain()).toBeNull();
  });

  it("sets an exaggeration without animation through setTerrain", () => {
    const { map, setTerrain, terrain } = createTerrainMap(1);

    map.setTerrainExaggeration(3, false);

    expect(setTerrain).toHaveBeenCalledWith({ source: TERRAIN_SOURCE_ID, exaggeration: 3 });
    expect(terrain()?.coverage.exaggeration).toBe(3);
    expect(map.getTerrainExaggeration()).toBe(3);
  });

  it("updates the live terrain instead of calling setTerrain while a style is loading", () => {
    const { map, style, setTerrain, terrain } = createTerrainMap(1);
    style._loaded = false;

    map.setTerrainExaggeration(3, false);

    expect(setTerrain).not.toHaveBeenCalled();
    expect(terrain()?.exaggeration).toBe(3);
    expect(terrain()?.coverage.exaggeration).toBe(3);
  });
});
