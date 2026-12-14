import colorConvert from "color-convert";
import { Logger } from "./Logger";

const logger = new Logger("webgl-utils");
// Note, we use these because they are already used by MapLibre
// Saving us an additional dep.
// Although treeshaking should remove the unused parts anyway.

export type WebGLContext = WebGLRenderingContext | WebGL2RenderingContext;

/**
 * Load a shader from a source string
 *
 * @returns The compiled shader, or `null` when the WebGL context is lost.
 */
export function loadShader({ gl, type, source }: { gl: WebGLContext; type: GLenum; source: string }): WebGLShader | null {
  // a lost context fails every shader, with no info log: not a shader error
  if (gl.isContextLost()) return null;

  const shader = gl.createShader(type);

  if (shader === null) {
    if (gl.isContextLost()) return null;
    throw new Error("Cannot create shader");
  }

  gl.shaderSource(shader, source);
  gl.compileShader(shader);

  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    // the context can be lost while compiling
    if (gl.isContextLost()) return null;

    logger.scope("loadShader").error("Shader compilation error:", gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);

    throw new Error("Cannot compile shader");
  }

  return shader;
}

/**
 * Create a set of shaders (vertex and fragment) and link them into a program
 *
 * @param gl WebGL context
 * @param vertexShaderSource Vertex shader source code
 * @param fragmentShaderSource Fragment shader source code
 *
 * @returns WebGL program, or `null` when the WebGL context is lost
 */
export function createShaderProgram({
  gl,
  vertexShaderSource,
  fragmentShaderSource,
}: {
  gl: WebGLContext;
  vertexShaderSource: string;
  fragmentShaderSource: string;
}): WebGLProgram | null {
  const vertexShader = loadShader({
    gl,
    type: gl.VERTEX_SHADER,
    source: vertexShaderSource,
  });
  if (vertexShader === null) return null;

  const fragmentShader = loadShader({ gl, type: gl.FRAGMENT_SHADER, source: fragmentShaderSource });
  if (fragmentShader === null) return null;

  const shaderProgram = gl.createProgram();

  gl.attachShader(shaderProgram, vertexShader);
  gl.attachShader(shaderProgram, fragmentShader);
  gl.linkProgram(shaderProgram);

  if (!gl.getProgramParameter(shaderProgram, gl.LINK_STATUS)) {
    // the context can be lost while linking
    if (gl.isContextLost()) return null;

    logger.scope("createShaderProgram").error("Shader program link error:", gl.getProgramInfoLog(shaderProgram));

    throw new Error("Cannot link shader program");
  }

  return shaderProgram;
}

/**
 * null-free version of getUniformLocation
 */
export function getUniformLocation(gl: WebGLRenderingContext | WebGL2RenderingContext, program: WebGLProgram, name: string): WebGLUniformLocation {
  const location = gl.getUniformLocation(program, name);

  if (location === null) {
    throw new Error(`Cannot get uniform location for ${name}`);
  }

  return location;
}

export type Object3D<Attribute extends string, Uniform extends string> = {
  shaderProgram: WebGLProgram;
  programInfo: {
    attributesLocations: Record<Attribute, number>;
    uniformsLocations: Record<Uniform, WebGLUniformLocation>;
  };
  positionBuffer: WebGLBuffer;
  indexBuffer?: WebGLBuffer;
  indexBufferLength?: number;
};

/**
 * Creates the shader program and buffers of a mesh.
 *
 * @returns The mesh, or `null` when the WebGL context is lost. The caller should skip
 * drawing and set the mesh up again when its layer is added to the restored context.
 */
export function createObject3D<Attribute extends string, Uniform extends string>({
  gl,
  vertexShaderSource,
  fragmentShaderSource,
  attributesKeys,
  uniformsKeys,
  vertices,
  indices,
}: {
  gl: WebGLContext;
  vertexShaderSource: string;
  fragmentShaderSource: string;
  attributesKeys: readonly Attribute[];
  uniformsKeys: readonly Uniform[];
  vertices: Array<number>;
  indices?: Array<number>;
}): Object3D<Attribute, Uniform> | null {
  const shaderProgram = createShaderProgram({ gl, vertexShaderSource, fragmentShaderSource });
  if (shaderProgram === null) return null;

  const attributesLocations = attributesKeys.reduce<Record<string, number>>((acc, key) => {
    acc[key] = gl.getAttribLocation(shaderProgram, `a_${key}`);

    return acc;
  }, {});

  const uniformsLocations = uniformsKeys.reduce<Record<string, WebGLUniformLocation>>((acc, key) => {
    acc[key] = getUniformLocation(gl, shaderProgram, `u_${key}`);

    return acc;
  }, {});

  const positionBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);

  let indexBuffer: WebGLBuffer | undefined;
  let indexBufferLength: number | undefined;

  if (indices !== undefined) {
    indexBuffer = gl.createBuffer();
    indexBufferLength = indices.length;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);
  }

  return {
    shaderProgram,
    programInfo: {
      attributesLocations,
      uniformsLocations,
    },
    positionBuffer,
    indexBuffer,
    indexBufferLength,
  };
}

export type Vec4 = [number, number, number, number];

export function parseColorStringToVec4(color?: string): Vec4 {
  if (!color) {
    return [1, 1, 1, 0];
  }

  if (color === "transparent") {
    return [1, 1, 1, 0];
  }

  try {
    const parsedColor = colorToRgbOrHex(color);

    const isHexColor = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})?$/i.exec(parsedColor);
    // if the color is a hex color eg #ff00ff or #ff00ff00
    if (isHexColor?.length) {
      const hasAlphaChannel = Boolean(isHexColor[4]);

      return [...colorConvert.hex.rgb(parsedColor).map((c) => c / 255), hasAlphaChannel ? parseInt(isHexColor[4], 16) / 255 : 1.0] as Vec4;
    }

    // extracts the numbers from an RGB(A) or HSL(A) color string
    const colorAsArray = parsedColor.match(/(\d\.\d(\d+)?|\d{3}|\d{2}|\d{1})/gi) ?? ["0", "0", "0"];
    // If the color is an RGB(A) color eg rgb(255, 0, 255) or rgba(255, 0, 255, 0.5)
    if (parsedColor.includes("rgb")) {
      const hasAlphaChannel = parsedColor.includes("rgba");
      const rgbArray = [
        ...colorAsArray.map((c) => parseFloat(c)).map((c, i) => (i < 3 ? c / 255 : c)), // because alpha is in the range 0 - 1, not 0 - 255
      ];

      if (!hasAlphaChannel) {
        rgbArray.push(1.0);
      }

      return rgbArray as Vec4;
    }
  } catch (e) {}

  // Because we are not supporting HWB, HSV or CMYK at the moment.
  logger.scope("parseColorStringToVec4").once().warn(`Color ${color} is either not a valid color or its type is not supported, defaulting to black`);
  return [0, 0, 0, 1.0];
}

export function degreesToRadians(degrees: number) {
  return (degrees * Math.PI) / 180;
}

// to avoid recreating the ctx each time
let ctx: CanvasRenderingContext2D | null;

function colorToRgbOrHex(color: string): string {
  // because canvas 2D context automagically converts
  // any valid css color to a hex string
  // or an RGBA string
  ctx = ctx ?? document.createElement("canvas").getContext("2d");

  if (!ctx) {
    return "#000000";
  }

  ctx.fillStyle = color;

  return ctx.fillStyle;
}
