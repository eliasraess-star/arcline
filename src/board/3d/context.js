/** Gets a WebGL context and finds out what draws it. */

/** Errors with this code mean: there is no 3D here, take the flat board. */
export function noWebGL(cause) {
  const error = new Error('This browser cannot draw in 3D', { cause });
  error.code = 'webgl';
  return error;
}

const OPTIONS = { alpha: true, stencil: false, powerPreference: 'high-performance' };
function open(antialias) {
  const canvas = document.createElement('canvas');
  const options = { ...OPTIONS, antialias };
  const gl = canvas.getContext('webgl2', options) || canvas.getContext('webgl', options);
  return gl && !gl.isContextLost() ? { canvas, gl } : null;
}
export const release = (gl) => {
  const extension = gl.getExtension('WEBGL_lose_context');
  if (extension) extension.loseContext();
};

/** Firefox says it straight away, the others only on request. */
function rendererName(gl) {
  const name = String(gl.getParameter(gl.RENDERER));
  if (!/^webkit webgl$/i.test(name)) return name;
  const extension = gl.getExtension('WEBGL_debug_renderer_info');
  return extension ? String(gl.getParameter(extension.UNMASKED_RENDERER_WEBGL)) : '';
}

/**
 * @param {(renderer: string) => boolean} smooth whether to smooth edges on this device
 * @returns {{canvas: HTMLCanvasElement, gl: WebGLRenderingContext, renderer: string}}
 */
export function openContext(smooth) {
  const context = open(true);
  if (!context) throw noWebGL();
  const renderer = rendererName(context.gl);
  if (smooth(renderer)) return { ...context, renderer };
  // Smoothing can only be chosen at the beginning, so begin again without it
  const plain = open(false);
  if (!plain) return { ...context, renderer };
  release(context.gl);
  return { ...plain, renderer };
}
