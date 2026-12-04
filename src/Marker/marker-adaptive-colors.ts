import { getAdaptiveColorsForStyle } from "../adaptive-colors";
import { INVERTED_COLOR_SHAPES } from "./marker-constants";

//#region Types

/** A marker's colours by part: the colour props of a marker. */
export type MarkerColorSet = {
  /** Fill of the inner area. */
  innerColor: string;
  /** Fill of the outer body / border. */
  outerColor: string;
  /** Colour of the content (text, glyph). */
  contentColor: string;
  /** Stroke of the outline (only visible when an outline width is set). */
  outlineColor: string;
};

//#endregion

//#region Resolution

/**
 * Resolves the default marker colours, by part, for a given map style and shape.
 *
 * The style's colours come from {@link getAdaptiveColorsForStyle}. Ordinary
 * shapes use `primary` for the inner fill, `secondary` for the body and
 * `tertiary` for the content. Shapes in {@link INVERTED_COLOR_SHAPES} swap
 * them: `primary` on the body and the content, `secondary` on the inner fill.
 * @param styleId - Style id, versioned (`"streets-v4-dark"`) or not (`"streets-dark"`).
 * @param shape - Marker shape key; omit for the colours of an ordinary shape.
 */
export function getAdaptiveColors(styleId: string, shape?: string): MarkerColorSet {
  const { primary, secondary, tertiary, outline } = getAdaptiveColorsForStyle(styleId);
  if (shape === undefined || !INVERTED_COLOR_SHAPES.includes(shape)) {
    return { innerColor: primary, outerColor: secondary, contentColor: tertiary, outlineColor: outline };
  }
  return { innerColor: secondary, outerColor: primary, contentColor: primary, outlineColor: outline };
}

//#endregion
