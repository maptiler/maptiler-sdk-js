import { beforeEach, describe, expect, it, vi } from "vitest";
import { Map } from "../src/Map";

// `setLanguage` used to wait for `isStyleLoaded()`, which is also false while a source
// reloads — as it does after every language change. It then waited for one "styledata",
// but a language change fires that only as the reload starts: a second `setLanguage` in
// the rest of the reload was never applied.

/**
 * An SDK Map with no WebGL behind it. "styledata" listeners are kept for the test to fire,
 * and `setPrimaryLanguage`, which applies a language to the style, only records it.
 */
function createMap() {
  const map = Object.create(Map.prototype) as Map;
  const style = { _loaded: false };
  // class field initialisers and the style do not exist without the constructor
  Object.assign(map, { style });

  let styledataListeners: (() => void)[] = [];
  vi.spyOn(map, "once").mockImplementation(((type: string, listener: () => void) => {
    if (type === "styledata") styledataListeners.push(listener);
    return map;
  }) as never);

  const applied: string[] = [];
  vi.spyOn(map as unknown as { setPrimaryLanguage: (language: string) => void }, "setPrimaryLanguage").mockImplementation((language) => {
    applied.push(language);
  });

  // a source reloading, as after a language change: the style is loaded, the map isn't
  vi.spyOn(map, "isStyleLoaded").mockReturnValue(false);

  const fireStyledata = () => {
    const listeners = styledataListeners;
    styledataListeners = [];
    for (const listener of listeners) listener();
  };

  return { map, style, applied, fireStyledata, pending: () => styledataListeners.length };
}

describe("Map.setLanguage", () => {
  let setup: ReturnType<typeof createMap>;

  beforeEach(() => {
    setup = createMap();
  });

  it("applies the language straight away once the style has loaded, while a source still reloads", () => {
    const { map, style, applied, pending } = setup;
    style._loaded = true;

    map.setLanguage("name:en");
    map.setLanguage("name:de");

    expect(applied).toEqual(["name:en", "name:de"]);
    expect(pending()).toBe(0);
  });

  it("waits for the style to load, then applies the languages in the order they were set", () => {
    const { map, style, applied, fireStyledata } = setup;

    map.setLanguage("name:en");
    map.setLanguage("name:de");
    expect(applied).toEqual([]);

    style._loaded = true;
    fireStyledata();

    expect(applied).toEqual(["name:en", "name:de"]);
  });

  it("keeps waiting past a styledata fired before the style has loaded", () => {
    const { map, style, applied, fireStyledata, pending } = setup;

    map.setLanguage("name:en");
    fireStyledata();

    expect(applied).toEqual([]);
    expect(pending()).toBe(1);

    style._loaded = true;
    fireStyledata();

    expect(applied).toEqual(["name:en"]);
    expect(pending()).toBe(0);
  });
});
