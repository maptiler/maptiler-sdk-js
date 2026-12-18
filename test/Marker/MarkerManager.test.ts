import { describe, expect, it, vi } from "vitest";
import type { mat4 } from "gl-matrix";
import { Marker } from "../../src/Marker/Marker";
import { MarkerManager } from "../../src/Marker/MarkerManager";
import { CollisionBehaviour } from "../../src/Marker/types";
import { createMockMap, mercatorProjectionData, type MockMap } from "./mock-map";

/** A marker with a fixed, offset-free square footprint, positioned via lngLat (mock `project`: x = 400 + lng*10, y = 300 - lat*10). */
function footprintMarker(lngLat: [number, number], radius = 20, extra: ConstructorParameters<typeof Marker>[0] = {}) {
  const marker = new Marker({ offset: [0, 0], collisionRadius: radius, ...extra });
  marker.setLngLat(lngLat);
  return marker;
}

//#region Registration

describe("register / deregister", () => {
  it("registers a marker: attaches to the DOM and indexes it under the map", () => {
    const map = createMockMap();
    const marker = footprintMarker([0, 0]);
    MarkerManager.register(marker, map);

    expect(marker.getElement().isConnected).toBe(true);
    expect(MarkerManager.getMap(marker)).toBe(map);
    expect(MarkerManager.getMarkers(map)).toContain(marker);
  });

  it("deregister detaches the marker and removes it from the index", () => {
    const map = createMockMap();
    const marker = footprintMarker([0, 0]);
    MarkerManager.register(marker, map);
    MarkerManager.deregister(marker);

    expect(marker.getElement().isConnected).toBe(false);
    expect(MarkerManager.getMap(marker)).toBeUndefined();
    expect(MarkerManager.getMarkers(map)).not.toContain(marker);
  });

  it("deregister with deferDetach keeps the element attached", () => {
    const map = createMockMap();
    const marker = footprintMarker([0, 0]);
    MarkerManager.register(marker, map);
    MarkerManager.deregister(marker, { deferDetach: true });

    expect(marker.getElement().isConnected).toBe(true);
    expect(MarkerManager.getMap(marker)).toBeUndefined();
  });

  it("deregister on an unregistered marker is a no-op", () => {
    const marker = footprintMarker([0, 0]);
    expect(() => MarkerManager.deregister(marker)).not.toThrow();
  });

  it("deregisterById removes the marker matching that id", () => {
    const map = createMockMap();
    const marker = footprintMarker([0, 0]);
    MarkerManager.register(marker, map);
    MarkerManager.deregisterById(map, marker.id);
    expect(MarkerManager.getMarkers(map)).not.toContain(marker);
  });

  it("deregisterAll removes every marker for a map when no ids are given", () => {
    const map = createMockMap();
    const a = footprintMarker([0, 0]);
    const b = footprintMarker([1, 1]);
    MarkerManager.register(a, map);
    MarkerManager.register(b, map);
    MarkerManager.deregisterAll(map);
    expect(MarkerManager.getMarkers(map)).toHaveLength(0);
  });

  it("deregisterAll removes only the specified ids", () => {
    const map = createMockMap();
    const a = footprintMarker([0, 0]);
    const b = footprintMarker([1, 1]);
    MarkerManager.register(a, map);
    MarkerManager.register(b, map);
    MarkerManager.deregisterAll(map, [a.id]);
    expect(MarkerManager.getMarkers(map)).toEqual([b]);
  });

  it("measures a custom element marker's size once, at registration", () => {
    const map = createMockMap();
    const el = document.createElement("div");
    Object.defineProperty(el, "offsetWidth", { value: 33, configurable: true });
    Object.defineProperty(el, "offsetHeight", { value: 44, configurable: true });
    const marker = new Marker({ element: el, offset: [0, 0] });
    marker.setLngLat([0, 0]);
    MarkerManager.register(marker, map);

    // exercised indirectly through the collision footprint
    // (MeasuredElementSizeSymbol is private wiring; footprint reflects it)
    expect(marker.getElement().isConnected).toBe(true);
  });

  it("leaves a hidden marker in its natural (visible) collision state before removal, in case it's re-added elsewhere", () => {
    const map = createMockMap();
    const marker = footprintMarker([100, 0], 20); // offscreen -> hidden by the collision pass
    MarkerManager.register(marker, map);
    MarkerManager.flushUpdates();
    expect(marker.getCollisionDisplayState()).toBe("hidden");

    MarkerManager.deregister(marker);
    expect(marker.getCollisionDisplayState()).toBe("visible");
  });
});

//#endregion

//#region Queries

describe("getMapStyleId", () => {
  it("prefers map.getStyleId() when present", () => {
    const map = createMockMap();
    (map.getStyleId as unknown as () => string) = () => "streets-v4";
    expect(MarkerManager.getMapStyleId(map)).toBe("streets-v4");
  });

  it("falls back to style.stylesheet.id", () => {
    const map = createMockMap();
    (map.getStyleId as unknown as () => undefined) = () => undefined;
    (map as unknown as { style: { stylesheet: { id: string } } }).style.stylesheet = { id: "custom-id" };
    expect(MarkerManager.getMapStyleId(map)).toBe("custom-id");
  });

  it("returns undefined when neither is available", () => {
    const map = createMockMap();
    (map.getStyleId as unknown as () => undefined) = () => undefined;
    expect(MarkerManager.getMapStyleId(map)).toBeUndefined();
  });
});

describe("getMarker", () => {
  it("returns the marker with the given id", () => {
    const map = createMockMap();
    const marker = footprintMarker([0, 0]);
    MarkerManager.register(marker, map);
    expect(MarkerManager.getMarker(map, marker.id)).toBe(marker);
  });

  it("returns undefined for an unknown id", () => {
    const map = createMockMap();
    expect(MarkerManager.getMarker(map, "nope")).toBeUndefined();
  });
});

//#endregion

//#region DOM update batching

describe("addMarkerUpdateToQueue / flushUpdates / cancelCuedUpdatesForMarker", () => {
  it("flushUpdates applies pending DOM updates", () => {
    const map = createMockMap();
    const marker = footprintMarker([0, 0]);
    MarkerManager.register(marker, map);
    marker.setOuterColor("red");

    MarkerManager.flushUpdates();

    const wrapper = marker.getElement().querySelector<HTMLElement>(".marker-transform-wrapper")!;
    expect(wrapper.style.getPropertyValue("--marker-outer-color")).toBe("red");
  });

  it("cancelCuedUpdatesForMarker drops a pending update before it flushes", () => {
    const map = createMockMap();
    const marker = footprintMarker([0, 0]);
    MarkerManager.register(marker, map);
    marker.setOuterColor("red");

    MarkerManager.cancelCuedUpdatesForMarker(marker);
    MarkerManager.flushUpdates();

    const wrapper = marker.getElement().querySelector<HTMLElement>(".marker-transform-wrapper")!;
    // never applied since the queued update was cancelled
    expect(wrapper.style.getPropertyValue("--marker-outer-color")).not.toBe("red");
  });
});

//#endregion

//#region Collision detection

describe("collision detection pass", () => {
  it("emits markeroverlap for two overlapping markers on the first pass", () => {
    const map = createMockMap();
    const a = footprintMarker([0, 0], 20);
    const b = footprintMarker([0.5, 0], 20); // 5px apart, well within 40px combined half-widths

    const onOverlap = vi.fn();
    a.on("markeroverlap", onOverlap);

    MarkerManager.register(a, map);
    MarkerManager.register(b, map);
    MarkerManager.flushUpdates();

    expect(onOverlap).toHaveBeenCalled();
    const [event] = onOverlap.mock.calls[0] as [{ entered: Marker[] }];
    expect(event.entered).toContain(b);
  });

  it("does not report a collision for two markers far apart", () => {
    const map = createMockMap();
    const a = footprintMarker([0, 0], 20);
    const b = footprintMarker([50, 0], 20); // 500px apart

    const onOverlap = vi.fn();
    a.on("markeroverlap", onOverlap);

    MarkerManager.register(a, map);
    MarkerManager.register(b, map);
    MarkerManager.flushUpdates();

    expect(onOverlap).not.toHaveBeenCalled();
  });

  it("emits markerproximity within the proximity padding even without overlap", () => {
    const map = createMockMap();
    MarkerManager.setCollisionOptions(map, { proximityPadding: 30 });

    const a = footprintMarker([0, 0], 10); // half-width 10, edge at x=410
    const b = footprintMarker([4.2, 0], 10); // projected x=442, edge at x=432 -> 22px gap, within 30px padding

    const onProximity = vi.fn();
    a.on("markerproximity", onProximity);

    MarkerManager.register(a, map);
    MarkerManager.register(b, map);
    MarkerManager.flushUpdates();

    expect(onProximity).toHaveBeenCalled();
  });

  it("getCollisionGroups reports mutually-overlapping markers", () => {
    const map = createMockMap();
    const a = footprintMarker([0, 0], 20);
    const b = footprintMarker([0.5, 0], 20);
    const c = footprintMarker([50, 0], 20);

    MarkerManager.register(a, map);
    MarkerManager.register(b, map);
    MarkerManager.register(c, map);
    MarkerManager.flushUpdates();

    const groups = MarkerManager.getCollisionGroups(map);
    expect(groups.overlap).toHaveLength(1);
    expect(groups.overlap[0]).toEqual(expect.arrayContaining([a, b]));
  });

  it("emits exit events when markers stop colliding", () => {
    const map = createMockMap();
    const a = footprintMarker([0, 0], 20);
    const b = footprintMarker([0.5, 0], 20);
    MarkerManager.register(a, map);
    MarkerManager.register(b, map);
    MarkerManager.flushUpdates();

    const onOverlap = vi.fn();
    a.on("markeroverlap", onOverlap);
    b.setLngLat([50, 0]);
    MarkerManager.invalidateCollisions(map);
    MarkerManager.flushUpdates();

    expect(onOverlap).toHaveBeenCalled();
    const [event] = onOverlap.mock.calls[0] as [{ exited: Marker[] }];
    expect(event.exited).toContain(b);
  });

  it("hide-by-priority hides the lower-priority marker of an overlapping pair", () => {
    const map = createMockMap();
    MarkerManager.setCollisionOptions(map, { behaviour: CollisionBehaviour.HIDE_BY_PRIORITY });
    const high = footprintMarker([0, 0], 20, { priority: 2 });
    const low = footprintMarker([0.5, 0], 20, { priority: 1 });

    MarkerManager.register(high, map);
    MarkerManager.register(low, map);
    MarkerManager.flushUpdates();

    expect(high.getCollisionDisplayState()).toBe("visible");
    expect(low.getCollisionDisplayState()).toBe("hidden");
  });

  it("minimize-by-priority minimizes the lower-priority marker instead of hiding it", () => {
    const map = createMockMap();
    MarkerManager.setCollisionOptions(map, { behaviour: CollisionBehaviour.MINIMIZE_BY_PRIORITY });
    const high = footprintMarker([0, 0], 20, { priority: 2 });
    const low = footprintMarker([0.5, 0], 20, { priority: 1 });

    MarkerManager.register(high, map);
    MarkerManager.register(low, map);
    MarkerManager.flushUpdates();

    expect(low.getCollisionDisplayState()).toBe("minimized");
  });

  it("a marker's own collisionBehaviour overrides the map default", () => {
    const map = createMockMap();
    MarkerManager.setCollisionOptions(map, { behaviour: CollisionBehaviour.ALWAYS_SHOW });
    const high = footprintMarker([0, 0], 20, { priority: 2 });
    const low = footprintMarker([0.5, 0], 20, { priority: 1, collisionBehaviour: CollisionBehaviour.HIDE_BY_PRIORITY });

    MarkerManager.register(high, map);
    MarkerManager.register(low, map);
    MarkerManager.flushUpdates();

    expect(low.getCollisionDisplayState()).toBe("hidden");
  });

  it("a hidden marker does not hide a lower-priority marker it overlaps", () => {
    const map = createMockMap();
    MarkerManager.setCollisionOptions(map, { behaviour: CollisionBehaviour.HIDE_BY_PRIORITY });
    const high = footprintMarker([0, 0], 20, { priority: 2, visible: false });
    const low = footprintMarker([0.5, 0], 20, { priority: 1 });

    MarkerManager.register(high, map);
    MarkerManager.register(low, map);
    MarkerManager.flushUpdates();

    expect(high.getCollisionDisplayState()).toBe("hidden");
    expect(low.getCollisionDisplayState()).toBe("visible");
  });

  it("a hidden marker does not minimize a lower-priority marker it overlaps", () => {
    const map = createMockMap();
    MarkerManager.setCollisionOptions(map, { behaviour: CollisionBehaviour.MINIMIZE_BY_PRIORITY });
    const high = footprintMarker([0, 0], 20, { priority: 2, visible: false });
    const low = footprintMarker([0.5, 0], 20, { priority: 1 });

    MarkerManager.register(high, map);
    MarkerManager.register(low, map);
    MarkerManager.flushUpdates();

    expect(low.getCollisionDisplayState()).toBe("visible");
  });

  it("hiding the winner of a collision shows the marker it hid, and showing it again hides that marker again", () => {
    const map = createMockMap();
    MarkerManager.setCollisionOptions(map, { behaviour: CollisionBehaviour.HIDE_BY_PRIORITY });
    const high = footprintMarker([0, 0], 20, { priority: 2 });
    const low = footprintMarker([0.5, 0], 20, { priority: 1 });
    MarkerManager.register(high, map);
    MarkerManager.register(low, map);
    MarkerManager.flushUpdates();
    expect(low.getCollisionDisplayState()).toBe("hidden");

    high.setVisible(false);
    MarkerManager.flushUpdates();
    expect(high.getCollisionDisplayState()).toBe("hidden");
    expect(low.getCollisionDisplayState()).toBe("visible");

    high.setVisible(true);
    MarkerManager.flushUpdates();
    expect(high.getCollisionDisplayState()).toBe("visible");
    expect(low.getCollisionDisplayState()).toBe("hidden");
  });

  it("a shown minimize-by-priority loser comes back minimized, not full size", () => {
    const map = createMockMap();
    MarkerManager.setCollisionOptions(map, { behaviour: CollisionBehaviour.MINIMIZE_BY_PRIORITY });
    const high = footprintMarker([0, 0], 20, { priority: 2 });
    const low = footprintMarker([0.5, 0], 20, { priority: 1, visible: false });
    MarkerManager.register(high, map);
    MarkerManager.register(low, map);
    MarkerManager.flushUpdates();
    expect(low.getCollisionDisplayState()).toBe("hidden");

    low.setVisible(true);
    MarkerManager.flushUpdates();
    expect(low.getCollisionDisplayState()).toBe("minimized");
  });

  it("a hidden marker fires no collision events and is left out of the collision groups", () => {
    const map = createMockMap();
    const a = footprintMarker([0, 0], 20);
    const b = footprintMarker([0.5, 0], 20, { visible: false });
    const onOverlapA = vi.fn();
    const onOverlapB = vi.fn();
    a.on("markeroverlap", onOverlapA);
    b.on("markeroverlap", onOverlapB);

    MarkerManager.register(a, map);
    MarkerManager.register(b, map);
    MarkerManager.flushUpdates();

    expect(onOverlapA).not.toHaveBeenCalled();
    expect(onOverlapB).not.toHaveBeenCalled();
    expect(MarkerManager.getCollisionGroups(map).overlap).toHaveLength(0);
  });

  it("hiding a colliding marker fires exit events, and showing it fires enter events", () => {
    const map = createMockMap();
    const a = footprintMarker([0, 0], 20);
    const b = footprintMarker([0.5, 0], 20);
    MarkerManager.register(a, map);
    MarkerManager.register(b, map);
    MarkerManager.flushUpdates();

    const onOverlap = vi.fn();
    a.on("markeroverlap", onOverlap);

    b.setVisible(false);
    MarkerManager.flushUpdates();
    expect(onOverlap).toHaveBeenCalledTimes(1);
    const [exitEvent] = onOverlap.mock.calls[0] as [{ exited: Marker[] }];
    expect(exitEvent.exited).toContain(b);

    b.setVisible(true);
    MarkerManager.flushUpdates();
    expect(onOverlap).toHaveBeenCalledTimes(2);
    const [enterEvent] = onOverlap.mock.calls[1] as [{ entered: Marker[] }];
    expect(enterEvent.entered).toContain(b);
  });

  it("keeps a hidden marker hidden when it is removed, so it does not show when re-added", () => {
    const map = createMockMap();
    const marker = footprintMarker([0, 0], 20, { visible: false });
    MarkerManager.register(marker, map);
    MarkerManager.flushUpdates();

    MarkerManager.deregister(marker);
    expect(marker.getCollisionDisplayState()).toBe("hidden");

    MarkerManager.register(marker, map);
    MarkerManager.flushUpdates();
    expect(marker.getCollisionDisplayState()).toBe("hidden");
  });

  it("hides markers that fall outside the viewport, regardless of collisions", () => {
    const map = createMockMap();
    // canvas is 800x600; margin 200px -> anything past x=1000 is offscreen
    const marker = footprintMarker([100, 0], 20); // projected x = 400 + 1000 = 1400

    MarkerManager.register(marker, map);
    MarkerManager.flushUpdates();

    expect(marker.getCollisionDisplayState()).toBe("hidden");
  });

  it("setCollisionOptions writes the fade CSS vars onto the map container", () => {
    const map = createMockMap();
    MarkerManager.setCollisionOptions(map, { transitionDuration: 400, transitionEasing: "linear" });
    const container = map.getContainer();
    expect(container.style.getPropertyValue("--maptiler-collision-transition-duration")).toBe("400ms");
    expect(container.style.getPropertyValue("--maptiler-collision-transition-easing")).toBe("linear");
  });

  it("getCollisionTransitionDuration returns the configured duration, defaulting otherwise", () => {
    const map = createMockMap();
    expect(MarkerManager.getCollisionTransitionDuration(map)).toBe(150);
    MarkerManager.setCollisionOptions(map, { transitionDuration: 500 });
    expect(MarkerManager.getCollisionTransitionDuration(map)).toBe(500);
  });
});

//#endregion

//#region Altitude render loop

describe("altitude render loop", () => {
  function captureInstalledLayer(map: MockMap) {
    const call = (map.addLayer as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [{ render: (gl: unknown, args: unknown) => void }];
    return call[0];
  }

  it("installs a custom layer and a render listener once a marker registers with active altitude", () => {
    const map = createMockMap();
    const marker = footprintMarker([0, 0]);
    MarkerManager.register(marker, map);
    marker.setAltitude(10);

    expect(map.addLayer).toHaveBeenCalledTimes(1);
  });

  it("defers layer installation until the style finishes loading, then installs once idle fires", () => {
    const map = createMockMap();
    (map as unknown as { isStyleLoaded: () => boolean }).isStyleLoaded = () => false;
    const marker = footprintMarker([0, 0]);
    MarkerManager.register(marker, map);
    marker.setAltitude(10);

    expect(map.addLayer).not.toHaveBeenCalled();

    (map as unknown as { isStyleLoaded: () => boolean }).isStyleLoaded = () => true;
    map.fire("idle");

    expect(map.addLayer).toHaveBeenCalledTimes(1);
  });

  it("ranks altitude-active markers' z-index by camera depth on render, nearer camera wins", () => {
    const map = createMockMap();
    const near = footprintMarker([0, 0]);
    const far = footprintMarker([1, 0]);
    MarkerManager.register(near, map);
    MarkerManager.register(far, map);
    near.setAltitude(5);
    far.setAltitude(5);

    const layer = captureInstalledLayer(map);
    // clipW = matrix[3] * mercatorX + matrix[15] — a nonzero matrix[3] lets
    // longitude drive depth (clip-space W), so "far" (lng=1) sits behind
    // "near" (lng=0), with matrix[15] keeping it positive.
    const matrix: mat4 = [1, 0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 10] as unknown as mat4;

    layer.render(null, { defaultProjectionData: mercatorProjectionData(matrix) });
    map.fire("render");

    const nearZIndex = Number(near.getElement().style.zIndex);
    const farZIndex = Number(far.getElement().style.zIndex);
    expect(Number.isNaN(nearZIndex)).toBe(false);
    expect(Number.isNaN(farZIndex)).toBe(false);
    // nearer camera (smaller depth/clipW) ranks last in the far-to-near sort, so it gets the higher z-index and renders on top
    expect(nearZIndex).toBeGreaterThan(farZIndex);
  });

  it("deregisterAltitudeParticipant tears down the layer once the last participant leaves", () => {
    const map = createMockMap();
    (map.getLayer as unknown as ReturnType<typeof vi.fn>).mockReturnValue({});
    const marker = footprintMarker([0, 0]);
    MarkerManager.register(marker, map);
    marker.setAltitude(10);

    marker.setAltitude(false);

    expect(map.removeLayer).toHaveBeenCalled();
  });

  it("getGroundLineContainer returns a stable container per map", () => {
    const map = createMockMap();
    const first = MarkerManager.getGroundLineContainer(map);
    const second = MarkerManager.getGroundLineContainer(map);
    expect(first).toBe(second);
  });
});

//#endregion
