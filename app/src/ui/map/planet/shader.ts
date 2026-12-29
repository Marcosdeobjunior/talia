/*
 * O planeta visto de satélite (o mesmo desenho do gerador Cormar): relevo
 * sombreado, água com profundidade e reflexo do Sol, atmosfera, nuvens com
 * sombra, luzes das cidades e estrelas. Lê as texturas de `world/planet/`.
 */
export const VERTEX = `#version 300 es
in vec2 a;
void main() { gl_Position = vec4(a, 0.0, 1.0); }
`;

export const FRAGMENT = `#version 300 es
precision highp float;
precision highp int;

uniform highp samplerCube t_height, t_water, t_climate, t_clouds, t_lights;
uniform highp sampler3D t_noise;
uniform sampler2D t_over;      // linhas do mapa (fronteiras, estradas…), em latitude e longitude
uniform vec2 size;             // pixels do canvas
uniform float radius;          // raio do globo em pixels
uniform vec3 cam_f, cam_r, cam_u, sun;
uniform float cloud_rot, k_rivers, k_grid, k_clouds;
uniform vec4 towns[160];       // cidades: xyz, a direção; w, o raio (radianos)
uniform int n_towns;
out vec4 outColor;

const float PI = 3.14159265;
const float TEXEL = 0.000767;
const float ATM = 1.034;
const float HR = 0.0052;
const float HM = 0.0022;
const vec3 BR = vec3(0.046, 0.108, 0.265) * 0.62 / 0.0052;
const float BM = 0.020 / 0.0022;

vec3 S(float r, float g, float b) { return pow(vec3(r, g, b) / 255.0, vec3(2.2)); }
vec3 to_linear(vec3 c) { return pow(max(c, vec3(0.0)), vec3(2.2)); }
vec3 to_srgb(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

uvec3 pcg3(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v;
}
vec3 hash3(ivec3 p) { return vec3(pcg3(uvec3(p + 100000))) * (1.0 / 4294967295.0); }

// ruído de valor [-1, 1] lido de um volume periódico de 128 células
float vnoise(vec3 p) {
  vec3 fl = floor(p), f = p - fl;
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return textureLod(t_noise, (fl + f + 0.5) / 128.0, 0.0).x * 2.0 - 1.0;
}
// soma que descarta oitavas menores que um pixel
float fbm_lod(vec3 p, float freq, int oct, float foot) {
  float s = 0.0, a = 0.5;
  for (int k = 0; k < oct; k++) {
    float fade = 1.0 - smoothstep(0.25, 0.6, freq * foot);
    if (fade <= 0.0) break;
    s += a * fade * vnoise(p * freq + float(k) * 19.7);
    freq *= 2.07; a *= 0.55;
  }
  return s;
}

struct Surf {
  vec3 albedo;
  vec3 slope;   // xy: inclinação (leste, norte) já exagerada
  float water;
  float ice;
  float river;
  float town;   // quanto de área construída (0 a 1)
};

// Área construída em p: manchas de borda irregular em volta de cada cidade, que
// de longe não ficam menores que alguns pixels.
float urban(vec3 p, float foot, out vec3 tone) {
  float u = 0.0;
  tone = vec3(0.0);
  for (int i = 0; i < n_towns; i++) {
    float R = towns[i].w * max(1.0, foot * 5600.0);
    vec3 d = p - towns[i].xyz;
    float l = length(d);
    if (l > R * 1.8) continue;
    vec3 q = d / R;
    vec3 o = vec3(float(i) * 7.13);
    float edge = l / R + 0.75 * vnoise(q * 2.3 + o) + 0.35 * vnoise(q * 5.1 + o);
    float v = 1.0 - smoothstep(0.45, 1.1, edge);
    if (v > u) {
      u = v;
      // telhados miúdos, como numa foto
      float block = vnoise(q * 7.0 + o), roof = vnoise(q * 13.0 + o + 5.0);
      tone = mix(S(112.0, 106.0, 96.0), S(158.0, 150.0, 138.0), clamp(block + 0.5, 0.0, 1.0));
      tone = mix(tone, S(132.0, 86.0, 66.0), smoothstep(0.08, 0.4, roof) * 0.75);
      // quarteirões e ruas, quando cabem na tela (de muito perto, as casas os substituem)
      vec3 c0 = towns[i].xyz;
      vec3 east = normalize(vec3(c0.z, 0.0, -c0.x) + vec3(1e-6, 0.0, 0.0)), north = cross(c0, east);
      float a = float(i) * 2.4 + 0.5 * vnoise(q * 1.7 + o);
      vec2 g = mat2(cos(a), -sin(a), sin(a), cos(a)) * vec2(dot(q, east), dot(q, north)) * 8.0;
      float cell = R / 8.0 / foot; // lado do quarteirão em pixels
      float seen = smoothstep(3.0, 7.0, cell) * (1.0 - smoothstep(60.0, 130.0, cell));
      if (seen > 0.0) {
        tone *= 1.0 + seen * 0.5 * (hash3(ivec3(ivec2(floor(g)), i)).x - 0.5);
        vec2 edge2 = abs(fract(g) - 0.5);
        float street = smoothstep(0.5 - max(0.1, 1.2 / cell), 0.5, max(edge2.x, edge2.y));
        tone = mix(tone, S(180.0, 170.0, 148.0), street * seen * 0.8);
      }
    }
  }
  return u;
}

// evapotranspiração potencial, mm/ano
float pet(float T) { return max(28.0 * (T + 8.0) + 0.55 * T * abs(T), 120.0); }

vec3 land_color(float T, float P, float h, float steep, float n1, float n2) {
  float ai = P / pet(T);
  ai *= 1.0 + 0.35 * n1;
  // desertos: areia clara, dunas avermelhadas e planícies de pedra
  vec3 sand = mix(S(214.0, 184.0, 136.0), S(190.0, 134.0, 88.0), smoothstep(-0.35, 0.55, n1 + 0.25 * n2));
  sand = mix(sand, S(152.0, 126.0, 98.0), smoothstep(0.0, 0.6, n2 - n1) * 0.45);
  sand = mix(S(150.0, 132.0, 108.0), sand, smoothstep(6.0, 20.0, T));
  vec3 steppe = mix(S(140.0, 128.0, 88.0), S(158.0, 136.0, 88.0), smoothstep(10.0, 24.0, T));
  vec3 grass = mix(S(98.0, 104.0, 60.0), S(122.0, 116.0, 62.0), smoothstep(12.0, 25.0, T));
  vec3 forest = mix(S(46.0, 58.0, 38.0), S(56.0, 72.0, 36.0), smoothstep(2.0, 13.0, T));
  forest = mix(forest, S(36.0, 62.0, 26.0), smoothstep(17.0, 25.0, T));
  forest *= 1.0 + 0.22 * n2;
  vec3 c = mix(sand, steppe, smoothstep(0.14, 0.34, ai));
  c = mix(c, grass, smoothstep(0.32, 0.62, ai));
  c = mix(c, forest, smoothstep(0.52, 1.0, ai + 0.18 * n2));
  vec3 tundra = mix(S(112.0, 104.0, 84.0), S(92.0, 92.0, 66.0), smoothstep(-0.3, 0.3, n1));
  c = mix(c, tundra, smoothstep(3.5, -2.5, T + 1.5 * n1));
  vec3 rock = mix(S(122.0, 112.0, 100.0), S(98.0, 90.0, 84.0), smoothstep(-0.3, 0.4, n2));
  c = mix(c, rock, clamp(smoothstep(0.35, 1.1, steep) * 0.55 + smoothstep(2.4, 4.4, h) * 0.6, 0.0, 0.85));
  return c * (1.0 + 0.10 * n1);
}

float line_aa(float v, float t, float g) { return clamp((v - t) / g + 0.5, 0.0, 1.0); }

Surf surface(vec3 p, float foot) {
  Surf s;
  float lat = asin(clamp(p.y, -1.0, 1.0));
  vec3 e = normalize(vec3(p.z, 0.0, -p.x) + vec3(1e-6, 0.0, 0.0));
  vec3 n = cross(p, e);
  vec3 p0 = p;
  float close = 1.0 - smoothstep(0.35, 1.1, foot / TEXEL);
  if (close > 0.0) { // litoral e rios ganham irregularidade abaixo do texel
    float w1 = fbm_lod(p, 900.0, 4, foot), w2 = fbm_lod(p + 7.7, 900.0, 4, foot);
    p = normalize(p + (e * w1 + n * w2) * 0.0010 * close);
  }
  float d = max(foot, TEXEL * 0.85);
  float lod = max(log2(foot / TEXEL), 0.0);
  float h = textureLod(t_height, p, lod).x;
  float hE = textureLod(t_height, p + e * d, lod).x, hW = textureLod(t_height, p - e * d, lod).x;
  float hN = textureLod(t_height, p + n * d, lod).x, hS = textureLod(t_height, p - n * d, lod).x;
  vec4 wt = textureLod(t_water, p, lod);
  bool sea = h <= 0.0;
  // linha de costa em pixels
  float cg = length(vec2(hE - hW, hN - hS)) / (2.0 * d);
  float coast_px = abs(h) / max(cg * foot, 1e-6);
  if (sea) { hE = min(hE, 0.0); hW = min(hW, 0.0); hN = min(hN, 0.0); hS = min(hS, 0.0); }
  else { hE = max(hE, 0.0); hW = max(hW, 0.0); hN = max(hN, 0.0); hS = max(hS, 0.0); }
  vec2 g = vec2(hE - hW, hN - hS) / (2.0 * d) / 6371.0;
  float ex = 11.0 * pow(max(d / TEXEL, 1.0), 0.92);
  float relief = clamp(length(g) * 16.0, 0.0, 1.0);
  if (close > 0.0 && !sea) {
    float q = max(foot * 1.5, 0.00008);
    float a0 = fbm_lod(p0, 1500.0, 5, foot);
    g += vec2(fbm_lod(p0 + e * q, 1500.0, 5, foot) - a0, fbm_lod(p0 + n * q, 1500.0, 5, foot) - a0) / q * 0.000035 * (0.12 + relief) * close;
  }
  g *= sea ? ex * 0.42 : ex;
  float conc = ((hE + hW + hN + hS) * 0.25 - h) / d / 6371.0 * ex;
  s.slope = vec3(g, sea ? conc * 0.5 : conc);

  vec4 cl = textureLod(t_climate, p, 0.0);
  float n1 = fbm_lod(p0, 26.0, 7, foot), n2 = fbm_lod(p0 + 3.3, 70.0, 6, foot);
  float T = cl.x - 6.0 * max(h, 0.0);
  float lake = sea ? 0.0 : smoothstep(0.35, 0.65, wt.z);
  s.water = sea ? 1.0 : lake;
  s.town = 0.0;
  float snow = smoothstep(-1.0, -7.5, T + 3.0 * n1 + 2.0 * n2 + min(length(g), 1.5) * 1.6);
  float seaice = smoothstep(-6.5, -10.0, cl.x + 5.0 * n1 + 1.5 * n2);

  // rios: os maiores aparecem de longe, os menores conforme a aproximação
  float gr = foot / 0.00153;
  float far = smoothstep(0.55, 2.4, gr);
  // bem de perto o leito estreita: na escala das ruas, o rio do mapa cobriria a cidade
  float street = 1.0 - smoothstep(0.000015, 0.00008, foot);
  float ra = line_aa(wt.x, mix(mix(0.62, 0.70, far), 0.92, street), max(gr * 1.1, mix(0.10, 0.02, street))) * (1.0 - far * 0.92);
  float rb = line_aa(wt.y, mix(mix(0.55, 0.42, far), 0.88, street), max(gr * 1.0, mix(0.10, 0.02, street))) * (1.0 - smoothstep(3.0, 7.0, gr) * 0.7);
  float river = sea ? 0.0 : max(ra, rb) * k_rivers * (1.0 - lake);
  s.river = river;

  if (s.water > 0.5) {
    float dep = sea ? -h : 0.05 + 0.2 * wt.z;
    vec3 deep = mix(S(9.0, 34.0, 68.0), S(12.0, 42.0, 66.0), smoothstep(0.6, 1.2, abs(lat)));
    vec3 shelf = mix(S(24.0, 92.0, 116.0), S(24.0, 66.0, 86.0), smoothstep(26.0, 10.0, cl.x));
    vec3 lagoon = mix(S(66.0, 142.0, 144.0), S(40.0, 80.0, 92.0), smoothstep(26.0, 14.0, cl.x));
    vec3 c = mix(shelf, deep, 1.0 - exp(-dep * 5.5));
    c = mix(c, lagoon, exp(-dep * 34.0) * (sea ? 0.5 : 0.12));
    c *= 1.0 + 0.10 * n1 + 0.16 * smoothstep(5.0, 2.0, dep) * (n2 + 0.3);
    if (sea) c = mix(c, S(222.0, 232.0, 238.0) * (0.86 + 0.22 * n2), seaice);
    else c = mix(c, S(226.0, 234.0, 240.0), snow * 0.9);
    s.albedo = c; s.ice = sea ? seaice : snow;
  } else {
    vec3 c = land_color(T, cl.y, h, length(g), n1, n2);
    // a vegetação acompanha os vales, sobretudo nas regiões secas
    float ai = cl.y / pet(T);
    float ripar = max(smoothstep(0.0, 0.85, wt.x) * 0.45, smoothstep(0.0, 0.8, wt.y) * 0.85) * smoothstep(0.9, 0.25, ai) * smoothstep(0.0, 8.0, T);
    c = mix(c, S(74.0, 90.0, 44.0), ripar * 0.75);
    c *= 1.0 - clamp(conc * 0.55, -0.16, 0.30);
    c = mix(c, S(26.0, 58.0, 72.0), river * 0.82);
    c = mix(c, S(238.0, 243.0, 248.0), snow);
    c = mix(c, S(206.0, 192.0, 156.0), (1.0 - smoothstep(0.2, 1.4, coast_px)) * 0.28 * (1.0 - snow) * close);
    vec3 tone;
    s.town = urban(p0, foot, tone) * (1.0 - river);
    // de longe, mais clara: senão se perde no verde
    tone = mix(tone, S(196.0, 184.0, 170.0), smoothstep(0.0004, 0.003, foot) * 0.6);
    // bem de perto as casas são desenhadas por cima: aqui fica só o chão
    c = mix(c, tone, s.town * mix(0.45, 0.92, smoothstep(0.00002, 0.0006, foot)));
    s.albedo = c; s.ice = snow;
  }
  return s;
}

float graticule(float lat, float lon, float foot, float lon_foot) {
  float st = foot > 0.0011 ? 0.2617994 : (foot > 0.0003 ? 0.0872665 : 0.0174533);
  float a = abs(fract(lat / st + 0.5) - 0.5) * st / foot;
  float b = abs(fract(lon / st + 0.5) - 0.5) * st / lon_foot;
  return 1.0 - smoothstep(0.3, 1.1, min(a, abs(lat) < 1.48 ? b : 9.0));
}

vec2 sphere(vec3 o, vec3 d, float r) {
  float b = dot(o, d), c = dot(o, o) - r * r, q = b * b - c;
  if (q < 0.0) return vec2(1.0, -1.0);
  q = sqrt(q);
  return vec2(-b - q, -b + q);
}
// profundidade óptica até o Sol (aproximação de Chapman)
float chap(float r, float mu, float H) {
  float x = r / H, c = sqrt(1.5708 * x);
  float up = c / ((c - 1.0) * abs(mu) + 1.0);
  float dens = H * exp(-(r - 1.0) / H);
  if (mu >= 0.0) return dens * up;
  float sr = r * sqrt(1.0 - mu * mu);
  return 2.0 * c * H * exp(-clamp((sr - 1.0) / H, -30.0, 80.0)) - dens * up;
}
vec3 sun_trans(vec3 q) {
  float r = max(length(q), 1.0), mu = dot(q, sun) / r;
  float sr = r * sqrt(max(1.0 - mu * mu, 0.0));
  float vis = mu < 0.0 ? smoothstep(0.996, 1.003, sr) : 1.0;
  return exp(-(BR * chap(r, mu, HR) + BM * 1.1 * chap(r, mu, HM))) * vis;
}
vec3 tonemap(vec3 c) {
  c *= 0.92;
  return clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0);
}
vec3 stars(vec3 d) {
  vec3 c = vec3(0.0);
  for (int k = 0; k < 2; k++) {
    float f = k == 0 ? 70.0 : 150.0;
    vec3 q = d * f; ivec3 id = ivec3(floor(q));
    vec3 h = hash3(id + k * 977);
    if (h.x > 0.90) {
      vec3 pos = vec3(id) + 0.25 + 0.5 * hash3(id + 313);
      float dist = length(cross(pos, d));
      float mag = pow(h.y, 7.0) * 1.4 + 0.10;
      c += mix(vec3(1.0, 0.82, 0.66), vec3(0.72, 0.84, 1.0), h.z) * mag * smoothstep(0.075, 0.0, dist);
    }
  }
  float band = dot(d, normalize(vec3(0.4, 0.75, -0.5)));
  float mw = exp(-band * band * 16.0);
  float n = vnoise(d * 4.0) * 0.5 + vnoise(d * 9.0) * 0.3 + vnoise(d * 21.0) * 0.2;
  return c + vec3(0.022, 0.024, 0.034) * mw * smoothstep(-0.35, 0.8, n);
}

vec2 clouds_at(vec3 p, float lod) {
  float c = cos(cloud_rot), s = sin(cloud_rot);
  return textureLod(t_clouds, vec3(p.x * c - p.z * s, p.y, p.x * s + p.z * c), lod).xy;
}

void main() {
  vec2 px = gl_FragCoord.xy - size * 0.5;
  vec3 rd = -cam_f;
  vec3 ro = cam_f * 4.0 + (cam_r * px.x + cam_u * px.y) / radius;
  float b = dot(ro, rd);
  float pr = sqrt(max(dot(ro, ro) - b * b, 0.0));
  float cover = clamp((1.0 - pr) * radius + 0.5, 0.0, 1.0); // borda sem serrilhado
  vec3 col = stars(normalize(cam_r * px.x + cam_u * px.y - cam_f * 900.0));
  vec2 at = sphere(ro, rd, ATM);

  if (cover > 0.0) {
    vec2 hit = sphere(ro, rd, 1.0);
    float t = hit.y < 0.0 ? -b : hit.x;
    vec3 p = normalize(ro + rd * t);
    float cosv = max(dot(p, -rd), 0.02);
    float foot = 1.0 / radius / sqrt(max(cosv, 0.12));
    Surf s = surface(p, foot);
    vec3 e = normalize(vec3(p.z, 0.0, -p.x) + vec3(1e-6, 0.0, 0.0)), n = cross(p, e);
    vec3 N = normalize(p - (e * s.slope.x + n * s.slope.y) * mix(0.75, 0.10, s.water * (1.0 - s.ice)));
    float mu = dot(p, sun);
    vec3 tr = sun_trans(p * 1.0005);
    float day = smoothstep(-0.10, 0.06, mu);
    float lod = max(log2(foot / 0.00153), 0.0);
    vec3 st = sun - p * mu;
    float csh = clouds_at(normalize(p + st * 0.007 / max(mu, 0.25)), lod + 1.0).x * k_clouds;
    float dif = max(dot(N, sun), 0.0) * smoothstep(-0.02, 0.05, mu);
    vec3 light = tr * dif * 2.75 * (1.0 - csh * 0.62) + vec3(0.10, 0.15, 0.24) * smoothstep(-0.12, 0.5, mu) * 0.55;
    vec3 c = s.albedo * light * mix(1.0, 0.72, s.water * (1.0 - s.ice));
    // reflexo do Sol na água
    float wet = s.water * (1.0 - s.ice);
    if (wet > 0.0) {
      vec3 hv = normalize(sun - rd);
      float ndh = max(dot(normalize(mix(p, N, 0.5)), hv), 0.0);
      float fr = 0.02 + 0.98 * pow(1.0 - max(dot(hv, -rd), 0.0), 5.0);
      float rough = 0.22 + 0.05 * vnoise(p * 40.0);
      float a2 = rough * rough * rough * rough, dn = ndh * ndh * (a2 + 0.03 - 1.0) + 1.0;
      c += tr * wet * fr * min((a2 + 0.03) / (PI * dn * dn) * 0.42, 14.0) * dif * (1.0 - csh * 0.9);
      c += vec3(0.10, 0.20, 0.38) * pow(1.0 - cosv, 5.0) * wet * day * 0.5;
    }
    // cidades à noite
    float li = textureLod(t_lights, p, lod).x;
    c += vec3(1.0, 0.56, 0.20) * li * smoothstep(0.05, -0.12, mu) * 1.5;
    c += s.albedo * vec3(0.010, 0.014, 0.026) * (1.0 - day);
    // linhas do mapa, por cima do relevo (de noite, apagadas)
    float lat = asin(clamp(p.y, -1.0, 1.0)), lon = atan(p.x, p.z);
    vec4 over = texture(t_over, vec2(fract((lon + PI) / (2.0 * PI)), (PI * 0.5 - lat) / PI));
    c = mix(c, to_linear(over.rgb) * (0.03 + 0.72 * day), over.a);
    // nuvens com autossombra
    if (k_clouds > 0.0) {
      vec2 cl = clouds_at(p, lod);
      float fine = fbm_lod(p, 420.0, 4, foot);
      float den = clamp(cl.x + (cl.x * (1.0 - cl.x)) * fine * 1.6, 0.0, 1.0);
      float ahead = clouds_at(normalize(p + st * 0.0065), lod).x;
      float ahead2 = clouds_at(normalize(p + st * 0.018), lod + 1.0).x;
      float lit = clamp(1.0 - (ahead - cl.x) * 1.1 - ahead2 * 0.28, 0.25, 1.25);
      float a = clamp(den * 1.05 + cl.y * 0.30, 0.0, 0.97) * k_clouds;
      vec3 cc = vec3(0.86, 0.88, 0.92) * (tr * 2.7 * smoothstep(-0.06, 0.55, mu + 0.12) * lit + vec3(0.11, 0.15, 0.22) * smoothstep(-0.15, 0.4, mu)) + vec3(0.004, 0.006, 0.011);
      c = mix(c, cc, a);
    }
    float grid = graticule(lat, lon, foot, foot / max(length(p.xz), 0.02)) * k_grid * smoothstep(0.05, 0.3, cosv);
    c = mix(c, vec3(0.8), grid * 0.16);
    col = mix(col, c, cover);
  }
  if (at.y > 0.0) {
    vec2 gr = sphere(ro, rd, 1.0);
    float t0 = max(at.x, 0.0), t1 = gr.y > 0.0 ? gr.x : at.y;
    const int M = 14;
    float dt = (t1 - t0) / float(M);
    vec3 sr = vec3(0.0), sm = vec3(0.0);
    float odr = 0.0, odm = 0.0;
    for (int k = 0; k < M; k++) {
      vec3 q = ro + rd * (t0 + (float(k) + 0.5) * dt);
      float h = length(q) - 1.0;
      float dr = exp(-h / HR) * dt, dm = exp(-h / HM) * dt;
      odr += dr; odm += dm;
      vec3 a = exp(-(BR * odr + BM * 1.1 * odm)) * sun_trans(q);
      sr += a * dr; sm += a * dm;
    }
    float mu = dot(rd, sun);
    float pR = 0.0597 * (1.0 + mu * mu);
    float g = 0.76, pM = 0.1194 * (1.0 - g * g) * (1.0 + mu * mu) / ((2.0 + g * g) * pow(1.0 + g * g - 2.0 * g * mu, 1.5));
    vec3 tr = exp(-(BR * odr + BM * 1.1 * odm));
    // de perto a câmera "entra" na atmosfera: menos véu sobre o terreno, limbo intacto
    float veil = gr.y > 0.0 ? mix(mix(0.62, 0.30, smoothstep(900.0, 2600.0, radius)), 1.0, pow(clamp(pr, 0.0, 1.0), 5.0)) : 1.0;
    col = col * mix(vec3(1.0), tr, 0.8 * veil) + (sr * BR * pR + sm * BM * pM) * 6.2 * veil;
  }
  col = to_srgb(tonemap(col));
  col += (hash3(ivec3(gl_FragCoord.xyz)).x - 0.5) / 255.0;
  outColor = vec4(col, 1.0);
}
`;

/**
 * O mapa plano: a mesma superfície, em latitude e longitude, com luz fixa do
 * noroeste (sem nuvens nem atmosfera). `look` 0 é a foto de satélite; 1, um mapa
 * de ruas com o relevo sombreado.
 */
export const FLAT_FRAGMENT =
  FRAGMENT.slice(0, FRAGMENT.indexOf("void main() {")) +
  `
uniform vec2 center;   // longitude e latitude do meio do canvas
uniform float dpp;     // radianos por pixel
uniform float look;

void main() {
  vec2 px = gl_FragCoord.xy - size * 0.5;
  float lon = center.x + px.x * dpp, lat = center.y + px.y * dpp;
  if (abs(lat) > 1.5707963) { outColor = vec4(0.043, 0.078, 0.149, 1.0); return; }
  vec3 p = vec3(cos(lat) * sin(lon), sin(lat), cos(lat) * cos(lon));
  float foot = dpp * max(sqrt(cos(lat)), 0.3);
  Surf s = surface(p, foot);
  if (look > 1.5) { // só onde há água (para as ruas das cidades não a cobrirem)
    outColor = vec4(vec3(step(0.5, max(s.water, s.river))), 1.0);
    return;
  }
  // de perto, a textura miúda do chão (copas, roças, pedras)
  if (s.water < 0.5) s.albedo *= 1.0 + 0.55 * fbm_lod(p, 4000.0, 6, foot);
  vec3 e = normalize(vec3(p.z, 0.0, -p.x) + vec3(1e-6, 0.0, 0.0)), n = cross(p, e);
  vec3 N = normalize(p - (e * s.slope.x + n * s.slope.y) * mix(0.85, 0.08, s.water * (1.0 - s.ice)));
  vec3 L = normalize(-e * 0.55 + n * 0.55 + p * 0.62);
  float dif = max(dot(N, L), 0.0);
  vec3 c;
  if (look < 0.5) {
    vec3 light = vec3(1.0, 0.95, 0.88) * dif * 3.0 + vec3(0.10, 0.15, 0.24) * 0.75;
    c = to_srgb(tonemap(s.albedo * light * mix(1.0, 0.8, s.water)));
  } else {
    float lod = max(log2(foot / 0.00153), 0.0);
    vec4 cl = textureLod(t_climate, p, 0.0);
    float h = textureLod(t_height, p, lod).x;
    if (s.water > 0.5) {
      c = mix(vec3(170.0, 211.0, 240.0), vec3(120.0, 174.0, 228.0), smoothstep(0.05, 2.5, -h)) / 255.0;
    } else {
      float ai = cl.y / pet(cl.x - 6.0 * max(h, 0.0));
      c = mix(vec3(245.0, 233.0, 205.0), vec3(240.0, 241.0, 232.0), smoothstep(0.15, 0.4, ai)) / 255.0;
      c = mix(c, vec3(197.0, 228.0, 184.0) / 255.0, smoothstep(0.4, 0.9, ai));
      c = mix(c, vec3(166.0, 208.0, 160.0) / 255.0, smoothstep(0.9, 1.5, ai));
      c = mix(c, vec3(205.0, 196.0, 184.0) / 255.0, smoothstep(1.2, 3.5, h) * 0.8);
      c = mix(c, vec3(218.0, 212.0, 203.0) / 255.0, s.town);
      c *= clamp(0.62 + 0.38 * dif / 0.62, 0.72, 1.1);
    }
    c = mix(c, vec3(0.98, 0.99, 1.0), s.ice * 0.9);
    // de perto, o mesmo leito da foto (é o que as ruas das cidades respeitam)
    float near = 1.0 - smoothstep(0.000015, 0.00008, foot);
    float wide = smoothstep(0.5, 0.75, textureLod(t_water, p, lod).y) * k_rivers;
    float river = mix(wide, step(0.5, s.river), near);
    if (s.water < 0.5) c = mix(c, vec3(140.0, 190.0, 235.0) / 255.0, river);
  }
  // além das bordas, o planeta continua escurecido
  if (abs(lon) > 3.14159265) c *= 0.55;
  outColor = vec4(c, 1.0);
}
`;
