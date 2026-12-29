/* Desenha o planeta realista num canvas WebGL2 próprio. */
import type { PlanetResult } from "../../../world/planet/job";
import { hash } from "../../../world/planet/noise";
import { planetCamera, planetDir } from "./camera";
import { FRAGMENT, VERTEX } from "./shader";

export interface PlanetView {
  lon: number;
  lat: number;
  /** Raio do globo em pixels do canvas. */
  radius: number;
  /** Longitude e latitude do Sol. */
  sun: { lon: number; lat: number };
  /** 0 (sem nuvens) a 1. */
  clouds: number;
  cloudTurn: number;
  rivers: boolean;
  grid: boolean;
  /** Cidades (ver `townData`), desenhadas no relevo. */
  towns?: Float32Array;
  /** 0 a 1: ver `patchAlpha`. */
  townFade?: number;
}

export interface PlanetRenderer {
  /** Há um planeta carregado e o contexto está de pé. */
  readonly ready: boolean;
  setPlanet(result: PlanetResult): void;
  /** Linhas do mapa num canvas em latitude e longitude. */
  setOverlay(overlay: HTMLCanvasElement): void;
  draw(view: PlanetView): void;
  clear(): void;
}

const UNIT = { height: 0, water: 1, climate: 2, clouds: 3, lights: 4, noise: 5, over: 6 } as const;
const NOISE = 128;

let supported: boolean | undefined;

/** Há como desenhar o planeta? (sem WebGL2 não adianta nem calculá-lo) */
export function planetSupported(): boolean {
  if (supported === undefined) {
    const gl = document.createElement("canvas").getContext("webgl2");
    // sem textura de números reais não há como reduzir a altura (e de longe chiaria)
    supported =
      !!gl &&
      !!(
        gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float")
      );
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  }
  return supported;
}

/** Programa de um shader do planeta, com o ruído e as texturas dele. */
export function createPlanetProgram(canvas: HTMLCanvasElement, fragment: string) {
  const gl = canvas.getContext("webgl2", {
    antialias: false,
    preserveDrawingBuffer: false,
    alpha: true,
  });
  if (!gl) return null;
  // as extensões valem por contexto: `planetSupported` já viu que existem
  gl.getExtension("EXT_color_buffer_float");
  gl.getExtension("EXT_color_buffer_half_float");
  const shader = (type: number, source: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
      throw new Error(gl.getShaderInfoLog(s) ?? "shader");
    return s;
  };
  const program = gl.createProgram()!;
  try {
    gl.attachShader(program, shader(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, shader(gl.FRAGMENT_SHADER, fragment));
  } catch (e) {
    console.warn("planeta:", e);
    return null;
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const a = gl.getAttribLocation(program, "a");
  gl.enableVertexAttribArray(a);
  gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  const u = (name: string) => gl.getUniformLocation(program, name);
  for (const [name, unit] of Object.entries(UNIT)) gl.uniform1i(u(`t_${name}`), unit);
  // ruído para o detalhe de perto
  const bytes = new Uint8Array(NOISE ** 3);
  for (let i = 0; i < bytes.length; i++) bytes[i] = hash(i, 5, 11) * 256;
  gl.activeTexture(gl.TEXTURE0 + UNIT.noise);
  gl.bindTexture(gl.TEXTURE_3D, gl.createTexture());
  gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, NOISE, NOISE, NOISE, 0, gl.RED, gl.UNSIGNED_BYTE, bytes);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R])
    gl.texParameteri(gl.TEXTURE_3D, axis, gl.REPEAT);

  const cubes = new Map<number, WebGLTexture>();
  const cube = (
    unit: number,
    n: number,
    format: [number, number, number],
    data: ArrayBufferView,
    channels: number,
    mips: boolean,
  ) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    const old = cubes.get(unit);
    if (old) gl.deleteTexture(old);
    const tex = gl.createTexture()!;
    cubes.set(unit, tex);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, tex);
    const array = data as Float32Array | Uint8Array;
    const face = n * n * channels;
    for (let f = 0; f < 6; f++)
      gl.texImage2D(
        gl.TEXTURE_CUBE_MAP_POSITIVE_X + f,
        0,
        format[0],
        n,
        n,
        0,
        format[1],
        format[2],
        array.subarray(f * face, (f + 1) * face),
      );
    if (mips) gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
    gl.texParameteri(
      gl.TEXTURE_CUBE_MAP,
      gl.TEXTURE_MIN_FILTER,
      mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR,
    );
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  };

  /** Troca o relevo, o clima, as nuvens e as luzes. */
  const load = ({ textures: t, height, lights }: PlanetResult) => {
    cube(UNIT.height, t.n, [gl.R16F, gl.RED, gl.FLOAT], height, 1, true);
    cube(UNIT.water, t.n, [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], t.water, 4, true);
    cube(UNIT.climate, t.climateN, [gl.RGBA16F, gl.RGBA, gl.FLOAT], t.climate, 4, false);
    cube(UNIT.clouds, t.cloudN, [gl.RG8, gl.RG, gl.UNSIGNED_BYTE], t.clouds, 2, true);
    cube(UNIT.lights, t.n, [gl.R8, gl.RED, gl.UNSIGNED_BYTE], lights, 1, true);
  };
  const towns = { at: u("towns"), count: u("n_towns"), fade: u("k_towns") };
  const setTowns = (data?: Float32Array, fade = 1) => {
    gl.uniform1f(towns.fade, fade);
    if (data?.length) gl.uniform4fv(towns.at, data);
    gl.uniform1i(towns.count, (data?.length ?? 0) / 4);
  };
  return { gl, u, load, setTowns };
}

export function createPlanetRenderer(
  canvas: HTMLCanvasElement,
  onLost: () => void,
): PlanetRenderer | null {
  const made = createPlanetProgram(canvas, FRAGMENT);
  if (!made) return null;
  const { gl, u, load, setTowns } = made;
  const loc = {
    size: u("size"),
    radius: u("radius"),
    f: u("cam_f"),
    r: u("cam_r"),
    u: u("cam_u"),
    sun: u("sun"),
    turn: u("cloud_rot"),
    clouds: u("k_clouds"),
    rivers: u("k_rivers"),
    grid: u("k_grid"),
  };

  // linhas do mapa: começa transparente
  gl.activeTexture(gl.TEXTURE0 + UNIT.over);
  const over = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, over);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  let loaded = false;
  let lost = false;
  canvas.addEventListener("webglcontextlost", () => {
    lost = true;
    onLost();
  });

  return {
    get ready() {
      return loaded && !lost;
    },
    setPlanet(result) {
      load(result);
      loaded = true;
    },
    setOverlay(canvas2d) {
      gl.activeTexture(gl.TEXTURE0 + UNIT.over);
      gl.bindTexture(gl.TEXTURE_2D, over);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas2d);
    },
    draw(v) {
      const c = planetCamera(v.lon, v.lat);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(loc.size, canvas.width, canvas.height);
      gl.uniform1f(loc.radius, v.radius);
      gl.uniform3fv(loc.f, c.f);
      gl.uniform3fv(loc.r, c.r);
      gl.uniform3fv(loc.u, c.u);
      gl.uniform3fv(loc.sun, planetDir(v.sun.lon, v.sun.lat));
      gl.uniform1f(loc.turn, v.cloudTurn);
      gl.uniform1f(loc.clouds, v.clouds);
      gl.uniform1f(loc.rivers, v.rivers ? 1 : 0);
      gl.uniform1f(loc.grid, v.grid ? 1 : 0);
      setTowns(v.towns, v.townFade);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    clear() {
      loaded = false;
    },
  };
}
