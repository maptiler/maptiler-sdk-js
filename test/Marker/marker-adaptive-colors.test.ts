import { describe, expect, it } from "vitest";
import { getAdaptiveColors } from "../../src/Marker/marker-adaptive-colors";
import { ADAPTIVE_COLORS, getAdaptiveColorsForStyle } from "../../src/adaptive-colors";

//#region getAdaptiveColorsForStyle

describe("getAdaptiveColorsForStyle", () => {
  it("returns the exact style-key match when present", () => {
    expect(getAdaptiveColorsForStyle("streets-dark")).toBe(ADAPTIVE_COLORS["streets-dark"]);
  });

  it("strips a version segment before matching", () => {
    expect(getAdaptiveColorsForStyle("streets-v4-dark")).toBe(ADAPTIVE_COLORS["streets-dark"]);
  });

  it("falls back to the reference style without variant when no exact match exists", () => {
    // "streets-nonexistent-variant" has no direct entry, but "streets" does
    expect(getAdaptiveColorsForStyle("streets-nonexistent-variant")).toBe(ADAPTIVE_COLORS.streets);
  });

  it("falls back to base when the style is entirely unknown", () => {
    expect(getAdaptiveColorsForStyle("some-unknown-style")).toBe(ADAPTIVE_COLORS.base);
  });

  it("falls back to base for an empty style id", () => {
    expect(getAdaptiveColorsForStyle("")).toBe(ADAPTIVE_COLORS.base);
  });

  it("matches case-insensitively", () => {
    expect(getAdaptiveColorsForStyle("STREETS-DARK")).toBe(ADAPTIVE_COLORS["streets-dark"]);
  });

  it("keeps the deprecated marker-part names as aliases of the roles", () => {
    const set = getAdaptiveColorsForStyle("streets-dark");
    // eslint-disable-next-line @typescript-eslint/no-deprecated -- testing the deprecated aliases themselves
    expect({ innerColor: set.innerColor, outerColor: set.outerColor, contentColor: set.contentColor, outlineColor: set.outlineColor }).toEqual({
      innerColor: set.primary,
      outerColor: set.secondary,
      contentColor: set.tertiary,
      outlineColor: set.outline,
    });
  });

  it("gives every dark style a #292929 secondary and tertiary colour", () => {
    for (const key of ["base-dark", "streets-dark", "dataviz-dark"] as const) {
      expect(ADAPTIVE_COLORS[key]).toMatchObject({ secondary: "#292929", tertiary: "#292929" });
    }
  });
});

//#endregion

//#region getAdaptiveColors

describe("getAdaptiveColors", () => {
  const { primary, secondary, tertiary, outline } = ADAPTIVE_COLORS["streets-dark"]!;

  it("maps the style's roles to an ordinary shape's parts", () => {
    const ordinary = { innerColor: primary, outerColor: secondary, contentColor: tertiary, outlineColor: outline };
    expect(getAdaptiveColors("streets-dark")).toEqual(ordinary);
    expect(getAdaptiveColors("streets-dark", "circle")).toEqual(ordinary);
    expect(getAdaptiveColors("streets-dark", "maptiler-full")).toEqual(ordinary);
  });

  it("swaps the colours for the maptiler shape: the accent on the body and the mark, the body colour inside", () => {
    expect(getAdaptiveColors("streets-dark", "maptiler")).toEqual({ outerColor: primary, innerColor: secondary, contentColor: primary, outlineColor: outline });
  });

  it("resolves the style like getAdaptiveColorsForStyle", () => {
    expect(getAdaptiveColors("streets-v4-dark")).toEqual(getAdaptiveColors("streets-dark"));
    expect(getAdaptiveColors("some-unknown-style").innerColor).toBe(ADAPTIVE_COLORS.base.primary);
  });
});

//#endregion
