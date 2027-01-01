import { ARM, LIGHTS, SURFACES, UNITS, type Light, type Surface } from './materials';

const light = (name: Light) => `${LIGHTS.indexOf(name)}.0`;
const surface = (name: Surface) => `${SURFACES.indexOf(name)}.0`;

/** ARM bends a mesh that is stored straight up. */
export const SOLID_VERTEX = `
precision highp float;
in vec4 position, normal, color, kind;
in vec2 uv;
uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
#ifdef ARM
uniform vec3 shoulder, elbow, wrist;
#endif
out vec4 paint;
out vec3 place, turned, toCamera;
#if defined(SKULL) || defined(EYE)
/** From the camera to the surface, in the space of the mesh. */
out vec3 inside;
#endif
out vec2 tile;
out float light;
flat out vec3 made;

#ifdef ARM
const float ROUND = 0.17;
/** Turns around the same axis that takes one direction to the other, by an angle. */
vec3 turn(vec3 p, vec3 axis, float angle) {
  return p * cos(angle) + cross(axis, p) * sin(angle) + axis * dot(axis, p) * (1.0 - cos(angle));
}
#endif

void main() {
  place = position.xyz / ${UNITS.position}.0;
  vec3 facing = normal.xyz;
#ifdef ARM
  vec3 upper = elbow - shoulder, fore = wrist - elbow;
  float a = length(upper), b = length(fore);
  upper /= a;
  fore /= b;
  float y = place.y < ${ARM.upper} ? place.y * a / ${ARM.upper} : place.y < ${ARM.upper + ARM.fore} ? a + (place.y - ${ARM.upper}) * b / ${ARM.fore} : place.y - ${ARM.upper + ARM.fore} + a + b;
  // The elbow is a curve, so the sleeve does not break
  float t = clamp((y - a + ROUND) / (2.0 * ROUND), 0.0, 1.0);
  vec3 middle = elbow - upper * ((1.0 - t) * (1.0 - t) * ROUND + max(0.0, a - ROUND - y)) + fore * (t * t * ROUND + max(0.0, y - a - ROUND));
  float bent = acos(clamp(dot(upper, fore), -1.0, 1.0));
  float left = bent - atan(t * sin(bent), 1.0 - t + t * cos(bent));
  vec3 axis = normalize(cross(upper, fore) + vec3(0.0, 0.0, 1e-5));
  // The hand shows its palm, and the rest of the arm follows it
  vec3 across = normalize(vec3(fore.y, -fore.x, 0.0)), front = cross(across, fore);
  facing = turn(across * facing.x + fore * facing.y + front * facing.z, axis, -left);
  place = middle + turn(across * place.x + front * place.z, axis, -left);
#endif
  mat4 toView = viewMatrix * modelMatrix;
  vec4 at = toView * vec4(place, 1.0);
  toCamera = -at.xyz;
#if defined(SKULL) || defined(EYE)
  inside = place - (inverse(toView) * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
#endif
  turned = mat3(toView) * facing;
  light = normal.w;
  tile = uv / ${UNITS.uv}.0;
  made = vec3(kind.xy, kind.z / ${UNITS.depth}.0);
  vec3 c = color.rgb / 255.0;
  paint = vec4(mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)), color.a / 255.0);
  gl_Position = projectionMatrix * at;
}`;

/** How materials catch the light is saved in pictures, so this only looks it up. PART is what gets painted: BODY, SKULL or EYE. */
export const SOLID_FRAGMENT = `
precision highp float;
precision highp sampler2DArray;
in vec4 paint;
in vec3 place, turned, toCamera;
#if defined(SKULL) || defined(EYE)
in vec3 inside;
#endif
in vec2 tile;
in float light;
flat in vec3 made;
uniform sampler2DArray lights, surfaces;
uniform vec3 gold;
/** 1 while the power is used: all the skin is gold. */
uniform float full;
uniform mat4 modelMatrix, viewMatrix;
#ifdef SKULL
uniform vec3 blush;
/** The gold goes up to \`level\`, in the height of the stage. */
uniform float opening, smile, level;
#endif
#ifdef EYE
uniform vec3 rim, core, lidColor;
uniform vec2 gaze;
uniform float lid, dizzy, side;
/** 1 under a closed lid, and 2 when the eye smiles without one. */
uniform float shut;
#endif
out vec4 result;
const float METAL = ${light('metal')};

float soft(float edge) { return clamp(0.5 - edge / max(fwidth(edge), 1e-4), 0.0, 1.0); }

#ifdef SKULL
/** The upper lip, by its distance to the middle. */
float lipAt(float x) { return -0.34 + 1.38 * smile * x * x; }
/** Distance to the edge of the mouth, which hangs from the upper lip. */
float mouthAt(vec2 p, float width, float height) {
  float x = p.x - 0.03, part = min(1.0, abs(x) / width), top = lipAt(x);
  return max(max(p.y - top, top - height * sqrt(1.0 - part * part) - p.y) * 0.86, abs(x) - width);
}
#endif

void main() {
  vec3 n = normalize(turned), v = normalize(toCamera), color = paint.rgb, glow = vec3(0.0);
  float open = light, shine = 1.0, ball = made.x, depth = made.z;

#ifdef SKULL
  // The gold of the power rises like a liquid. It is metal, so it stands out on yellow skin too
  vec3 world = (modelMatrix * vec4(place, 1.0)).xyz;
  float surface = world.y - level - 0.03 * sin(world.x * 6.0 + level * 20.0);
  float golden = max(full, soft(surface));
  depth = mix(depth, 0.7, golden);
#else
  float golden = full * step(0.01, paint.a);
#endif
  color = mix(color, gold * paint.a, golden);

  if (made.y > 0.5) {
    vec4 relief = texture(surfaces, vec3(tile, made.y));
    vec3 a = dFdx(-toCamera), b = dFdy(-toCamera);
    vec2 s = dFdx(tile), t = dFdy(tile);
    vec3 p = cross(b, n), q = cross(n, a), across = p * s.x + q * t.x, down = p * s.y + q * t.y;
    vec2 slope = (relief.rg * 2.0 - 1.0) * depth;
    n = normalize(n + (across * slope.x + down * slope.y) * inversesqrt(max(max(dot(across, across), dot(down, down)), 1e-12)));
    float gap = mix(1.0, relief.b * 2.0, min(1.0, depth));
    color = color * min(gap, 1.3) + clamp(gap * 2.0 - 3.0, 0.0, 1.0) * vec3(0.75, 0.7, 0.66);
    shine = min(1.0, gap * gap);
  }

#ifdef SKULL
  float front = step(0.0, place.z);
  color = mix(color, blush, 0.5 * (1.0 - golden) * front * exp(-pow(length(vec2(abs(place.x) - 0.6, (place.y + 0.17) * 1.3)) / 0.17, 2.0)));
  color = mix(color, vec3(1.0), soft(abs(surface) - 0.022) * (1.0 - full));
  if (front > 0.0) {
    // Closed, it is only a line
    float width = 0.33 + 0.05 * opening, height = mix(0.016, 0.05, smoothstep(0.02, 0.3, opening)) + 0.33 * opening;
    float away = mouthAt(place.xy, width, height), x = place.x - 0.03, drop = place.y - lipAt(x);
    vec2 lip = drop > -height * 0.35 ? vec2(0.0, 1.0) : vec2(x * 2.4, -1.0);
    float crease = 1.0 - smoothstep(0.0, 0.05, away);
    n = normalize(n - mat3(viewMatrix * modelMatrix) * vec3(lip * crease * 0.75, 0.0));
    color = mix(color, color * vec3(0.72, 0.3, 0.4), crease * crease * 0.8);
    float hole = soft(away);
    if (hole > 0.0) {
      // The teeth and the tongue are behind the lips, so they move when the head turns
      vec3 look = normalize(inside);
      vec2 shift = look.xy / max(0.3, -look.z), near = place.xy + shift * 0.05, far = place.xy + shift * 0.2;
      vec3 c = mix(vec3(0.13, 0.006, 0.022), vec3(0.03, 0.001, 0.006), smoothstep(0.0, -0.3, away));
      vec2 q = (far - vec2(0.03, -0.36 - height * 0.98)) / vec2(0.23, 0.05 + 0.132 * opening), wet = q - vec2(-0.25, 0.45);
      c = mix(c, vec3(0.74, 0.06, 0.1) * (0.55 + 0.55 * smoothstep(-0.6, 1.0, q.y)) + 0.28 * exp(-dot(wet, wet) * 16.0), smoothstep(1.0, 0.9, length(q)) * smoothstep(0.05, 0.3, opening));
      float y = near.y - lipAt(near.x - 0.03), teeth = 0.055 + 0.05 * min(1.0, opening * 2.0), sideways = abs(near.x - 0.03);
      float bite = smoothstep(-teeth - 0.006, -teeth + 0.006, y) * smoothstep(0.0, 0.015, width * 0.95 - sideways) * smoothstep(0.05, 0.25, opening);
      c = mix(c, vec3(0.93, 0.9, 0.86) * (0.62 + 0.38 * smoothstep(-teeth - 0.01, -teeth + 0.04, y)) * (1.0 - 0.3 * smoothstep(0.55, 1.0, sideways / width)), bite);
      c *= mix(0.38, 1.0, smoothstep(0.0, -0.05, drop));
      color *= 1.0 - hole;
      open *= 1.0 - hole;
      glow = c * hole;
    }
  }
#endif

#ifdef EYE
  vec3 aim = normalize(vec3(gaze, 1.0)), right = normalize(cross(vec3(0.0, 1.0, 0.0), aim)), up = cross(aim, right);
  if (shut > 0.0) {
    color = mix(lidColor, gold * 0.7, full);
    ball = ${light('skin')};
    // A smile with the eyes is an arch
    if (shut > 1.0) color = mix(color, vec3(0.012, 0.008, 0.014), soft(abs(place.y - 0.1 + 2.4 * place.x * place.x) - 0.028) * step(0.1, place.z) * step(abs(place.x), 0.24));
  } else {
    // The iris is behind the cornea
    vec3 ray = refract(normalize(inside), normalize(place), 0.75);
    float ahead = dot(place, aim);
    vec3 hit = place + ray * ((ahead - 0.226) / max(0.2, -dot(ray, aim)));
    vec2 q = vec2(dot(hit, right), dot(hit, up)) / 0.196;
    float away = length(q), edge = fwidth(away);
    vec3 fibers = texture(surfaces, vec3(q * 0.47 + 0.5, ${surface('iris')})).rgb;
    vec3 c = mix(core, rim, fibers.r);
    c = mix(c, rim * 1.6 + 0.05, fibers.b * 0.7) * fibers.g * (0.5 + 1.35 * smoothstep(0.9, -1.0, dot(q, vec2(-0.53, 0.85)))) * smoothstep(0.53, 0.57, away);
    float shown = step(0.0, ahead) * (1.0 - smoothstep(0.98 - edge, 1.02 + edge, away));
    if (dizzy > 0.0) {
      c = vec3(0.006);
      shown = soft((abs(fract(away * 1.3 - side * (atan(q.y, q.x) / 6.28318 + dizzy)) - 0.5) - 0.2) * 0.3) * step(away, 1.45) * step(0.0, ahead);
    }
    color = mix(vec3(0.93, 0.91, 0.89) * mix(vec3(1.0), vec3(0.94, 0.76, 0.74), smoothstep(0.9, 2.1, away)), c, shown);
    open = mix(0.3, 1.0, smoothstep(-0.005, 0.12, lid * 0.3 + 0.34 * place.z * lid + 0.02 - place.y));
  }
#endif

  vec3 x = normalize(vec3(v.z, 0.0, -v.x));
  vec2 seen = vec2(dot(x, n), dot(cross(v, x), n)) * 0.492 + 0.5;
  vec3 spread = texture(lights, vec3(seen, ${light('matte')})).rgb, glare = texture(lights, vec3(seen, ball)).rgb, c;
  if (abs(ball - METAL) < 0.5) c = color * (glare * 1.25 + 0.05) * open * (0.3 + 0.7 * shine) * 1.15;
  else c = color * mix(color, vec3(1.0), 0.35 + 0.65 * open) * spread * open * 1.25 + glare * open * open * shine * 0.9;
  if (golden > 0.0) c += golden * color * texture(lights, vec3(seen, METAL)).rgb * open * shine * 0.7;
  c += glow;
  result = vec4(mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)), 1.0);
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
