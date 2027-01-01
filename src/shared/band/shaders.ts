import { MATERIALS } from './materials';

const MATERIAL_INDEXES = MATERIALS.map((name, index) => `const int ${name.toUpperCase()} = ${index};`).join('\n');

export const SOLID_VERTEX = `
precision highp float;
in vec4 position;
in vec4 normal;
in float material;
uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
uniform vec4 palette[${MATERIALS.length}];
out vec3 place, world, turned;
out float light;
flat out int made;
flat out vec4 paint;
void main() {
  place = position.xyz / 8000.0;
  vec4 at = modelMatrix * vec4(place, 1.0);
  world = at.xyz;
  turned = mat3(modelMatrix) * normal.xyz;
  light = normal.w;
  made = int(material + 0.5);
  paint = palette[made];
  gl_Position = projectionMatrix * viewMatrix * at;
}`;

/** A studio: a warm light in front, and a pink and a blue one behind. PART is what gets painted: BODY, SKULL or EYE. */
export const SOLID_FRAGMENT = `
precision highp float;
precision highp int;
${MATERIAL_INDEXES}
in vec3 place, world, turned;
in float light;
flat in int made;
flat in vec4 paint;
uniform mat4 modelMatrix;
uniform vec3 cameraPosition, trim;
#ifdef SKULL
uniform vec3 gold;
uniform float opening, smile, level, full;
#endif
#ifdef EYE
uniform vec3 lidColor;
uniform vec2 gaze;
uniform float lid, lidTilt, side, curve, dizzy;
#endif
out vec4 result;

vec3 hash(vec3 p) {
  uvec3 q = uvec3(ivec3(floor(p)) + 4000) * uvec3(1597334673u, 3812015801u, 2798796415u);
  uint h = (q.x ^ q.y ^ q.z) * 1597334673u;
  return vec3(h & 1023u, (h >> 10) & 1023u, (h >> 20) & 1023u) / 1023.0;
}
vec3 room(vec3 d, float blur) {
  vec3 c = mix(vec3(0.16, 0.12, 0.24), vec3(0.62, 0.66, 0.82), smoothstep(-0.5, 0.9, d.y));
  c += vec3(1.5, 1.2, 0.9) * smoothstep(0.75 - blur, 0.97, dot(d, vec3(-0.518, 0.604, 0.604)));
  c += vec3(0.9, 0.25, 0.5) * smoothstep(0.6 - blur, 0.95, dot(d, vec3(0.931, 0.233, -0.279)));
  return c + vec3(0.2, 0.45, 1.0) * smoothstep(0.6 - blur, 0.95, dot(d, vec3(-0.88, 0.176, -0.44)));
}
float glint(vec3 n, vec3 v, vec3 l, float rough) {
  float a = rough * rough, nh = max(dot(n, normalize(v + l)), 0.0), q = nh * nh * (a * a - 1.0) + 1.0;
  return a * a / (3.14159 * q * q) * 0.25 / max(0.05, mix(max(dot(n, l), 0.0) * max(dot(n, v), 0.0), 1.0, a)) * max(dot(n, l), 0.0);
}
vec3 shade(vec3 n, vec3 v, vec3 color, float rough, float metal, float wrap, float open) {
  vec3 flat_ = color * (1.0 - metal), shine = mix(vec3(0.04), color, metal);
  vec3 key = normalize(vec3(-3.4, 5.6, 6.0)), pink = normalize(vec3(4.5, 2.6, -3.6)), blue = normalize(vec3(-4.8, 2.2, -3.4));
  float facing = max(dot(n, v), 0.0), edge = (1.0 - facing) * (1.0 - facing) * 0.15 + 0.05;
  float shadow = smoothstep(0.1, 0.75, open);
  vec3 c = vec3(3.0, 2.7, 2.28) * shadow * (flat_ * 0.605 * clamp((dot(n, key) + wrap) / (1.0 + wrap), 0.0, 1.0) + shine * glint(n, v, key, max(rough, 0.16)));
  vec3 rim = mix(vec3(0.5), color, 0.5) * edge;
  c += vec3(4.6, 1.47, 2.3) * open * (flat_ * 0.318 * clamp((dot(n, pink) + 0.2) / 1.2, 0.0, 1.0) + rim * clamp(dot(n, pink) + 0.25, 0.0, 1.0));
  c += vec3(1.38, 2.53, 4.6) * open * (flat_ * 0.318 * clamp((dot(n, blue) + 0.2) / 1.2, 0.0, 1.0) + rim * clamp(dot(n, blue) + 0.25, 0.0, 1.0));
  c += flat_ * mix(vec3(0.12), room(n, 0.9) * 0.74, open);
  float grazing = 1.0 - facing;
  vec3 mirror = shine + (1.0 - shine) * grazing * grazing * grazing * grazing * grazing * (1.0 - rough);
  return c + mirror * room(reflect(-v, n), rough * 0.7) * mix(0.25, 1.0, open) * (1.0 + 0.5 * metal);
}
vec3 develop(vec3 c) {
  c *= 0.6;
  return pow(clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0), vec3(1.0 / 2.2));
}
float ellipsoid(vec3 p, vec3 r) {
  float a = length(p / r);
  return a * (a - 1.0) / length(p / (r * r));
}
float soft(float edge) { return clamp(0.5 - edge / max(fwidth(edge), 1e-4), 0.0, 1.0); }

void main() {
  vec3 n = normalize(turned), v = normalize(cameraPosition - world), color = paint.rgb;
  float rough = paint.a, metal = 0.0, wrap = 0.12, glow = 0.0, open = light;

#ifdef BODY
  if (made == GOLD) metal = 1.0;
  if (made == SKIN) wrap = 0.22;
  if (made == SHOE) color = mix(color, vec3(0.85), soft(place.y - 0.085));
  if (made == SEQUINS) {
    vec3 tile = hash(place * 21.0);
    color *= 0.5 + 1.3 * tile.x;
    metal = 1.0;
    glow = step(0.965, tile.y) * 0.8;
    n = normalize(n + (hash(place * 21.0 + 40.0) - 0.5) * 0.75);
  }
  if (made == STRAW) color *= 0.82 + 0.18 * sin(length(place.xz) * 95.0) * sin(atan(place.x, place.z) * 60.0);
  if (made == FLORAL) {
    vec3 q = place * 3.6;
    q.x += 0.5 * floor(q.y);
    vec3 petal = fract(q) - 0.5, tile = hash(q);
    float flower = length(petal.xy) - (0.24 + 0.1 * cos(atan(petal.y, petal.x) * 5.0 + tile.x * 6.0));
    color = mix(color, tile.y > 0.5 ? trim : vec3(0.9, 0.85, 0.72), smoothstep(0.03, -0.03, flower));
    color = mix(color, vec3(0.95, 0.55, 0.05), smoothstep(0.09, 0.06, length(petal.xy)));
  }
#endif

#ifdef SKULL
  wrap = 0.2;
  vec3 h = normalize(place);
  // The gold of the power rises like a liquid
  float surface = world.y - level - 0.03 * sin(world.x * 6.0 + level * 20.0);
  color = mix(color, gold, max(full, soft(surface)));
  float face = smoothstep(0.2, 0.45, h.z) * smoothstep(0.72, 0.5, h.y);
  float u = atan(h.x, h.z) * 9.55, w = asin(clamp(h.y, -1.0, 1.0)) * 8.5;
  vec2 cell = abs(fract(vec2(u + w, u - w)) - 0.5);
  // Where the lines would be thinner than a pixel they only darken
  float grille = mix(smoothstep(0.36, 0.46, max(cell.x, cell.y)), 0.3, smoothstep(0.2, 0.5, max(fwidth(u), fwidth(w))));
  color *= 1.0 - 0.45 * grille * (1.0 - face);
  color = mix(color, vec3(1.0), soft(abs(surface) - 0.022) * (1.0 - full));

  vec3 inside = normalize(transpose(mat3(modelMatrix)) * -v);
  vec3 q = h - vec3(0.0, -0.05, 0.0);
  q.y -= smile * q.x * q.x;
  vec3 middle = vec3(0.0, -0.37 - 0.05 * opening, 0.84), size = vec3(mix(0.27, 0.38, smoothstep(0.05, 0.5, opening)), 0.032 + 0.24 * opening, mix(0.3, 0.5, opening));
  float roof = q.y + 0.27 - 0.05 * opening, hole = ellipsoid(q - middle, size);
  float blend = max(0.05 - abs(hole - roof), 0.0);
  hole = max(hole, roof) + blend * blend * 5.0;
  if (h.z > 0.0) {
    vec3 lip = mat3(modelMatrix) * normalize(vec3((q - middle).xy / (size.xy * size.xy), 0.0));
    n = normalize(n - lip * 0.75 * smoothstep(0.055, 0.0, hole));
    vec3 deep = vec3(0.16, 0.018, 0.03) * mix(0.25, 0.7, smoothstep(0.0, -0.3, roof));
    vec3 depth = vec3(0.25, 0.09 + 0.03 * opening, 0.26), a = (h - vec3(0.0, -0.56 - 0.16 * opening, 0.66)) / depth, b = inside / depth;
    float aa = dot(b, b), ab = dot(a, b), root = ab * ab - aa * (dot(a, a) - 1.0);
    if (root > 0.0) {
      vec3 bump = normalize(mat3(modelMatrix) * ((a + b * (-ab - sqrt(root)) / aa) / depth));
      deep = mix(deep, shade(bump, v, vec3(0.78, 0.2, 0.22), 0.3, 0.0, 0.2, 0.45), smoothstep(0.0, 0.15, root));
    }
    float teeth = roof + inside.y * 0.07;
    deep = mix(deep, vec3(0.8, 0.77, 0.74) * mix(1.0, 0.72, smoothstep(-0.05, 0.0, teeth)), soft(-teeth - 0.125) * smoothstep(0.12, 0.3, opening));
    float shown = soft(hole);
    if (shown > 0.0) {
      vec3 outer = shade(n, v, color, rough, 0.0, wrap, open);
      result = vec4(develop(mix(outer, deep, shown)), 1.0);
      return;
    }
  }
#endif

#ifdef EYE
  vec3 d = normalize(place);
  vec3 aim = normalize(vec3(gaze.x - side * 0.1, gaze.y, 1.0));
  float away = acos(clamp(dot(d, aim), -1.0, 1.0));
  vec3 around = d - aim * dot(d, aim);
  float pupil = soft((away - 0.66) * 0.3);
  if (dizzy > 0.0) pupil = soft((abs(fract(away * 2.6 - side * (atan(around.y, around.x) / 6.28318 + dizzy)) - 0.5) - 0.2) * 0.3);
  color = mix(vec3(0.93, 0.92, 0.9), vec3(0.006), pupil);
  rough = 0.1;
  if (dizzy == 0.0) glow = soft((acos(clamp(dot(d, normalize(aim + vec3(-0.26, 0.3, 0.0))), -1.0, 1.0)) - 0.14) * 0.3) + 0.5 * soft((acos(clamp(dot(d, normalize(aim + vec3(0.24, -0.2, 0.0))), -1.0, 1.0)) - 0.065) * 0.3);
  vec3 e = d * 1.09;
  float above = dot(e, normalize(vec3(side * lidTilt, 1.0, -0.3))) - lid, below = -dot(e, normalize(vec3(-side * 0.1, 1.0, 0.2))) - 0.84;
  float covered = soft(-max(above, below) * 0.3);
  open = mix(1.0, 0.45, smoothstep(-0.25, 0.0, above)) * 0.9;
  color = mix(color, lidColor, covered);
  rough = mix(rough, 0.4, covered);
  glow *= 1.0 - covered;
  open = mix(open, 0.85, covered);
  if (lid < -0.9) color = mix(color, vec3(0.01), soft((abs(e.y - 0.3 * sign(-curve) - curve * e.x * e.x) - 0.075) * 0.3) * step(0.3, e.z));
#endif

  result = vec4(develop(shade(n, v, color, rough, metal, wrap, open) + glow * 1.8), 1.0);
}`;

/** The voice leaves the singer as rings, each one as thick as it was loud. They are painted at once on a single plane. */
export const RINGS = 28;
export const RINGS_VERTEX = `
in vec3 position;
uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
out vec2 place;
void main() {
  place = position.xy;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}`;
export const RINGS_FRAGMENT = `
precision highp float;
in vec2 place;
uniform vec3 color;
/** From 0 to 1, and negative when it was not a note. */
uniform float heard[${RINGS}];
uniform float glide;
out vec4 result;
void main() {
  float away = (length(place) - 1.0) / 0.16 - glide;
  int nearest = int(floor(away + 0.5));
  if (nearest < 0 || nearest >= ${RINGS}) discard;
  float voice = heard[nearest], loud = abs(voice);
  if (loud == 0.0) discard;
  float edge = abs(away - float(nearest)) - mix(0.05, 0.3, loud);
  float shown = clamp(0.5 - edge / max(fwidth(away), 1e-4), 0.0, 1.0) * pow(1.0 - float(nearest) / ${RINGS}.0, 1.5) * (voice > 0.0 ? 0.6 : 0.25);
  result = vec4(voice > 0.0 ? color : vec3(1.0), 1.0) * shown;
}`;
