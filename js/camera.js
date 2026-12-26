// Reads the middle of the AR camera picture, to find the edge that the aiming dot is on.
// The picture stays on the phone and is not stored. Browsers without WebXR camera access simply find no edges.
import { findEdge } from './edges.js';
import { cross, dot } from './math.js';

const SIZE = 96; // pixels of the picture that is examined
const PART = 0.45; // of the screen's width that it covers
const REST = 100; // least milliseconds between two pictures
const SHARE = 4; // rests this many times as long as a picture takes, to keep the view smooth
const HOLD = 300; // milliseconds that an edge is kept when a picture misses it
const NOT_UPRIGHT = 0.25; // edges that could be upright, such as the corner of a room, are left out

/** The WebXR feature this needs. It is optional. */
export const CAMERA_FEATURE = 'camera-access';

const CORNERS = `
  attribute vec2 corner;
  uniform vec2 centre, reach;
  varying vec2 spot;
  void main() {
    spot = centre + corner * reach;
    gl_Position = vec4(corner, 0, 1);
  }`;
// Nine samples for each pixel, because the camera has several pixels for each one here.
const GREY = `
  precision mediump float;
  uniform sampler2D picture;
  uniform vec2 pixel;
  varying vec2 spot;
  void main() {
    vec3 sum = vec3(0);
    for (int i = -1; i <= 1; i++)
      for (int j = -1; j <= 1; j++) sum += texture2D(picture, spot + vec2(i, j) * pixel / 3.0).rgb;
    gl_FragColor = vec4(vec3(dot(sum / 9.0, vec3(0.299, 0.587, 0.114))), 1);
  }`;

function createProgram(gl) {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, CORNERS],
    [gl.FRAGMENT_SHADER, GREY],
  ]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  return program;
}

/** Copies the middle of a camera picture into a small grey one. Its first row is the lowest. */
function createCopier(gl) {
  const program = createProgram(gl);
  const corners = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, corners);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const small = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, small);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, SIZE, SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  const buffer = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, small, 0);
  const colours = new Uint8Array(SIZE * SIZE * 4);
  const grey = new Uint8Array(SIZE * SIZE);
  const place = (name) => gl.getUniformLocation(program, name);
  const [centreAt, reachAt, pixelAt] = ['centre', 'reach', 'pixel'].map(place);
  const cornerAt = gl.getAttribLocation(program, 'corner');

  return (picture, centre, reach) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
    gl.viewport(0, 0, SIZE, SIZE);
    gl.useProgram(program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, picture);
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
    for (const size of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, size, gl.LINEAR);
    gl.uniform2fv(centreAt, centre);
    gl.uniform2fv(reachAt, reach);
    gl.uniform2fv(
      pixelAt,
      reach.map((v) => (2 * v) / SIZE),
    );
    gl.bindBuffer(gl.ARRAY_BUFFER, corners);
    gl.enableVertexAttribArray(cornerAt);
    gl.vertexAttribPointer(cornerAt, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.readPixels(0, 0, SIZE, SIZE, gl.RGBA, gl.UNSIGNED_BYTE, colours);
    gl.bindTexture(gl.TEXTURE_2D, null);
    for (let i = 0; i < grey.length; i++) grey[i] = colours[i * 4];
    return grey;
  };
}

/**
 * Creates the reader for a WebXR session. It takes the current `XRView` and returns the edge under the dot as
 * two directions from the camera toward two spots on it, or null.
 */
export function createEdgeReader(xr, gl) {
  let binding = null;
  let copy = null;
  let next = -Infinity; // when the next picture may be read
  let last = { time: -Infinity, edge: null }; // the last edge found

  const read = (view) => {
    const picture = binding.getCameraImage(view.camera);
    if (!picture) return null;
    const p = view.projectionMatrix;
    const m = view.transform.matrix;
    const { width, height } = view.camera;
    const centre = [-p[8], -p[9]]; // where the camera points, on a screen that goes from -1 to 1
    const reach = [PART, (PART * width) / height];
    const grey = copy(
      picture,
      centre.map((v) => (v + 1) / 2),
      reach.map((v) => v / 2),
    );

    const direction = (x, y) => {
      const eye = [((x * 2) / SIZE) * (reach[0] / p[0]), ((y * 2) / SIZE) * (reach[1] / p[5]), -1];
      const world = [0, 1, 2].map((i) => m[i] * eye[0] + m[4 + i] * eye[1] + m[8 + i] * eye[2]);
      const length = Math.hypot(...world);
      return world.map((v) => v / length);
    };
    const ends = ({ x, y, dx, dy }) =>
      [-1, 1].map((side) => direction(x + (side * dx * SIZE) / 4, y + (side * dy * SIZE) / 4));
    // An upright edge and the camera are in one upright plane.
    const notUpright = (line) => {
      const across = cross(...ends(line));
      return Math.abs(across[1]) / Math.sqrt(dot(across, across)) > NOT_UPRIGHT;
    };
    const line = findEdge(grey, SIZE, notUpright);
    return line && ends(line);
  };

  return (view) => {
    if (!view?.camera || !globalThis.XRWebGLBinding) return null;
    const time = performance.now();
    if (time >= next) {
      try {
        binding ??= new XRWebGLBinding(xr, gl);
        copy ??= createCopier(gl);
        const edge = read(view);
        if (edge) last = { time, edge };
        next = time + Math.max(REST, SHARE * (performance.now() - time));
      } catch (error) {
        console.warn('Edges cannot be found on this phone', error);
        next = Infinity;
      }
    }
    return time - last.time < HOLD ? last.edge : null;
  };
}
