import type { Size } from "./pad/view"

export type Painter = {
  /** Draws it, and closes it when it is not needed any more. */
  paint: (picture: VideoFrame | ImageBitmap) => void
  /** The picture is this wide on the page: the canvas gets no more px than that needs. Until it is told, all there are. */
  fit: (width: number) => void
  /** What it has drawn last, as a JPEG. */
  copy: () => Promise<Blob | undefined>
  close: () => void
}

const lasts = new WeakMap<HTMLCanvasElement, VideoFrame | ImageBitmap>()
/** What a painter has drawn last on this canvas: it cannot be read from there, WebGL keeps nothing after a frame. */
export const lastOn = (canvas: HTMLCanvasElement) => lasts.get(canvas)

const CORNERS = `#version 300 es
out vec2 at;
void main() {
  at = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  gl_Position = vec4(at * vec2(2, -2) + vec2(-1, 1), 0, 1);
}`
/**
 * One look at the picture is the middle of four px of it. On a smaller canvas each px takes as many as it covers, or
 * thin lines would be left out. With less precision it misses px of a screen that is wider than 2048.
 */
const COLOR = `#version 300 es
precision highp float;
uniform sampler2D picture;
in vec2 at;
out vec4 color;
void main() {
  vec2 covers = abs(vec2(dFdx(at.x), dFdy(at.y)));
  ivec2 looks = max(ivec2(1), ivec2(ceil(covers * vec2(textureSize(picture, 0)) / 2.0 - 0.01)));
  vec3 sum = vec3(0);
  for (int y = 0; y < looks.y; y++)
    for (int x = 0; x < looks.x; x++)
      sum += textureLod(picture, at + covers * ((vec2(x, y) + 0.5) / vec2(looks) - 0.5), 0.0).rgb;
  color = vec4(sum / float(looks.x * looks.y), 1);
}`

/** What draws the texture that is bound on all of the canvas. */
function prepare(gl: WebGL2RenderingContext) {
  const program = gl.createProgram()
  for (const [type, source] of [
    [gl.VERTEX_SHADER, CORNERS],
    [gl.FRAGMENT_SHADER, COLOR],
  ] as const) {
    const shader = gl.createShader(type)
    if (!shader) continue
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  gl.useProgram(program)
  const texture = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  return () => {
    gl.deleteProgram(program)
    gl.deleteTexture(texture)
  }
}

export const sizeOf = (picture: VideoFrame | ImageBitmap): Size =>
  "displayWidth" in picture ? { width: picture.displayWidth, height: picture.displayHeight } : picture

/** The canvas has so many times the px it is shown in: the browser draws it between them, and text would blur. */
const SPARE = 1.75
/** A canvas that is hardly smaller than the picture saves nothing. */
const WORTH = 0.8
/** It gets smaller only when its place has kept its size for so long. */
const SETTLE_MS = 300

/** A phone takes the context from a page that is not seen, and gives it back only to one that says this. */
const wantsBack = (lost: Event) => lost.preventDefault()

/** The canvases of closed painters. */
const closed = new WeakSet<HTMLCanvasElement>()
/** By then a page that was left has slid away, and its canvas with it. */
const LEFT_MS = 1000
/** Else a browser gives back what it holds only much later, and takes WebGL from others when there are too many. */
function free(canvas: HTMLCanvasElement) {
  if (canvas.isConnected || !closed.delete(canvas)) return
  canvas.getContext("webgl2")?.getExtension("WEBGL_lose_context")?.loseContext()
  canvas.width = canvas.height = 0
}

/**
 * Draws the pictures of a screen on a canvas, which gets their size, or what is seen of it. With WebGL and not
 * `drawImage`: Safari turns all of a picture into another form for that, which holds up everything else on a phone, the
 * pointer too, each time.
 */
export function painterOn(canvas: HTMLCanvasElement): Painter {
  closed.delete(canvas)
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false })
  let last: VideoFrame | ImageBitmap | undefined
  let forget = gl ? prepare(gl) : undefined
  /** How wide it is on the page, and for which width the canvas is large enough. */
  let shown = Infinity
  let enough = Infinity
  let settling: ReturnType<typeof setTimeout> | undefined

  /** Whether that has emptied the canvas. */
  const resize = (picture: VideoFrame | ImageBitmap) => {
    const all = sizeOf(picture)
    const part = (enough * devicePixelRatio * SPARE) / all.width
    const by = gl && part < WORTH ? part : 1
    const [width, height] = [Math.ceil(all.width * by), Math.ceil(all.height * by)]
    if (canvas.width === width && canvas.height === height) return false
    Object.assign(canvas, { width, height })
    return true
  }
  const draw = () => {
    if (!last) return
    if (!gl) return canvas.getContext("2d", { alpha: false })?.drawImage(last, 0, 0)
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }
  const load = () => {
    if (last) gl?.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, last)
  }
  // The picture is still loaded: at once, so that the canvas is never seen empty.
  const refit = () => {
    if (last && resize(last)) draw()
  }
  // A screen on which nothing changes sends no other picture.
  const restored = () => {
    forget = gl ? prepare(gl) : undefined
    load()
    draw()
  }
  // The window has gone to a screen with more px, or fewer.
  const density = matchMedia("(min-resolution: 1.5dppx)")
  density.addEventListener("change", refit)
  canvas.addEventListener("webglcontextlost", wantsBack)
  canvas.addEventListener("webglcontextrestored", restored)
  return {
    paint: (picture) => {
      resize(picture)
      last?.close()
      last = picture
      lasts.set(canvas, picture)
      load()
      draw()
    },
    fit: (width) => {
      if (width === shown) return
      shown = width
      clearTimeout(settling)
      if (!last) return void (enough = width)
      // All of it at once, and not a bit more at each step of the fingers.
      if (width > enough) {
        enough = Infinity
        refit()
      }
      settling = setTimeout(() => {
        enough = shown
        refit()
      }, SETTLE_MS)
    },
    copy: async () => {
      if (!last) return undefined
      // Not from the canvas itself: WebGL keeps nothing there after a frame.
      const { width, height } = sizeOf(last)
      const copy = new OffscreenCanvas(width, height)
      copy.getContext("2d")?.drawImage(last, 0, 0)
      return await copy.convertToBlob({ type: "image/jpeg", quality: 0.9 })
    },
    close: () => {
      canvas.removeEventListener("webglcontextrestored", restored)
      density.removeEventListener("change", refit)
      clearTimeout(settling)
      last?.close()
      last = undefined
      lasts.delete(canvas)
      forget?.()
      closed.add(canvas)
      setTimeout(free, LEFT_MS, canvas)
    },
  }
}
