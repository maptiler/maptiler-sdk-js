import { defaultReferenceStyleMap } from "@maptiler/client";

//#region Types

/**
 * Unversioned reference-style key, matching the reference styles of
 * `MapStyle` from `@maptiler/client` (e.g. `MapStyle.STREETS` → `"streets"`).
 */
export type ReferenceStyleKey = Lowercase<keyof typeof defaultReferenceStyleMap>;

/**
 * Style key the adaptive colours can target: an unversioned reference-style id,
 * optionally with a variant suffix (e.g. `"streets"`, `"streets-dark"`).
 * Versioned style ids (`"streets-v4-dark"`) are normalised to this form by
 * {@link getAdaptiveColorsForStyle}.
 */
export type AdaptiveStyleKey = ReferenceStyleKey | `${ReferenceStyleKey}-${string}`;

/**
 * The default (adaptive) colours of one map style, by role.
 *
 * Markers draw their parts from these roles: ordinary shapes use `primary`
 * for the inner fill, `secondary` for the body and `tertiary` for the
 * content; the default `maptiler` shape swaps `primary` and `secondary`.
 */
export type AdaptiveColorSet = {
  /** Main accent colour of the style. */
  primary: string;
  /** Surface colour paired with `primary` (white on light styles, dark grey on dark styles). */
  secondary: string;
  /** Colour for text and icons drawn on `primary`. */
  tertiary: string;
  /** Outline colour. Transparent in all MapTiler styles. */
  outline: string;
  /** @deprecated Use `primary`. */
  innerColor: string;
  /** @deprecated Use `secondary`. */
  outerColor: string;
  /** @deprecated Use `tertiary`. */
  contentColor: string;
  /** @deprecated Use `outline`. */
  outlineColor: string;
};

//#endregion

//#region Palette

/** Builds a frozen colour set, adding the deprecated marker-part names as aliases of the roles. */
function colorSet(primary: string, secondary: string, tertiary: string, outline: string): AdaptiveColorSet {
  return Object.freeze({
    primary,
    secondary,
    tertiary,
    outline,
    innerColor: primary,
    outerColor: secondary,
    contentColor: tertiary,
    outlineColor: outline,
  });
}

/**
 * Default colours per map style, as `colorSet(primary, secondary, tertiary, outline)`.
 * `base` doubles as the fallback for styles without a dedicated entry.
 * Frozen, as lookups hand out these objects as is.
 */
export const ADAPTIVE_COLORS: { base: AdaptiveColorSet } & Partial<Record<AdaptiveStyleKey, AdaptiveColorSet>> = {
  base: colorSet("#4D7FFF", "#FFFFFF", "#FFFFFF", "transparent"),
  "base-dark": colorSet("#80A4FF", "#292929", "#292929", "transparent"),
  streets: colorSet("#0060E5", "#FFFFFF", "#FFFFFF", "transparent"),
  "streets-dark": colorSet("#4D97FF", "#292929", "#292929", "transparent"),
  hybrid: colorSet("#0073E5", "#FFFFFF", "#FFFFFF", "transparent"),
  dataviz: colorSet("#1A94FF", "#FFFFFF", "#FFFFFF", "transparent"),
  "dataviz-dark": colorSet("#4DACFF", "#292929", "#292929", "transparent"),
  topo: colorSet("#1A79FF", "#FFFFFF", "#FFFFFF", "transparent"),
};

Object.freeze(ADAPTIVE_COLORS);

//#endregion

//#region Resolution

/**
 * Normalises a style id to an {@link AdaptiveStyleKey} by dropping the
 * version segment — e.g. `"streets-v4-dark"` → `"streets-dark"`.
 */
function normalizeStyleKey(styleId: string): string {
  return styleId.toLowerCase().replace(/-v\d+/, "");
}

/**
 * Resolves the default (adaptive) colours for a given map style.
 *
 * Lookup order: exact style key (version stripped, variant kept) → reference
 * style without variant → `base`, so an unknown style id resolves to `base`.
 * @param styleId - Style id, versioned (`"streets-v4-dark"`) or not (`"streets-dark"`).
 * @returns The style's colour set. The object is frozen and shared, so spread it to modify a copy.
 * @example
 * ```ts
 * getAdaptiveColorsForStyle("streets-v4-dark").primary; // "#4D97FF"
 * ```
 * @example
 * ```ts
 * getAdaptiveColorsForStyle("my-custom-style"); // falls back to the `base` colours
 * ```
 */
export function getAdaptiveColorsForStyle(styleId: string): AdaptiveColorSet {
  const colors: Record<string, AdaptiveColorSet | undefined> = ADAPTIVE_COLORS;
  const key = normalizeStyleKey(styleId);
  // this is dirty but it's the only way to implement it for now...
  const referenceKey = key.split("-")[0];
  return colors[key] ?? colors[referenceKey] ?? ADAPTIVE_COLORS.base;
}

//#endregion
