import { afterEach, describe, expect, it, vi } from "vitest";
import { createObject3D, type WebGLContext } from "../src/utils/webgl-utils";

// A lost WebGL context fails every shader compile, with a null info log. The SDK's custom layers
// threw "Cannot compile shader" on it, though the shaders are valid (RD-2528).

/**
 * A WebGL context that compiles and links what it is given, unless it is lost: already, or while compiling.
 * `invalidShader` fails the compile on a live context, as a shader with an error does.
 */
function createGL({ lost = false, loseWhileCompiling = false, invalidShader = false } = {}) {
  let contextLost = lost;

  const gl = {
    VERTEX_SHADER: "VERTEX_SHADER",
    FRAGMENT_SHADER: "FRAGMENT_SHADER",
    COMPILE_STATUS: "COMPILE_STATUS",
    LINK_STATUS: "LINK_STATUS",
    ARRAY_BUFFER: "ARRAY_BUFFER",
    ELEMENT_ARRAY_BUFFER: "ELEMENT_ARRAY_BUFFER",
    STATIC_DRAW: "STATIC_DRAW",
    isContextLost: () => contextLost,
    createShader: vi.fn(() => (contextLost ? null : {})),
    shaderSource: vi.fn(),
    compileShader: vi.fn(() => {
      if (loseWhileCompiling) contextLost = true;
    }),
    getShaderParameter: vi.fn(() => !contextLost && !invalidShader),
    getShaderInfoLog: vi.fn(() => (contextLost ? null : "ERROR: 0:1: syntax error")),
    deleteShader: vi.fn(),
    createProgram: vi.fn(() => ({})),
    attachShader: vi.fn(),
    linkProgram: vi.fn(),
    getProgramParameter: vi.fn(() => !contextLost),
    getProgramInfoLog: vi.fn(() => null),
    getAttribLocation: vi.fn(() => 0),
    getUniformLocation: vi.fn(() => ({})),
    createBuffer: vi.fn(() => ({})),
    bindBuffer: vi.fn(),
    bufferData: vi.fn(),
  };

  return gl;
}

function createMesh(gl: ReturnType<typeof createGL>) {
  return createObject3D({
    gl: gl as unknown as WebGLContext,
    vertexShaderSource: "void main() {}",
    fragmentShaderSource: "void main() {}",
    attributesKeys: ["position"] as const,
    uniformsKeys: ["matrix"] as const,
    vertices: [0, 0, 0],
  });
}

describe("createObject3D", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("creates the mesh on a live context", () => {
    const gl = createGL();

    const mesh = createMesh(gl);

    expect(mesh).not.toBeNull();
    expect(mesh?.programInfo.attributesLocations).toEqual({ position: 0 });
    expect(gl.createBuffer).toHaveBeenCalled();
  });

  it("returns null without compiling or logging when the context is lost", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const gl = createGL({ lost: true });

    expect(createMesh(gl)).toBeNull();
    expect(gl.compileShader).not.toHaveBeenCalled();
    expect(gl.createBuffer).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
  });

  it("returns null without logging when the context is lost while compiling", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const gl = createGL({ loseWhileCompiling: true });

    expect(createMesh(gl)).toBeNull();
    expect(gl.createProgram).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
  });

  it("still throws for a shader that does not compile on a live context", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const gl = createGL({ invalidShader: true });

    expect(() => createMesh(gl)).toThrow("Cannot compile shader");
    expect(error).toHaveBeenCalledWith("[MapTiler][ERROR][webgl-utils][loadShader]: Shader compilation error:", "ERROR: 0:1: syntax error");
  });
});
