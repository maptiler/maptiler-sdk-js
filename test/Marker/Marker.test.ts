import { afterEach, describe, expect, it, vi } from "vitest";
import { Marker } from "../../src/Marker/Marker";
import { MarkerManager } from "../../src/Marker/MarkerManager";
import {
  ApplyAltitudeFrameSymbol,
  ApplyCollisionDisplayStateSymbol,
  CollisionFootprintSymbol,
  FlushDOMUpdatesSymbol,
  MeasuredElementSizeSymbol,
} from "../../src/Marker/marker-symbols";
import { SIZE_PX } from "../../src/Marker/marker-constants";
import { ADAPTIVE_COLORS } from "../../src/adaptive-colors";
import type { mat4 } from "gl-matrix";
import { Popup } from "maplibre-gl";
import { createMockMap, mercatorProjectionData, type MockMap } from "./mock-map";

function registeredMarker(map: MockMap, options: ConstructorParameters<typeof Marker>[0] = {}) {
  const marker = new Marker(options);
  marker.setLngLat([0, 0]);
  MarkerManager.register(marker, map);
  return marker;
}

afterEach(() => {
  vi.useRealTimers();
});

//#region Constructor

describe("Marker constructor", () => {
  it("defaults scale to [1, 1]", () => {
    const marker = new Marker({});
    expect(marker.getScale()).toEqual([1, 1]);
  });

  it("stores the construction-time options snapshot on .options", () => {
    const marker = new Marker({ shape: "circle", size: "l" });
    expect(marker.options.shape).toBe("circle");
    expect(marker.options.size).toBe("l");
  });

  it("computes a shape anchor offset automatically when no explicit offset or element is given", () => {
    const marker = new Marker({ shape: "bubble-square", size: "m" });
    const offset = marker.getOffset();
    expect(offset.x).toBe(0);
    expect(offset.y).toBeLessThan(0);
  });

  it("does not auto-manage offset when an explicit anchor is given, so the anchor places the marker's box", () => {
    for (const anchor of ["bottom", "center", "top-left"] as const) {
      const marker = new Marker({ shape: "maptiler", size: "l", anchor });
      const offset = marker.getOffset();
      expect(offset.x).toBe(0);
      expect(offset.y).toBe(0);
    }
  });

  it("keeps the offset at zero with an explicit anchor when the shape or size changes", () => {
    const marker = new Marker({ shape: "circle", size: "m", anchor: "bottom" });
    marker.setShape("bubble-square");
    marker.setSize("l");
    const offset = marker.getOffset();
    expect(offset.x).toBe(0);
    expect(offset.y).toBe(0);
  });

  it("does not auto-manage offset when an explicit offset is given", () => {
    const marker = new Marker({ offset: [5, 5] });
    const offset = marker.getOffset();
    expect(offset.x).toBe(5);
    expect(offset.y).toBe(5);
  });

  it("does not auto-manage offset for a custom element marker", () => {
    const el = document.createElement("div");
    const marker = new Marker({ element: el });
    const offset = marker.getOffset();
    expect(offset.x).toBe(0);
    expect(offset.y).toBe(0);
  });

  it("seeds style variables directly on a custom element", () => {
    const el = document.createElement("div");
    const marker = new Marker({ element: el, outerColor: "red" });
    expect(el.style.getPropertyValue("--marker-outer-color")).toBe("red");
    void marker;
  });

  it("gives a custom element the ordinary (non-inverted) default colours, not the maptiler shape's", () => {
    const el = document.createElement("div");
    const marker = new Marker({ element: el });
    const { primary, secondary, tertiary } = ADAPTIVE_COLORS.base;
    expect(el.style.getPropertyValue("--marker-inner-color")).toBe(primary);
    expect(el.style.getPropertyValue("--marker-outer-color")).toBe(secondary);
    expect(el.style.getPropertyValue("--marker-content-color")).toBe(tertiary);
    expect(marker.getInnerColor()).toBe(primary);
    expect(marker.getOuterColor()).toBe(secondary);
    expect(marker.getContentColor()).toBe(tertiary);
  });

  it("masks opacity to 0 when an enter animation is configured", () => {
    const marker = new Marker({ animations: { enter: { preset: "fade" } } });
    expect(marker.getElement().style.opacity).toBe("0");
  });

  it("does not mask opacity when no enter animation is configured", () => {
    const marker = new Marker({});
    expect(marker.getElement().style.opacity).not.toBe("0");
  });

  it("sets a static z-index when a numeric priority is given", () => {
    const marker = new Marker({ priority: 3 });
    expect(marker.getElement().style.zIndex).toBe("3");
  });

  it("assigns each marker a unique id", () => {
    const a = new Marker({});
    const b = new Marker({});
    expect(a.id).not.toBe(b.id);
  });
});

//#endregion

//#region Custom element transforms

describe("custom element transforms", () => {
  it("uses the custom element as the marker's root", () => {
    const el = document.createElement("div");
    const marker = new Marker({ element: el });
    expect(marker.getElement()).toBe(el);
    expect(el.classList.contains("marker-transform-wrapper")).toBe(false);
  });

  it("keeps the custom element's own children and does not write a transform before MapLibre positions it", () => {
    const el = document.createElement("div");
    const child = document.createElement("span");
    el.appendChild(child);
    new Marker({ element: el, rotation: 30, scale: [2, 3] });
    expect(child.parentElement).toBe(el);
    expect(el.style.transform).not.toContain("rotate");
    expect(el.style.transform).not.toContain("scale");
  });

  it("sets default transform custom properties on the custom element", () => {
    const el = document.createElement("div");
    new Marker({ element: el });
    expect(el.style.getPropertyValue("--marker-rotation")).toBe("0deg");
    expect(el.style.getPropertyValue("--marker-scale-x")).toBe("1");
    expect(el.style.getPropertyValue("--marker-scale-y")).toBe("1");
    expect(el.style.getPropertyValue("--marker-lift")).toBe("0px");
  });

  it("sets the initial rotation and scale as custom properties on the custom element", () => {
    const el = document.createElement("div");
    new Marker({ element: el, rotation: 30, scale: [2, 3] });
    expect(el.style.getPropertyValue("--marker-rotation")).toBe("30deg");
    expect(el.style.getPropertyValue("--marker-scale-x")).toBe("2");
    expect(el.style.getPropertyValue("--marker-scale-y")).toBe("3");
  });

  it("writes setRotation and setScale as custom properties on the custom element", () => {
    const el = document.createElement("div");
    const marker = new Marker({ element: el });
    marker.setRotation(45);
    marker.setScale([2, 2]);
    marker[FlushDOMUpdatesSymbol]();
    expect(el.style.getPropertyValue("--marker-rotation")).toBe("45deg");
    expect(el.style.getPropertyValue("--marker-scale-x")).toBe("2");
    expect(el.style.getPropertyValue("--marker-scale-y")).toBe("2");
    expect(el.style.transform).not.toContain("rotate");
  });

  it("keeps the custom properties when MapLibre repositions the element", () => {
    const map = createMockMap();
    const el = document.createElement("div");
    const marker = registeredMarker(map, { element: el });
    marker.setRotation(90);
    marker[FlushDOMUpdatesSymbol]();
    marker.setLngLat([10, 10]);
    expect(el.style.getPropertyValue("--marker-rotation")).toBe("90deg");
  });

  /** Splits the root transform into MapLibre's part and the SDK part that follows it. */
  function splitTransform(transform: string): { ml: string; sdk: string } {
    const index = transform.indexOf(" translateY(");
    return index === -1 ? { ml: transform, sdk: "" } : { ml: transform.slice(0, index), sdk: transform.slice(index + 1) };
  }

  function countOf(haystack: string, needle: string): number {
    return haystack.split(needle).length - 1;
  }

  it("appends the SDK transform to MapLibre's transform once the marker is on a map", () => {
    const map = createMockMap();
    const el = document.createElement("div");
    registeredMarker(map, { element: el, rotation: 30, scale: [2, 3] });
    const { ml, sdk } = splitTransform(el.style.transform);
    expect(ml).toMatch(/^translate\(/);
    expect(ml).toContain("translate(400px, 300px)");
    expect(sdk).toBe("translateY(0px) scale(2, 3) rotate(30deg)");
    expect(el.style.transform.endsWith(sdk)).toBe(true);
  });

  it("appends no SDK transform at rest", () => {
    const map = createMockMap();
    const el = document.createElement("div");
    const marker = registeredMarker(map, { element: el });
    expect(el.style.transform).toMatch(/^translate\(/);
    expect(el.style.transform).not.toContain("translateY(");
    expect(el.style.transform).not.toContain("scale(");

    marker.setRotation(45);
    marker[FlushDOMUpdatesSymbol]();
    marker.setRotation(0);
    marker[FlushDOMUpdatesSymbol]();
    expect(el.style.transform).not.toContain("translateY(");
    expect(el.style.transform).not.toContain("rotate(");
  });

  it("never duplicates the SDK transform on repeated setters before addTo()", () => {
    const map = createMockMap();
    const el = document.createElement("div");
    const marker = new Marker({ element: el, rotation: 10 });
    for (let i = 0; i < 3; i++) {
      marker.setRotation(20 + i);
      marker.setScale([2, 2]);
      marker[FlushDOMUpdatesSymbol]();
      marker.setLngLat([i, i]);
    }
    expect(el.style.transform).not.toContain("rotate(");

    marker.setLngLat([0, 0]);
    MarkerManager.register(marker, map);
    expect(countOf(el.style.transform, "translateY(")).toBe(1);
    expect(splitTransform(el.style.transform).sdk).toBe("translateY(0px) scale(2, 2) rotate(22deg)");
  });

  it("never duplicates the SDK transform on repeated setters and updates after remove()", () => {
    const map = createMockMap();
    const el = document.createElement("div");
    const marker = registeredMarker(map, { element: el, rotation: 10 });
    marker.remove();
    for (let i = 0; i < 3; i++) {
      marker.setRotation(20 + i);
      marker.setScale([2, 2]);
      marker[FlushDOMUpdatesSymbol]();
      marker.setLngLat([i, i]);
    }
    expect(countOf(el.style.transform, "translateY(")).toBe(1);
    expect(splitTransform(el.style.transform).sdk).toBe("translateY(0px) scale(2, 2) rotate(22deg)");
  });

  it("updates the trailing SDK transform on setRotation and setScale, and keeps MapLibre's transform", () => {
    const map = createMockMap();
    const el = document.createElement("div");
    const marker = registeredMarker(map, { element: el });
    const ml = el.style.transform;

    marker.setRotation(45);
    marker[FlushDOMUpdatesSymbol]();
    expect(el.style.transform).toBe(`${ml} translateY(0px) scale(1, 1) rotate(45deg)`);

    marker.setScale([1.5, 1.5]);
    marker[FlushDOMUpdatesSymbol]();
    expect(el.style.transform).toBe(`${ml} translateY(0px) scale(1.5, 1.5) rotate(45deg)`);

    // MapLibre repositions the element: its new transform replaces the old one, the SDK part follows it once
    marker.setLngLat([10, 10]);
    const { ml: moved, sdk } = splitTransform(el.style.transform);
    expect(moved).not.toBe(ml);
    expect(moved).toContain("translate(500px, 200px)");
    expect(sdk).toBe("translateY(0px) scale(1.5, 1.5) rotate(45deg)");

    // a map move calls MapLibre's update again
    (map as unknown as { fire: (type: string) => void }).fire("move");
    expect(countOf(el.style.transform, "translateY(")).toBe(1);
    expect(splitTransform(el.style.transform).ml).toBe(moved);
  });

  it("updates the trailing SDK transform with the lifecycle lift, and keeps MapLibre's transform", async () => {
    vi.useFakeTimers();
    const map = createMockMap();
    const el = document.createElement("div");
    const marker = new Marker({ element: el, animations: { enter: { preset: "drop", duration: 1000 } } });
    marker.setLngLat([0, 0]);
    MarkerManager.register(marker, map);

    await vi.advanceTimersByTimeAsync(100);
    const { ml, sdk } = splitTransform(el.style.transform);
    expect(ml).toMatch(/^translate\(/);
    expect(sdk).toMatch(/^translateY\(-[\d.]+px\) scale\(1, 1\) rotate\(0deg\)$/);

    await vi.advanceTimersByTimeAsync(2000);
    expect(el.style.transform).toBe(ml);
  });

  // Guards the `_update` hook against a MapLibre upgrade: MapLibre's `Marker._update` must stay an instance
  // property that writes the positioning transform to the element.
  it("guard: MapLibre's `_update` is hooked, so the root transform is MapLibre's followed by the SDK transform", () => {
    const map = createMockMap();
    const el = document.createElement("div");
    const marker = registeredMarker(map, { element: el, rotation: 30, scale: [2, 3] });
    expect(typeof (marker as unknown as { _update?: unknown })._update).toBe("function");
    marker.setLngLat([5, 5]);
    expect(el.style.transform.startsWith("translate(")).toBe(true);
    expect(el.style.transform.endsWith(" translateY(0px) scale(2, 3) rotate(30deg)")).toBe(true);
  });
});

//#endregion

//#region Scale

describe("setScale / getScale", () => {
  it("sets and returns the 2D scale", () => {
    const marker = new Marker({});
    marker.setScale([2, 3]);
    expect(marker.getScale()).toEqual([2, 3]);
  });
});

//#endregion

//#region Shape / Size

describe("setShape / getShape", () => {
  it("sets the shape and recomputes the anchor offset", () => {
    const marker = new Marker({ shape: "circle" }); // center-anchored -> [0,0]
    expect(marker.getOffset()).toEqual({ x: 0, y: 0 });
    marker.setShape("bubble-square"); // bottom-anchored -> offset should shift
    expect(marker.getShape()).toBe("bubble-square");
    expect(marker.getOffset().y).toBeLessThan(0);
  });

  it("does not recompute offset when an explicit offset was given", () => {
    const marker = new Marker({ offset: [1, 2], shape: "circle" });
    marker.setShape("bubble-square");
    expect(marker.getOffset()).toEqual({ x: 1, y: 2 });
  });
});

describe("setSize / getSize", () => {
  it("sets the size and recomputes the anchor offset", () => {
    const marker = new Marker({ shape: "bubble-square", size: "s" });
    const smallOffset = marker.getOffset().y;
    marker.setSize("l");
    expect(marker.getSize()).toBe("l");
    expect(Math.abs(marker.getOffset().y)).toBeGreaterThan(Math.abs(smallOffset));
  });
});

//#endregion

//#region Shadow / Outline

describe("setShadow / getShadow", () => {
  it("sets and returns the shadow preset", () => {
    const marker = new Marker({});
    marker.setShadow("strong");
    expect(marker.getShadow()).toBe("strong");
  });
});

describe("setOutline / getOutline", () => {
  it("sets and returns the outline value", () => {
    const marker = new Marker({});
    marker.setOutline(true);
    expect(marker.getOutline()).toBe(true);
    marker.setOutline(4);
    expect(marker.getOutline()).toBe(4);
  });
});

//#endregion

//#region Colors

describe("setOuterColor / getOuterColor", () => {
  it("sets and returns the outer color (no map -> applies immediately)", () => {
    const marker = new Marker({});
    marker.setOuterColor("red");
    expect(marker.getOuterColor()).toBe("red");
  });
});

describe("setInnerColor / getInnerColor", () => {
  it("getInnerColor returns the explicit innerColor when set, over the map-style default", () => {
    const marker = new Marker({});
    marker.setInnerColor("magenta");
    expect(marker.getInnerColor()).toBe("magenta");
  });

  it("setInnerColor(undefined) returns to the map-style default", () => {
    const marker = new Marker({ shape: "circle", innerColor: "purple" });
    marker.setInnerColor(undefined);
    expect(marker.getInnerColor()).toBe(ADAPTIVE_COLORS.base.primary);
  });

  it("getInnerColor returns the base default when innerColor is not set and the marker has no map", () => {
    const marker = new Marker({ shape: "circle" });
    expect(marker.getInnerColor()).toBe(ADAPTIVE_COLORS.base.primary);
  });

  it("the default maptiler marker is blue outside and on the mark, white inside", () => {
    const marker = new Marker({});
    expect(marker.getOuterColor()).toBe(ADAPTIVE_COLORS.base.primary);
    expect(marker.getInnerColor()).toBe(ADAPTIVE_COLORS.base.secondary);
    expect(marker.getContentColor()).toBe(ADAPTIVE_COLORS.base.primary);
  });

  it("unset colours follow the shape when it changes; explicit ones stay", () => {
    const marker = new Marker({ shape: "circle", outerColor: "red" });
    marker.setShape("maptiler");
    expect(marker.getInnerColor()).toBe(ADAPTIVE_COLORS.base.secondary);
    expect(marker.getOuterColor()).toBe("red");
    marker.setShape("square");
    expect(marker.getInnerColor()).toBe(ADAPTIVE_COLORS.base.primary);
  });
});

describe("setContentColor / getContentColor", () => {
  it("sets and returns the content color", () => {
    const marker = new Marker({});
    marker.setContentColor("green");
    expect(marker.getContentColor()).toBe("green");
  });
});

describe("setOutlineColor / getOutlineColor", () => {
  it("sets and returns the outline color", () => {
    const marker = new Marker({});
    marker.setOutlineColor("black");
    expect(marker.getOutlineColor()).toBe("black");
  });
});

//#endregion

//#region Title / Content / Priority / Debug

describe("setTitle / getTitle", () => {
  it("sets and returns the title", () => {
    const marker = new Marker({});
    marker.setTitle("hello");
    expect(marker.getTitle()).toBe("hello");
  });
});

describe("setContent / getContent", () => {
  it("sets and returns the content", () => {
    const marker = new Marker({});
    marker.setContent("42");
    expect(marker.getContent()).toBe("42");
  });
});

describe("setIcon / getIcon", () => {
  const content = (marker: Marker) => marker.getElement().querySelector<SVGElement>("svg.marker-shape .marker-content");
  const iconGroup = (marker: Marker) => marker.getElement().querySelector<SVGGElement>("svg.marker-shape g.marker-content[data-icon]");

  it("defaults to undefined", () => {
    expect(new Marker({}).getIcon()).toBeUndefined();
  });

  it("returns the icon given to the constructor", () => {
    expect(new Marker({ icon: "cafe" }).getIcon()).toBe("cafe");
  });

  it("shows the icon, and keeps no text content, when the constructor is given both", () => {
    const marker = new Marker({ shape: "circle", icon: "cafe", content: "AB" });
    expect(marker.getIcon()).toBe("cafe");
    expect(marker.getContent()).toBeUndefined();
    expect(iconGroup(marker)?.dataset.icon).toBe("cafe");
  });

  it("sets and returns the icon", () => {
    const marker = new Marker({ shape: "circle" });
    marker.setIcon("star");
    expect(marker.getIcon()).toBe("star");
  });

  it("draws the icon on the next flush", () => {
    const marker = new Marker({ shape: "circle", size: "l" });
    marker.setIcon("star");
    MarkerManager.flushUpdates();
    expect(iconGroup(marker)?.dataset.icon).toBe("star");
  });

  it("replaces an icon with another", () => {
    const marker = new Marker({ shape: "circle", icon: "cafe" });
    marker.setIcon("star");
    MarkerManager.flushUpdates();
    expect(iconGroup(marker)?.dataset.icon).toBe("star");
    expect(marker.getElement().querySelectorAll("svg.marker-shape .marker-content")).toHaveLength(1);
  });

  it("clearing the icon removes it, leaving no content on a shape without a default icon", () => {
    const marker = new Marker({ shape: "circle", icon: "cafe" });
    marker.setIcon(undefined);
    MarkerManager.flushUpdates();
    expect(marker.getIcon()).toBeUndefined();
    expect(content(marker)).toBeNull();
  });

  it("clearing the icon restores the default icon of the maptiler shape", () => {
    const marker = new Marker({ shape: "maptiler", icon: "cafe" });
    marker.setIcon(undefined);
    MarkerManager.flushUpdates();
    expect(iconGroup(marker)?.dataset.icon).toBe("maptiler");
  });

  it("replaces the default icon of the maptiler shape", () => {
    const marker = new Marker({ shape: "maptiler" });
    marker.setIcon("star");
    MarkerManager.flushUpdates();
    expect(iconGroup(marker)?.dataset.icon).toBe("star");
    expect(marker.getElement().querySelectorAll("svg.marker-shape .marker-content")).toHaveLength(1);
  });

  it("replaces text content and clears getContent()", () => {
    const marker = new Marker({ shape: "circle", content: "AB" });
    marker.setIcon("star");
    MarkerManager.flushUpdates();
    expect(marker.getContent()).toBeUndefined();
    expect(marker.getElement().querySelector("svg.marker-shape text.marker-content")).toBeNull();
    expect(iconGroup(marker)?.dataset.icon).toBe("star");
  });

  it("text set with setContent() replaces the icon and clears getIcon()", () => {
    const marker = new Marker({ shape: "circle", icon: "cafe" });
    marker.setContent("AB");
    MarkerManager.flushUpdates();
    expect(marker.getIcon()).toBeUndefined();
    expect(iconGroup(marker)).toBeNull();
    expect(content(marker)?.textContent).toBe("AB");
  });

  it("clearing the content keeps the icon", () => {
    const marker = new Marker({ shape: "circle", icon: "cafe" });
    marker.setContent(undefined);
    MarkerManager.flushUpdates();
    expect(marker.getIcon()).toBe("cafe");
    expect(iconGroup(marker)?.dataset.icon).toBe("cafe");
  });

  it("the last of setContent() and setIcon() in the same frame wins", () => {
    const iconLast = new Marker({ shape: "circle" });
    iconLast.setContent("AB");
    iconLast.setIcon("star");
    const textLast = new Marker({ shape: "circle" });
    textLast.setIcon("star");
    textLast.setContent("AB");
    MarkerManager.flushUpdates();

    expect(iconGroup(iconLast)?.dataset.icon).toBe("star");
    expect(content(textLast)?.textContent).toBe("AB");
    expect(iconGroup(textLast)).toBeNull();
  });

  it("replaces image (url) content and shows the inner fill again", () => {
    const marker = new Marker({ shape: "circle", url: "https://example.com/a.png" });
    marker.setIcon("star");
    MarkerManager.flushUpdates();
    expect(marker.getElement().querySelector("svg.marker-shape image")).toBeNull();
    expect(iconGroup(marker)?.dataset.icon).toBe("star");
    for (const inner of marker.getElement().querySelectorAll<SVGElement>("svg.marker-shape .marker-inner")) {
      expect(inner.style.visibility).toBe("");
    }
  });

  it("clearing the icon of a marker that shows an image keeps the image", () => {
    const marker = new Marker({ shape: "circle", url: "https://example.com/a.png" });
    marker.setIcon(undefined);
    MarkerManager.flushUpdates();
    expect(marker.getElement().querySelector("svg.marker-shape image")).not.toBeNull();
  });

  it("draws the icon in the content colour, and follows a content colour change", () => {
    const marker = new Marker({ shape: "circle", size: "l", contentColor: "#ff0000" });
    marker.setIcon("star");
    MarkerManager.flushUpdates();
    const wrapper = marker.getElement().querySelector<HTMLElement>(".marker-transform-wrapper")!;
    expect(iconGroup(marker)?.getAttribute("fill")).toBe("var(--marker-content-color)");
    expect(wrapper.style.getPropertyValue("--marker-content-color")).toBe("#ff0000");

    marker.setContentColor("#00ff00");
    MarkerManager.flushUpdates();
    expect(iconGroup(marker)?.getAttribute("fill")).toBe("var(--marker-content-color)");
    expect(wrapper.style.getPropertyValue("--marker-content-color")).toBe("#00ff00");
  });

  it("draws the icon at the current size: 16, 12 and 8 px for l, m and s", () => {
    for (const [size, transform] of [
      ["l", /^translate\([^)]*\)$/],
      ["m", /^translate\([^)]*\) scale\(0\.75\)$/],
      ["s", /^translate\([^)]*\) scale\(0\.5\)$/],
    ] as const) {
      const marker = new Marker({ shape: "circle", size });
      marker.setIcon("star");
      MarkerManager.flushUpdates();
      expect(iconGroup(marker)?.getAttribute("transform"), size).toMatch(transform);
    }
  });

  it("redraws the icon for the new size when the size changes", () => {
    const marker = new Marker({ shape: "circle", size: "l" });
    marker.setIcon("star");
    MarkerManager.flushUpdates();
    marker.setSize("s");
    MarkerManager.flushUpdates();
    expect(iconGroup(marker)?.getAttribute("transform")).toContain("scale(0.5)");
  });

  it("keeps the icon when the shape changes", () => {
    const marker = new Marker({ shape: "circle" });
    marker.setIcon("star");
    MarkerManager.flushUpdates();
    marker.setShape("square");
    MarkerManager.flushUpdates();
    expect(iconGroup(marker)?.dataset.icon).toBe("star");
  });

  it("shows no content at xs", () => {
    const marker = new Marker({ shape: "circle", size: "xs" });
    marker.setIcon("star");
    MarkerManager.flushUpdates();
    expect(marker.getIcon()).toBe("star");
    expect(marker.getElement().querySelector("svg.marker-dot")).not.toBeNull();
    expect(iconGroup(marker)).toBeNull();
  });

  it("hides the icon at xs, and shows it again at a larger size", () => {
    const marker = new Marker({ shape: "circle", size: "l" });
    marker.setIcon("star");
    marker.setSize("xs");
    MarkerManager.flushUpdates();
    const shapeSvg = marker.getElement().querySelector<SVGSVGElement>("svg.marker-shape");
    expect(shapeSvg?.style.display).toBe("none");

    marker.setSize("m");
    MarkerManager.flushUpdates();
    expect(marker.getElement().querySelector<SVGSVGElement>("svg.marker-shape")?.style.display).toBe("block");
    expect(iconGroup(marker)?.dataset.icon).toBe("star");
  });

  it("draws an icon set at xs once a marker built at xs grows", () => {
    const marker = new Marker({ shape: "circle", size: "xs" });
    marker.setIcon("star");
    MarkerManager.flushUpdates();
    marker.setSize("l");
    MarkerManager.flushUpdates();
    expect(iconGroup(marker)?.dataset.icon).toBe("star");
  });

  it("shows the icon of a marker built at xs when a hover state grows it", () => {
    const marker = new Marker({ shape: "circle", size: "xs", icon: "cafe", states: { hover: { size: "m" } } });
    const wrapper = marker.getElement().querySelector<HTMLElement>(".marker-transform-wrapper")!;

    wrapper.dispatchEvent(new Event("pointerenter"));
    expect(iconGroup(marker)?.dataset.icon).toBe("cafe");
    expect(iconGroup(marker)?.getAttribute("transform")).toMatch(/scale\(0\.75\)$/);
  });

  it("shows the text of a marker built at xs when a hover state grows it", () => {
    const marker = new Marker({ shape: "circle", size: "xs", content: "AB", states: { hover: { size: "l" } } });
    const wrapper = marker.getElement().querySelector<HTMLElement>(".marker-transform-wrapper")!;

    wrapper.dispatchEvent(new Event("pointerenter"));
    expect(content(marker)?.textContent).toBe("AB");
  });

  it("shows the last content set at xs once a marker built at xs grows", () => {
    const marker = new Marker({ shape: "circle", size: "xs", icon: "cafe" });
    marker.setContent("AB");
    MarkerManager.flushUpdates();
    marker.setSize("l");
    MarkerManager.flushUpdates();
    expect(content(marker)?.textContent).toBe("AB");
    expect(iconGroup(marker)).toBeNull();
  });

  it("builds no shape svg for a marker built at xs until it grows, then keeps it", () => {
    const marker = new Marker({ shape: "circle", size: "xs", icon: "cafe" });
    const shapeSvg = () => marker.getElement().querySelector<SVGSVGElement>("svg.marker-shape");
    expect(shapeSvg()).toBeNull();

    marker.setSize("m");
    MarkerManager.flushUpdates();
    marker.setSize("xs");
    MarkerManager.flushUpdates();
    expect(shapeSvg()?.style.display).toBe("none");
    expect(iconGroup(marker)?.dataset.icon).toBe("cafe");
  });

  it("warns and keeps the default content for an unknown icon", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const marker = new Marker({ shape: "maptiler" });
    marker.setIcon("nope-unknown" as never);
    MarkerManager.flushUpdates();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('Unknown marker icon "nope-unknown"'));
    expect(iconGroup(marker)?.dataset.icon).toBe("maptiler");
    warn.mockRestore();
  });

  it("an unknown icon keeps the current text content and icon", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const marker = new Marker({ shape: "circle", content: "A" });
    marker.setIcon("bogus-unknown" as never);
    MarkerManager.flushUpdates();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('Unknown marker icon "bogus-unknown"'));
    expect(marker.getContent()).toBe("A");
    expect(marker.getIcon()).toBeUndefined();
    expect(content(marker)?.textContent).toBe("A");
    warn.mockRestore();
  });

  it("drops an unknown icon given to the constructor, and shows the other content", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const marker = new Marker({ shape: "circle", icon: "bogus-ctor" as never, content: "A" });
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('Unknown marker icon "bogus-ctor"'));
    expect(marker.getIcon()).toBeUndefined();
    expect(marker.getContent()).toBe("A");
    expect(content(marker)?.textContent).toBe("A");
    warn.mockRestore();
  });

  it("ignores an icon given to the constructor of a custom element marker", () => {
    const marker = new Marker({ element: document.createElement("div"), icon: "star", content: "A" } as never);
    expect(marker.getIcon()).toBeUndefined();
    expect(marker.getContent()).toBe("A");
  });

  it("has no effect on a custom element marker, and warns", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const marker = new Marker({ element: document.createElement("div") });
    marker.setIcon("star");
    expect(marker.getIcon()).toBeUndefined();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("setIcon()"));
    warn.mockRestore();
  });

  it("redraws the icon after a hover state that sets text content ends", () => {
    const marker = new Marker({ shape: "circle", icon: "cafe" });
    marker.setUIState("hover", { content: "AB" });
    const wrapper = marker.getElement().querySelector<HTMLElement>(".marker-transform-wrapper")!;

    wrapper.dispatchEvent(new Event("pointerenter"));
    expect(content(marker)?.textContent).toBe("AB");

    wrapper.dispatchEvent(new Event("pointerleave"));
    expect(iconGroup(marker)?.dataset.icon).toBe("cafe");
    expect(marker.getElement().querySelector("svg.marker-shape text.marker-content")).toBeNull();
  });

  it("an icon set while a hover state shows text content waits until the state ends", () => {
    const marker = new Marker({ shape: "circle" });
    marker.setUIState("hover", { content: "AB" });
    const wrapper = marker.getElement().querySelector<HTMLElement>(".marker-transform-wrapper")!;

    wrapper.dispatchEvent(new Event("pointerenter"));
    marker.setIcon("star");
    MarkerManager.flushUpdates();
    expect(content(marker)?.textContent).toBe("AB");
    expect(iconGroup(marker)).toBeNull();

    wrapper.dispatchEvent(new Event("pointerleave"));
    expect(iconGroup(marker)?.dataset.icon).toBe("star");
  });

  it("a size change while a hover state shows text content keeps the text", () => {
    const marker = new Marker({ shape: "circle", size: "l", icon: "cafe" });
    marker.setUIState("hover", { content: "AB" });
    const wrapper = marker.getElement().querySelector<HTMLElement>(".marker-transform-wrapper")!;

    wrapper.dispatchEvent(new Event("pointerenter"));
    marker.setSize("m");
    MarkerManager.flushUpdates();
    expect(content(marker)?.textContent).toBe("AB");
    expect(iconGroup(marker)).toBeNull();

    wrapper.dispatchEvent(new Event("pointerleave"));
    expect(iconGroup(marker)?.dataset.icon).toBe("cafe");
  });
});

describe("setPriority / getPriority", () => {
  it("sets and returns the priority", () => {
    const marker = new Marker({});
    marker.setPriority(9);
    expect(marker.getPriority()).toBe(9);
  });
});

describe("setDebug / getDebug", () => {
  it("defaults to false", () => {
    const marker = new Marker({});
    expect(marker.getDebug()).toBe(false);
  });

  it("sets and returns the debug flag", () => {
    const marker = new Marker({});
    marker.setDebug(true);
    expect(marker.getDebug()).toBe(true);
  });
});

//#endregion

//#region Rotation

describe("setRotation / getRotation", () => {
  it("defaults to 0", () => {
    const marker = new Marker({});
    expect(marker.getRotation()).toBe(0);
  });

  it("sets and returns rotation (no map -> applies immediately)", () => {
    const marker = new Marker({});
    marker.setRotation(45);
    expect(marker.getRotation()).toBe(45);
  });
});

//#endregion

//#region Style

describe("getStyle", () => {
  it("returns the marker's visual options", () => {
    const marker = new Marker({
      shape: "bubble-square",
      size: "l",
      outerColor: "red",
      innerColor: "white",
      contentColor: "black",
      outline: 3,
      outlineColor: "blue",
      shadow: "strong",
      opacity: 0.5,
      content: "A",
    });

    expect(marker.getStyle()).toEqual({
      shape: "bubble-square",
      size: "l",
      outerColor: "red",
      innerColor: "white",
      contentColor: "black",
      outline: 3,
      outlineColor: "blue",
      shadow: "strong",
      opacity: 0.5,
      content: "A",
    });
  });

  it("leaves unset colours out instead of resolving the map-style defaults", () => {
    const marker = new Marker({ shape: "circle" });
    const style = marker.getStyle();

    expect(style.outerColor).toBeUndefined();
    expect(style.innerColor).toBeUndefined();
    expect(style.contentColor).toBeUndefined();
    expect(style.outlineColor).toBeUndefined();
    // the getters do resolve them
    expect(marker.getInnerColor()).toBe(ADAPTIVE_COLORS.base.innerColor);
  });

  it("reports the effective shape and size of a marker created without them", () => {
    const marker = new Marker({});
    const style = marker.getStyle();

    expect(style.shape).toBe(marker.getShape());
    expect(style.size).toBe(marker.getSize());
  });

  it("follows later setter calls", () => {
    const marker = new Marker({ shape: "circle" });
    marker.setShape("square");
    marker.setSize("s");
    marker.setOuterColor("green");
    marker.setContent("42");

    expect(marker.getStyle()).toMatchObject({ shape: "square", size: "s", outerColor: "green", content: "42" });
  });

  it("returns the icon, which a marker built from the style shows too", () => {
    const marker = new Marker({ shape: "circle" });
    marker.setIcon("star");

    const style = marker.getStyle();
    expect(style.icon).toBe("star");
    expect(style.content).toBeUndefined();
    expect(new Marker(style).getIcon()).toBe("star");
  });
});

//#endregion

//#region Collision footprint

describe("CollisionFootprintSymbol", () => {
  it("uses a centered square when collisionRadius is set", () => {
    const marker = new Marker({ offset: [0, 0], collisionRadius: 15 });
    const footprint = marker[CollisionFootprintSymbol]();
    expect(footprint.width).toBe(30);
    expect(footprint.height).toBe(30);
    expect(footprint.anchor).toBe("center");
  });

  it("uses the measured element size for a custom element marker", () => {
    const el = document.createElement("div");
    const marker = new Marker({ element: el, offset: [0, 0] });
    // simulate MarkerManager's registration-time measurement
    marker[MeasuredElementSizeSymbol] = [50, 60];
    const footprint = marker[CollisionFootprintSymbol]();
    expect(footprint.width).toBe(50);
    expect(footprint.height).toBe(60);
  });

  it("scales the footprint with the marker's 2D scale", () => {
    const marker = new Marker({ offset: [0, 0], collisionRadius: 10 });
    marker.setScale([2, 1]);
    const footprint = marker[CollisionFootprintSymbol]();
    // collisionRadius footprint ignores per-axis scale (fixed square from radius)
    expect(footprint.width).toBe(20);
  });

  it("derives width/height from the built-in shape and size when no radius is set", () => {
    const marker = new Marker({ shape: "circle", size: "m", offset: [0, 0] });
    const footprint = marker[CollisionFootprintSymbol]();
    expect(footprint.height).toBe(SIZE_PX.m);
    expect(footprint.width).toBe(SIZE_PX.m); // circle viewBox is square
  });

  it("uses a bottom pivot for a bottom-anchored shape", () => {
    const marker = new Marker({ shape: "bubble-square", size: "m", offset: [0, 0] });
    const footprint = marker[CollisionFootprintSymbol]();
    expect(footprint.pivot[1]).toBeGreaterThan(0);
  });

  it("uses a center pivot for a center-anchored shape", () => {
    const marker = new Marker({ shape: "circle", size: "m", offset: [0, 0] });
    const footprint = marker[CollisionFootprintSymbol]();
    expect(footprint.pivot).toEqual([0, 0]);
  });

  it("mapAligned reflects rotationAlignment 'map'", () => {
    const marker = new Marker({ rotationAlignment: "map", offset: [0, 0] });
    expect(marker[CollisionFootprintSymbol]().mapAligned).toBe(true);
  });
});

//#endregion

//#region UI States

describe("UI states", () => {
  it("applies hover overrides on pointerenter and restores on pointerleave", () => {
    const marker = new Marker({});
    marker.setUIState("hover", { opacity: 0.5 });
    const wrapper = marker.getElement().querySelector<HTMLElement>(".marker-transform-wrapper")!;

    wrapper.dispatchEvent(new Event("pointerenter"));
    expect(wrapper.style.opacity).toBe("0.5");

    wrapper.dispatchEvent(new Event("pointerleave"));
    expect(wrapper.style.opacity).not.toBe("0.5");
  });

  it("active state applies on pointerdown and clears on pointerup", () => {
    const marker = new Marker({});
    marker.setUIState("active", { opacity: 0.2 });
    const wrapper = marker.getElement().querySelector<HTMLElement>(".marker-transform-wrapper")!;

    wrapper.dispatchEvent(new Event("pointerdown"));
    expect(wrapper.style.opacity).toBe("0.2");

    wrapper.dispatchEvent(new Event("pointerup"));
    expect(wrapper.style.opacity).not.toBe("0.2");
  });

  it("dragging state activates on marker dragstart and clears on dragend", () => {
    const marker = new Marker({});
    marker.setUIState("dragging", { opacity: 0.1 });
    const wrapper = marker.getElement().querySelector<HTMLElement>(".marker-transform-wrapper")!;

    marker.fire("dragstart");
    expect(wrapper.style.opacity).toBe("0.1");

    marker.fire("dragend");
    expect(wrapper.style.opacity).not.toBe("0.1");
  });

  it("higher-priority active state overrides a lower one", () => {
    const marker = new Marker({});
    marker.setUIState("hover", { opacity: 0.5 });
    marker.setUIState("active", { opacity: 0.9 });
    const wrapper = marker.getElement().querySelector<HTMLElement>(".marker-transform-wrapper")!;

    wrapper.dispatchEvent(new Event("pointerenter"));
    wrapper.dispatchEvent(new Event("pointerdown"));
    expect(wrapper.style.opacity).toBe("0.9");

    wrapper.dispatchEvent(new Event("pointerup"));
    expect(wrapper.style.opacity).toBe("0.5"); // falls back to hover
  });

  it("registering a new spec while the state is active applies it immediately", () => {
    const marker = new Marker({});
    const wrapper = marker.getElement().querySelector<HTMLElement>(".marker-transform-wrapper")!;
    wrapper.dispatchEvent(new Event("pointerenter"));
    marker.setUIState("hover", { opacity: 0.33 });
    expect(wrapper.style.opacity).toBe("0.33");
  });
});

//#endregion

//#region Transitions

describe("setTransitionForProperty / getTransitions", () => {
  it("stores and returns configured transitions", () => {
    const marker = new Marker({});
    marker.setTransitionForProperty("rotation", [300, "Linear"]);
    expect(marker.getTransitions()).toEqual({ rotation: [300, "Linear"] });
  });

  it("clears a transition when passed null", () => {
    const marker = new Marker({});
    marker.setTransitionForProperty("rotation", [300]);
    marker.setTransitionForProperty("rotation", null);
    expect(marker.getTransitions()).toEqual({});
  });

  it("applies a change immediately when no map is attached, even with a transition configured", () => {
    const marker = new Marker({});
    marker.setTransitionForProperty("rotation", [1000]);
    marker.setRotation(90);
    expect(marker.getRotation()).toBe(90);
  });

  it("eases a property change and fires transitionstart/transitionend when on a map", async () => {
    vi.useFakeTimers();
    const map = createMockMap();
    const marker = registeredMarker(map);
    marker.setTransitionForProperty("rotation", [30]);

    const start = vi.fn();
    const end = vi.fn();
    marker.on("transitionstart", start);
    marker.on("transitionend", end);

    marker.setRotation(90);
    // mid-flight the value hasn't necessarily reached 90 yet
    expect(start).toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(200);
    expect(end).toHaveBeenCalled();
    expect(marker.getRotation()).toBe(90);
  });
});

//#endregion

//#region Lifecycle animations

describe("Lifecycle animations", () => {
  it("plays the enter animation on addTo and fires enteranimationstart/end", async () => {
    vi.useFakeTimers();
    const map = createMockMap();
    const marker = new Marker({ animations: { enter: { preset: "fade", duration: 30 } } });
    marker.setLngLat([0, 0]);

    const start = vi.fn();
    const end = vi.fn();
    marker.on("enteranimationstart", start);
    marker.on("enteranimationend", end);

    MarkerManager.register(marker, map);
    expect(start).toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(200);
    expect(end).toHaveBeenCalled();
    expect(marker.getElement().style.opacity).not.toBe("0");
  });

  it("plays the exit animation on remove, deferring DOM detach until it completes", async () => {
    vi.useFakeTimers();
    const map = createMockMap();
    const marker = new Marker({ animations: { exit: { preset: "fade", duration: 30 } } });
    marker.setLngLat([0, 0]);
    MarkerManager.register(marker, map);

    const end = vi.fn();
    marker.on("exitanimationend", end);

    marker.remove();
    // still attached while the exit animation plays
    expect(marker.getElement().isConnected).toBe(true);

    await vi.advanceTimersByTimeAsync(200);
    expect(end).toHaveBeenCalled();
    expect(marker.getElement().isConnected).toBe(false);
  });

  it("removes immediately with no exit animation configured", () => {
    const map = createMockMap();
    const marker = registeredMarker(map);
    marker.remove();
    expect(marker.getElement().isConnected).toBe(false);
  });

  it("starts the idle animation after the enter animation completes", async () => {
    vi.useFakeTimers();
    const map = createMockMap();
    const marker = new Marker({
      animations: { enter: { preset: "fade", duration: 20 }, idle: { preset: "pulsescale", duration: 20 } },
    });
    marker.setLngLat([0, 0]);

    const idleStart = vi.fn();
    marker.on("idleanimationstart", idleStart);

    MarkerManager.register(marker, map);
    await vi.advanceTimersByTimeAsync(200);
    expect(idleStart).toHaveBeenCalled();
    // the idle preset loops forever (Infinity iterations) — stop it, or it
    // keeps running in the shared AnimationManager singleton across tests
    marker.remove();
  });

  it("invokes a custom enter animation callback with an eased 0->1 alpha", async () => {
    vi.useFakeTimers();
    const map = createMockMap();
    const seen: number[] = [];
    const marker = new Marker({
      animations: {
        enter: {
          duration: 20,
          custom: (alpha) => {
            seen.push(alpha);
          },
        },
      },
    });
    marker.setLngLat([0, 0]);

    const end = vi.fn();
    marker.on("enteranimationend", end);
    MarkerManager.register(marker, map);

    await vi.advanceTimersByTimeAsync(200);
    expect(end).toHaveBeenCalled();
    expect(seen.length).toBeGreaterThan(0);
    expect(seen[seen.length - 1]).toBe(1);
  });

  describe("with setVisible", () => {
    const ANIMATIONS = { enter: { preset: "fade", duration: 20 }, idle: { preset: "pulsescale", duration: 20 } } as const;

    // idle loops forever in the shared AnimationManager: remove every marker, even when a test fails
    const live: Marker[] = [];
    afterEach(() => {
      for (const marker of live.splice(0)) marker.remove();
    });

    // note: `idleanimationstart` fires on the first frame of each loop
    function spyLifecycle(marker: Marker) {
      live.push(marker);
      const spies = { enterStart: vi.fn(), enterEnd: vi.fn(), idleStart: vi.fn(), idleEnd: vi.fn(), exitStart: vi.fn() };
      marker.on("enteranimationstart", spies.enterStart);
      marker.on("enteranimationend", spies.enterEnd);
      marker.on("idleanimationstart", spies.idleStart);
      marker.on("idleanimationend", spies.idleEnd);
      marker.on("exitanimationstart", spies.exitStart);
      return spies;
    }

    function unregisteredMarker(options: ConstructorParameters<typeof Marker>[0]) {
      const marker = new Marker(options);
      marker.setLngLat([0, 0]);
      return marker;
    }

    it("plays neither enter nor idle for a marker added hidden", async () => {
      vi.useFakeTimers();
      const map = createMockMap();
      const marker = unregisteredMarker({ visible: false, animations: ANIMATIONS });
      const spies = spyLifecycle(marker);

      MarkerManager.register(marker, map);
      await vi.advanceTimersByTimeAsync(200);

      expect(spies.enterStart).not.toHaveBeenCalled();
      expect(spies.idleStart).not.toHaveBeenCalled();
    });

    it("plays enter on the first setVisible(true), then starts idle", async () => {
      vi.useFakeTimers();
      const map = createMockMap();
      const marker = unregisteredMarker({ visible: false, animations: ANIMATIONS });
      const spies = spyLifecycle(marker);
      MarkerManager.register(marker, map);

      marker.setVisible(true);
      expect(spies.enterStart).toHaveBeenCalledTimes(1);

      await vi.advanceTimersByTimeAsync(200);
      expect(spies.enterEnd).toHaveBeenCalledTimes(1);
      expect(spies.idleStart).toHaveBeenCalled();
      expect(spies.idleStart.mock.invocationCallOrder[0]).toBeGreaterThan(spies.enterEnd.mock.invocationCallOrder[0]);
      expect(marker.getElement().style.opacity).not.toBe("0");
    });

    it("plays enter only once", async () => {
      vi.useFakeTimers();
      const map = createMockMap();
      const marker = registeredMarker(map, { animations: ANIMATIONS });
      const spies = spyLifecycle(marker);
      await vi.advanceTimersByTimeAsync(200);

      marker.setVisible(false);
      marker.setVisible(true);
      await vi.advanceTimersByTimeAsync(200);

      expect(spies.enterStart).not.toHaveBeenCalled();
      expect(spies.idleStart).toHaveBeenCalled();
    });

    it("stops idle while hidden, restoring the animated value, and restarts it when shown", async () => {
      vi.useFakeTimers();
      const map = createMockMap();
      const marker = registeredMarker(map, { scale: [2, 2], animations: { idle: { preset: "pulsescale", duration: 100 } } });
      const spies = spyLifecycle(marker);
      // mid-pulse: pulsescale rests for the first 40% of the loop
      await vi.advanceTimersByTimeAsync(50);
      expect(marker.getScale()).not.toEqual([2, 2]);

      marker.setVisible(false);
      expect(spies.idleEnd).toHaveBeenCalledTimes(1);
      expect(marker.getScale()).toEqual([2, 2]);

      spies.idleStart.mockClear();
      await vi.advanceTimersByTimeAsync(200);
      expect(spies.idleStart).not.toHaveBeenCalled();

      marker.setVisible(true);
      await vi.advanceTimersByTimeAsync(20);
      expect(spies.idleStart).toHaveBeenCalled();
    });

    it("does not start idle when hidden while enter plays, but does on the next show", async () => {
      vi.useFakeTimers();
      const map = createMockMap();
      const marker = unregisteredMarker({ animations: ANIMATIONS });
      const spies = spyLifecycle(marker);
      MarkerManager.register(marker, map);

      marker.setVisible(false);
      await vi.advanceTimersByTimeAsync(200);
      expect(spies.enterEnd).toHaveBeenCalledTimes(1);
      expect(spies.idleStart).not.toHaveBeenCalled();

      marker.setVisible(true);
      await vi.advanceTimersByTimeAsync(20);
      expect(spies.idleStart).toHaveBeenCalled();
    });

    it("lets enter finish, then starts idle, when hidden and shown again while enter plays", async () => {
      vi.useFakeTimers();
      const map = createMockMap();
      const marker = unregisteredMarker({ animations: ANIMATIONS });
      const spies = spyLifecycle(marker);
      MarkerManager.register(marker, map);

      marker.setVisible(false);
      marker.setVisible(true);
      await vi.advanceTimersByTimeAsync(200);

      expect(spies.enterStart).toHaveBeenCalledTimes(1);
      expect(spies.enterEnd).toHaveBeenCalledTimes(1);
      expect(spies.idleStart.mock.invocationCallOrder[0]).toBeGreaterThan(spies.enterEnd.mock.invocationCallOrder[0]);
      // idle started once, from enter: a restart would have stopped it first
      expect(spies.idleEnd).not.toHaveBeenCalled();
    });

    it("removes a hidden marker at once, without its exit animation", () => {
      const map = createMockMap();
      const marker = registeredMarker(map, { visible: false, animations: { exit: { preset: "fade", duration: 30 } } });
      const spies = spyLifecycle(marker);

      marker.remove();

      expect(spies.exitStart).not.toHaveBeenCalled();
      expect(marker.getElement().isConnected).toBe(false);
    });
  });
});

//#endregion

//#region Altitude

describe("Altitude", () => {
  it("defaults to 0 meters, ground reference, not engaged", () => {
    const marker = new Marker({});
    expect(marker.getAltitude()).toBe(0);
    expect(marker.getAltitudeReference()).toBe("ground");
    expect(marker.hasActiveAltitude()).toBe(false);
  });

  it("setAltitude engages altitude tracking and registers with MarkerManager when on a map", () => {
    const map = createMockMap();
    const marker = registeredMarker(map);
    marker.setAltitude(50);
    expect(marker.hasActiveAltitude()).toBe(true);
    expect(marker.getAltitude()).toBe(50);
    expect(map.triggerRepaint).toHaveBeenCalled();
  });

  it("setAltitude(false) disengages and restores native offset", () => {
    const map = createMockMap();
    const marker = registeredMarker(map, { offset: [3, 4] });
    marker.setAltitude(20);
    marker.setAltitude(false);
    expect(marker.hasActiveAltitude()).toBe(false);
    expect(marker.getAltitude()).toBe(0);
    expect(marker.getOffset()).toEqual({ x: 3, y: 4 });
  });

  it("setAltitude(false) is a no-op when altitude was never engaged", () => {
    const marker = new Marker({ offset: [1, 1] });
    expect(() => marker.setAltitude(false)).not.toThrow();
    expect(marker.getOffset()).toEqual({ x: 1, y: 1 });
  });

  it("relativeTo option is stored and returned", () => {
    const marker = new Marker({});
    marker.setAltitude(10, { relativeTo: "sea" });
    expect(marker.getAltitudeReference()).toBe("sea");
  });

  it("stamps altitude data onto drag events", () => {
    const marker = new Marker({});
    marker.setAltitude(25, { relativeTo: "sea" });
    const listener = vi.fn();
    marker.on("dragstart", listener);
    marker.fire("dragstart");
    expect(listener).toHaveBeenCalledWith(
      expect.objectContaining({
        altitude: 25,
        altitudeReference: "sea",
        altitudeEngaged: true,
      }),
    );
  });

  it("does not stamp altitude data onto unrelated events", () => {
    const marker = new Marker({});
    const listener = vi.fn();
    marker.on("click", listener);
    marker.fire("click");
    expect(listener).toHaveBeenCalled();
    const [event] = listener.mock.calls[0] as [Record<string, unknown>];
    expect(event.altitude).toBeUndefined();
  });
});

//#endregion

//#region Ground line

describe("setGroundLine", () => {
  it("creates a ground-line element in the shared container once altitude projects a position", () => {
    const map = createMockMap();
    const marker = registeredMarker(map);
    marker.setGroundLine(true);
    marker.setAltitude(10);

    const identity: mat4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] as unknown as mat4;
    const depth = marker[ApplyAltitudeFrameSymbol](mercatorProjectionData(identity), map);

    expect(depth).not.toBeNull();
    expect(MarkerManager.getGroundLineContainer(map).children.length).toBe(1);
  });

  it("hides the marker (returns null depth) when the projected point is behind the camera", () => {
    const map = createMockMap();
    const marker = registeredMarker(map);
    marker.setGroundLine(true);
    marker.setAltitude(10);

    const negativeW: mat4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1] as unknown as mat4;
    const depth = marker[ApplyAltitudeFrameSymbol](mercatorProjectionData(negativeW), map);

    expect(depth).toBeNull();
    expect(MarkerManager.getGroundLineContainer(map).children.length).toBe(0);
  });

  it("removes the ground-line element when disabled", () => {
    const map = createMockMap();
    const marker = registeredMarker(map);
    marker.setGroundLine(true);
    marker.setGroundLine(false);
    expect(MarkerManager.getGroundLineContainer(map).children.length).toBe(0);
  });

  const identity: mat4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] as unknown as mat4;

  it("removes the ground line when the marker is hidden with setVisible(false), and restores it when shown", () => {
    const map = createMockMap();
    const marker = registeredMarker(map);
    marker.setGroundLine(true);
    marker.setAltitude(10);
    marker[ApplyAltitudeFrameSymbol](mercatorProjectionData(identity), map);
    const container = MarkerManager.getGroundLineContainer(map);
    expect(container.children.length).toBe(1);

    marker.setVisible(false);
    MarkerManager.flushUpdates();
    expect(container.children.length).toBe(0);

    // the altitude frame keeps running while hidden, and must not bring the line back
    marker[ApplyAltitudeFrameSymbol](mercatorProjectionData(identity), map);
    expect(container.children.length).toBe(0);

    marker.setVisible(true);
    MarkerManager.flushUpdates();
    expect(container.children.length).toBe(1);
  });

  it("creates no ground line for a marker created with visible: false", () => {
    const map = createMockMap();
    const marker = registeredMarker(map, { visible: false });
    marker.setGroundLine(true);
    marker.setAltitude(10);
    marker[ApplyAltitudeFrameSymbol](mercatorProjectionData(identity), map);

    expect(MarkerManager.getGroundLineContainer(map).children.length).toBe(0);
  });

  it("removes the ground line while a collision hides the marker", () => {
    const map = createMockMap();
    const marker = registeredMarker(map);
    marker.setGroundLine(true);
    marker.setAltitude(10);
    marker[ApplyAltitudeFrameSymbol](mercatorProjectionData(identity), map);
    const container = MarkerManager.getGroundLineContainer(map);

    marker[ApplyCollisionDisplayStateSymbol]("hidden");
    expect(container.children.length).toBe(0);

    marker[ApplyCollisionDisplayStateSymbol]("minimized");
    expect(container.children.length).toBe(1);
  });
});

//#endregion

//#region getCollisionDisplayState

describe("getCollisionDisplayState", () => {
  it("defaults to visible", () => {
    const marker = new Marker({});
    expect(marker.getCollisionDisplayState()).toBe("visible");
  });
});

//#endregion

//#region Visibility

describe("visible option / setVisible / isVisible", () => {
  const HIDDEN_CLASS = "maptiler-marker-collision-hidden";
  const CULLED_CLASS = "maptiler-marker-collision-culled";

  it("defaults to visible", () => {
    const marker = new Marker({});
    expect(marker.isVisible()).toBe(true);
    expect(marker.getElement().classList.contains(HIDDEN_CLASS)).toBe(false);
  });

  it("visible: true is the same as the default", () => {
    const marker = new Marker({ visible: true });
    expect(marker.isVisible()).toBe(true);
    expect(marker.getCollisionDisplayState()).toBe("visible");
  });

  it("visible: false hides the marker at once, with no fade", () => {
    const marker = new Marker({ visible: false });
    const el = marker.getElement();

    expect(marker.isVisible()).toBe(false);
    expect(marker.getCollisionDisplayState()).toBe("hidden");
    expect(el.classList.contains(HIDDEN_CLASS)).toBe(true);
    expect(el.classList.contains(CULLED_CLASS)).toBe(true);
  });

  it("setVisible returns the marker, for chaining", () => {
    const marker = new Marker({});
    expect(marker.setVisible(false)).toBe(marker);
  });

  it("setVisible(false) off a map fades the marker out, then culls it", () => {
    vi.useFakeTimers();
    const marker = new Marker({});
    const el = marker.getElement();

    marker.setVisible(false);

    expect(marker.isVisible()).toBe(false);
    expect(marker.getCollisionDisplayState()).toBe("hidden");
    expect(el.classList.contains(HIDDEN_CLASS)).toBe(true);
    vi.advanceTimersByTime(200);
    expect(el.classList.contains(CULLED_CLASS)).toBe(true);
  });

  it("setVisible(true) off a map shows a marker created hidden", () => {
    const marker = new Marker({ visible: false });
    const el = marker.getElement();

    marker.setVisible(true);

    expect(marker.isVisible()).toBe(true);
    expect(marker.getCollisionDisplayState()).toBe("visible");
    expect(el.classList.contains(HIDDEN_CLASS)).toBe(false);
    expect(el.classList.contains(CULLED_CLASS)).toBe(false);
  });

  it("setVisible with the current value does nothing", () => {
    const map = createMockMap();
    const marker = registeredMarker(map);
    MarkerManager.flushUpdates();
    const invalidate = vi.spyOn(MarkerManager, "invalidateCollisions");

    marker.setVisible(true);

    expect(invalidate).not.toHaveBeenCalled();
    invalidate.mockRestore();
  });

  it("setVisible on a map leaves the display state to the next collision pass", () => {
    const map = createMockMap();
    const marker = registeredMarker(map);
    MarkerManager.flushUpdates();

    marker.setVisible(false);
    expect(marker.getCollisionDisplayState()).toBe("visible");

    MarkerManager.flushUpdates();
    expect(marker.getCollisionDisplayState()).toBe("hidden");

    marker.setVisible(true);
    MarkerManager.flushUpdates();
    expect(marker.getCollisionDisplayState()).toBe("visible");
    expect(marker.getElement().classList.contains(CULLED_CLASS)).toBe(false);
  });

  it("setVisible(false) closes an open popup, and setVisible(true) does not reopen it", () => {
    const map = createMockMap();
    const marker = registeredMarker(map);
    const popup = new Popup();
    marker.setPopup(popup);
    // the mock map cannot render a popup: stub its open state
    let open = true;
    vi.spyOn(popup, "isOpen").mockImplementation(() => open);
    const remove = vi.spyOn(popup, "remove").mockImplementation(() => {
      open = false;
      return popup;
    });
    const addTo = vi.spyOn(popup, "addTo");

    marker.setVisible(false);
    expect(remove).toHaveBeenCalledTimes(1);
    expect(open).toBe(false);

    marker.setVisible(true);
    expect(addTo).not.toHaveBeenCalled();
  });

  it("setVisible(false) leaves a closed popup alone", () => {
    const map = createMockMap();
    const marker = registeredMarker(map);
    const popup = new Popup();
    marker.setPopup(popup);
    const remove = vi.spyOn(popup, "remove");

    marker.setVisible(false);

    expect(remove).not.toHaveBeenCalled();
  });

  it.each([undefined, "false", 0, null])("setVisible(%j) is ignored, with a warning", (value) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const shown = new Marker({});
    const hidden = new Marker({ visible: false });

    shown.setVisible(value as unknown as boolean);
    hidden.setVisible(value as unknown as boolean);

    expect(shown.isVisible()).toBe(true);
    expect(shown.getCollisionDisplayState()).toBe("visible");
    expect(hidden.isVisible()).toBe(false);
    expect(hidden.getCollisionDisplayState()).toBe("hidden");
    expect(warn).toHaveBeenCalledTimes(2);
    expect(warn.mock.calls[0][0]).toContain("[Marker][setVisible]");
    warn.mockRestore();
  });

  it("keeps the other properties while hidden", () => {
    const marker = new Marker({ shape: "circle", content: "A" });
    marker.setVisible(false);
    marker.setContent("B");
    marker.setVisible(true);
    expect(marker.getShape()).toBe("circle");
    expect(marker.getContent()).toBe("B");
  });
});

//#endregion

//#region ApplyCollisionDisplayStateSymbol (fade/timer state machine)

const COLLISION_HIDDEN_CLASS = "maptiler-marker-collision-hidden";
const COLLISION_CULLED_CLASS = "maptiler-marker-collision-culled";

describe("ApplyCollisionDisplayStateSymbol", () => {
  it("visible -> hidden fades out immediately, then culls (display:none) once the transition duration elapses", () => {
    vi.useFakeTimers();
    const marker = new Marker({});
    const el = marker.getElement();

    marker[ApplyCollisionDisplayStateSymbol]("hidden");

    expect(marker.getCollisionDisplayState()).toBe("hidden");
    expect(el.classList.contains(COLLISION_HIDDEN_CLASS)).toBe(true);
    expect(el.classList.contains(COLLISION_CULLED_CLASS)).toBe(false); // not culled yet — still fading

    vi.advanceTimersByTime(200);
    expect(el.classList.contains(COLLISION_CULLED_CLASS)).toBe(true);
  });

  it("re-entering from hidden un-culls immediately and fades back to visible", () => {
    vi.useFakeTimers();
    const marker = new Marker({});
    const el = marker.getElement();

    marker[ApplyCollisionDisplayStateSymbol]("hidden");
    vi.advanceTimersByTime(200);
    expect(el.classList.contains(COLLISION_CULLED_CLASS)).toBe(true);

    marker[ApplyCollisionDisplayStateSymbol]("visible");
    expect(el.classList.contains(COLLISION_CULLED_CLASS)).toBe(false);
    expect(el.classList.contains(COLLISION_HIDDEN_CLASS)).toBe(false);
  });

  it("re-entering from hidden into minimized swaps the appearance while still invisible", () => {
    vi.useFakeTimers();
    const marker = new Marker({});
    const el = marker.getElement();

    marker[ApplyCollisionDisplayStateSymbol]("hidden");
    vi.advanceTimersByTime(200);

    marker[ApplyCollisionDisplayStateSymbol]("minimized");

    expect(marker.getCollisionDisplayState()).toBe("minimized");
    expect(el.classList.contains(COLLISION_CULLED_CLASS)).toBe(false); // re-entered rendering
    expect(el.querySelector("svg.marker-dot")).not.toBeNull(); // minimized appearance already applied
  });

  it("visible -> minimized fades out, swaps the DOM at the invisible midpoint, then fades back in", () => {
    vi.useFakeTimers();
    const marker = new Marker({});
    const el = marker.getElement();

    marker[ApplyCollisionDisplayStateSymbol]("minimized");
    // fading out first — the swap hasn't happened yet
    expect(el.classList.contains(COLLISION_HIDDEN_CLASS)).toBe(true);
    expect(el.querySelector("svg.marker-dot")).toBeNull();

    vi.advanceTimersByTime(200);
    // swapped at the midpoint, then faded back in
    expect(el.querySelector("svg.marker-dot")).not.toBeNull();
    expect(el.classList.contains(COLLISION_HIDDEN_CLASS)).toBe(false);
  });

  it("reversing before the pending minimize swap fires cancels it and takes the no-swap fast path", () => {
    vi.useFakeTimers();
    const marker = new Marker({});
    const el = marker.getElement();

    marker[ApplyCollisionDisplayStateSymbol]("minimized"); // schedules the swap timer; not applied yet
    marker[ApplyCollisionDisplayStateSymbol]("visible"); // reversed before the timer fires

    expect(marker.getCollisionDisplayState()).toBe("visible");
    expect(el.classList.contains(COLLISION_HIDDEN_CLASS)).toBe(false);
    expect(el.querySelector("svg.marker-dot")).toBeNull();

    // the cancelled timer must not fire later and re-apply the minimized swap
    vi.advanceTimersByTime(200);
    expect(el.querySelector("svg.marker-dot")).toBeNull();
  });
});

//#endregion

//#region Minimize / restore appearance cycle

describe("minimize/restore appearance cycle", () => {
  it("applies minimizedOptions overrides while minimized, and restores the original props after", () => {
    vi.useFakeTimers();
    const marker = new Marker({ shape: "circle", size: "l", outerColor: "red", minimizedOptions: { outerColor: "blue" } });
    const wrapper = marker.getElement().querySelector<HTMLElement>(".marker-transform-wrapper")!;

    marker[ApplyCollisionDisplayStateSymbol]("minimized");
    vi.advanceTimersByTime(200);

    expect(wrapper.style.getPropertyValue("--marker-outer-color")).toBe("blue");
    expect(marker.getSize()).toBe("l"); // getSize() reflects props, unaffected by the DOM-only minimized override

    marker[ApplyCollisionDisplayStateSymbol]("visible");
    vi.advanceTimersByTime(200);

    expect(wrapper.style.getPropertyValue("--marker-outer-color")).toBe("red");
  });

  it("restoring a minimized 'innerColor' override when the live prop is an explicit innerColor restores the explicit value", () => {
    vi.useFakeTimers();
    // minimizedOptions overrides innerColor, but the marker's own live color is a different explicit `innerColor` — restoreUpdates must restore the *live* one.
    const marker = new Marker({ innerColor: "purple", minimizedOptions: { innerColor: "red" } });
    const wrapper = marker.getElement().querySelector<HTMLElement>(".marker-transform-wrapper")!;

    marker[ApplyCollisionDisplayStateSymbol]("minimized");
    vi.advanceTimersByTime(200);
    expect(wrapper.style.getPropertyValue("--marker-inner-color")).not.toBe("purple"); // minimized override applied

    marker[ApplyCollisionDisplayStateSymbol]("visible");
    vi.advanceTimersByTime(200);

    expect(wrapper.style.getPropertyValue("--marker-inner-color")).toBe("purple");
  });

  it("restoring a minimized 'innerColor' override when the live prop is unset re-resolves the map-style default", () => {
    vi.useFakeTimers();
    // minimizedOptions overrides innerColor directly, but the marker's own live color is the map-style default — restoreUpdates must re-resolve it, not reuse the raw override.
    const marker = new Marker({ minimizedOptions: { innerColor: "black" } });
    const wrapper = marker.getElement().querySelector<HTMLElement>(".marker-transform-wrapper")!;

    marker[ApplyCollisionDisplayStateSymbol]("minimized");
    vi.advanceTimersByTime(200);
    expect(wrapper.style.getPropertyValue("--marker-inner-color")).toBe("black");

    marker[ApplyCollisionDisplayStateSymbol]("visible");
    vi.advanceTimersByTime(200);

    expect(wrapper.style.getPropertyValue("--marker-inner-color")).not.toBe("black");
    expect(wrapper.style.getPropertyValue("--marker-inner-color")).toBe(marker.getInnerColor());
  });
});

//#endregion
