// 乱数は sin ではなく整数のハッシュで作る。sin は大きな値で
// スマホの GPU の精度が落ち、端末ごとに模様が変わってしまう
const NOISE = /* wgsl */ `
fn hash(p: vec2i, seed: u32) -> f32 {
  var h = (bitcast<u32>(p.x) * 0x8da6b343u) ^ (bitcast<u32>(p.y) * 0xd8163841u) ^ (seed * 0xcb1ab31fu);
  h = (h ^ (h >> 16u)) * 0x7feb352du;
  h = (h ^ (h >> 15u)) * 0x846ca68bu;
  h = h ^ (h >> 16u);
  return f32(h) * (1.0 / 4294967295.0);
}

fn vnoise(p: vec2f, seed: u32) -> f32 {
  let i = vec2i(floor(p));
  let f = fract(p);
  let u = f * f * (3.0 - 2.0 * f);
  let a = hash(i, seed);
  let b = hash(i + vec2i(1, 0), seed);
  let c = hash(i + vec2i(0, 1), seed);
  let d = hash(i + vec2i(1, 1), seed);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

fn fbm(p: vec2f, seed: u32) -> f32 {
  var value = 0.0;
  var amplitude = 0.5;
  var q = p;
  for (var i = 0; i < 5; i++) {
    value += amplitude * vnoise(q, seed);
    q = q * 2.03 + vec2f(1.7, 9.2);
    amplitude *= 0.5;
  }
  return value;
}

@vertex
fn vs_full(@builtin(vertex_index) index: u32) -> @builtin(position) vec4f {
  let p = vec2f(f32((index << 1u) & 2u), f32(index & 2u));
  return vec4f(p * 2.0 - 1.0, 0.0, 1.0);
}
`;

export const STROKE_SHADER = /* wgsl */ `
${NOISE}

struct Stroke {
  color: vec4f,
  light: vec4f,
  paper: vec4f,
  radius: f32,
  reach: f32,
  texel: f32,
  seed: u32,
  extent: vec2f,
};

@group(0) @binding(0) var<uniform> stroke: Stroke;
@group(0) @binding(1) var snapTexture: texture_2d<f32>;
@group(0) @binding(2) var linearSampler: sampler;
@group(1) @binding(0) var maskTexture: texture_2d<f32>;

struct Segment {
  @builtin(position) position: vec4f,
  @location(0) @interpolate(flat) ends: vec4f,
  @location(1) @interpolate(flat) start: f32,
};

fn direction(a: vec2f, b: vec2f) -> vec2f {
  let delta = b - a;
  let len = length(delta);
  return select(vec2f(1.0, 0.0), delta / max(len, 1e-9), len > 1e-9);
}

fn segment_distance(p: vec2f, a: vec2f, b: vec2f) -> f32 {
  let pa = p - a;
  let ba = b - a;
  let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-12), 0.0, 1.0);
  return length(pa - ba * h);
}

@vertex
fn vs_segment(
  @builtin(vertex_index) index: u32,
  @location(0) ends: vec4f,
  @location(1) start: f32,
) -> Segment {
  var corners = array<vec2f, 6>(
    vec2f(0.0, -1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0),
    vec2f(0.0, -1.0), vec2f(1.0, 1.0), vec2f(0.0, 1.0),
  );
  let corner = corners[index];
  let a = ends.xy;
  let b = ends.zw;
  let dir = direction(a, b);
  let normal = vec2f(-dir.y, dir.x);
  let margin = stroke.radius * 1.3 + 4.0 * stroke.texel;
  let along = select(a - dir * margin, b + dir * margin, corner.x > 0.5);
  let uv = along + normal * margin * corner.y;
  var out: Segment;
  let clip = uv / stroke.extent;
  out.position = vec4f(clip.x * 2.0 - 1.0, 1.0 - clip.y * 2.0, 0.0, 1.0);
  out.ends = ends;
  out.start = start;
  return out;
}

@fragment
fn fs_mask_place(in: Segment) -> @location(0) vec4f {
  let uv = in.position.xy * stroke.texel;
  let a = in.ends.xy;
  let b = in.ends.zw;
  let dir = direction(a, b);
  let travelled = (in.start + clamp(dot(uv - a, dir), 0.0, length(b - a))) / stroke.radius;
  let s = dot(uv - a, vec2f(-dir.y, dir.x)) / stroke.radius;

  let entry = mix(0.6, 1.0, smoothstep(0.0, 2.5, travelled));
  let r = stroke.radius * entry
    * (0.88 + 0.2 * vnoise(uv * 31.0, stroke.seed) + 0.05 * vnoise(uv * 260.0, stroke.seed + 1u));
  let d = segment_distance(uv, a, b);
  let coverage = 1.0 - smoothstep(r - 2.5 * stroke.texel, r, d);

  let spent = 0.55 * smoothstep(14.0, 40.0, travelled);
  let bristle = vnoise(vec2f(s * 7.0, travelled * 0.15), stroke.seed + 5u);
  let dry = smoothstep(spent - 0.08, spent + 0.08, bristle);
  return vec4f(coverage * mix(1.0, dry, step(0.001, spent)), 0.0, 0.0, 0.0);
}

const TO_LIGHT = vec2f(-0.7071, -0.7071);

// r に溝の濃さ、g に盛り上がりの高さ、b に溝の深さ、a に溝の範囲を書く。
// 明暗をここで決めないのは、重なり合う区間が同じ所を別々の向きで照らして
// しまうため。高さは区間をまたいで最大を取っても崩れないので、合成のときに
// 傾きから照らす。ある区間の盛り上がりは隣の区間の溝にかかるので、合成の
// ときに溝の範囲で消す
@fragment
fn fs_mask_scratch(in: Segment) -> @location(0) vec4f {
  let uv = in.position.xy * stroke.texel;
  let a = in.ends.xy;
  let b = in.ends.zw;
  let dir = direction(a, b);
  let perp = vec2f(-dir.y, dir.x);
  let along = dot(uv - a, dir);
  let inside = clamp(along, 0.0, length(b - a));
  let t = (in.start + inside) / stroke.radius;

  let wobble = stroke.radius
    * (0.3 * (vnoise(vec2f(t * 0.35, 2.5), stroke.seed + 29u) - 0.5)
      + 0.1 * (vnoise(vec2f(t * 2.2, 3.5), stroke.seed + 47u) - 0.5));
  let across = dot(uv - a, perp) - wobble;
  let d = length(vec2f(along - inside, across));
  let side = select(-1.0, 1.0, across >= 0.0);

  let push = 0.7 * vnoise(vec2f(t * 0.07, 0.5), stroke.seed + 31u)
    + 0.3 * vnoise(vec2f(t * 0.4, 1.5), stroke.seed + 53u);
  let pressure = 0.2 + 0.8 * smoothstep(0.2, 0.65, push);
  let jag = vnoise(in.position.xy * 0.45, stroke.seed + 37u) - 0.5;
  let groove = stroke.radius * 0.36 * pressure + stroke.texel * 1.6 * jag;
  let cut = 1.0 - smoothstep(groove - stroke.texel, groove + stroke.texel, d);
  let striation = vnoise(vec2f(across / (stroke.radius * 0.22), 0.5), stroke.seed + 41u);
  let reveal = cut * (0.72 + 0.28 * striation) * smoothstep(0.18, 0.3, push);
  let depth = cut * pressure * (1.0 - 0.6 * pow(d / max(groove, 1e-6), 2.0));

  let width = (stroke.radius - groove) * (0.55 + 0.45 * pressure);
  let x = (d - groove) / max(width, 1e-6);
  let g = (x - 0.3) / 0.28;
  let clump = 0.45 + 0.9 * vnoise(vec2f(t * 0.6, side * 5.0), stroke.seed + 43u);
  let height = exp(-g * g) * step(0.0, x) * clump * pressure;

  return vec4f(reveal, min(height, 1.0), depth, cut);
}

fn to_oklab(c: vec3f) -> vec3f {
  let rgb = pow(max(c, vec3f(0.0)), vec3f(2.2));
  let lms = pow(vec3f(
    dot(rgb, vec3f(0.4122214708, 0.5363325363, 0.0514459929)),
    dot(rgb, vec3f(0.2119034982, 0.6806995451, 0.1073969566)),
    dot(rgb, vec3f(0.0883024619, 0.2817188376, 0.6299787005)),
  ), vec3f(1.0 / 3.0));
  return vec3f(
    dot(lms, vec3f(0.2104542553, 0.7936177850, -0.0040720468)),
    dot(lms, vec3f(1.9779984951, -2.4285922050, 0.4505937099)),
    dot(lms, vec3f(0.0259040371, 0.7827717662, -0.8086757660)),
  );
}

fn from_oklab(lab: vec3f) -> vec3f {
  let lms = vec3f(
    dot(lab, vec3f(1.0, 0.3963377774, 0.2158037573)),
    dot(lab, vec3f(1.0, -0.1055613458, -0.0638541728)),
    dot(lab, vec3f(1.0, -0.0894841775, -1.2914855480)),
  );
  let cubed = lms * lms * lms;
  let rgb = vec3f(
    dot(cubed, vec3f(4.0767416621, -3.3077115913, 0.2309699292)),
    dot(cubed, vec3f(-1.2684380046, 2.6097574011, -0.3413193965)),
    dot(cubed, vec3f(-0.0041960863, -0.7034186147, 1.7076147010)),
  );
  return pow(clamp(rgb, vec3f(0.0), vec3f(1.0)), vec3f(1.0 / 2.2));
}

// 色を混ぜた結果。RGB を平均すると、色相の違う絵の具どうしが灰色に寄って
// 濁るので、OKLab で混ぜ、色相の差が 90 度までなら元の鮮やかさを保つ。
// sum は OKLab の値と、鮮やかさ（a, b の長さ）を重みつきで足したもの
fn mixed_paint(sum: vec4f, total: f32) -> vec3f {
  let lab = sum.xyz / total;
  let chroma = sum.w / total;
  let hue = length(lab.yz);
  let kept = chroma * smoothstep(0.0, 0.7, hue / max(chroma, 1e-5));
  let ab = select(vec2f(0.0), lab.yz / hue * kept, hue > 1e-5);
  return from_oklab(vec3f(lab.x, ab));
}

fn paint_weight(color: vec4f, weight: f32) -> vec4f {
  let lab = to_oklab(color.rgb / max(color.a, 1e-4));
  return weight * color.a * vec4f(lab, length(lab.yz));
}

struct KnifeOutput {
  @location(0) color: vec4f,
  @builtin(frag_depth) depth: f32,
};

const KNIFE_TAPS = 40;

// 区間が重なるところは、深度でいちばん近い区間の結果を残す。後の区間で
// 上書きすると、その縁のかすれが前の区間の運んだ絵の具を消してしまう
@fragment
fn fs_knife(in: Segment) -> KnifeOutput {
  let uv = in.position.xy * stroke.texel;
  let a = in.ends.xy;
  let b = in.ends.zw;
  let dir = direction(a, b);
  let perp = vec2f(-dir.y, dir.x);
  let travelled = max(in.start + dot(uv - a, dir), 0.0);
  let s = dot(uv - a, perp) / stroke.radius;
  let r = stroke.radius * (1.0 - 0.08 * vnoise(vec2f(travelled / stroke.radius * 4.0, 0.5), stroke.seed));
  let d = segment_distance(uv, a, b);
  let inside = 1.0 - smoothstep(r - 1.5 * stroke.texel, r, d);
  if (inside <= 0.0) {
    discard;
  }

  let streak = 0.55 * vnoise(vec2f(s * 14.0, 0.5), stroke.seed)
    + 0.3 * vnoise(vec2f(s * 47.0, 0.5), stroke.seed + 3u)
    + 0.15 * vnoise(vec2f(s * 160.0, 0.5), stroke.seed + 7u);
  let load = streak * (1.0 - 0.45 * smoothstep(0.6, 1.0, abs(s)));

  let drag = stroke.reach * (0.25 + 0.75 * load);
  // 通り道を戻って色を拾うのは、なぞり始めまでにする。その手前の色まで拾うと、
  // へらが触れていない所のえのぐが運ばれてくる。
  let back = min(travelled, drag * 2.0);
  let jitter = hash(vec2i(in.position.xy), stroke.seed + 23u);
  var paint = vec4f(0.0);
  var amount = 0.0;
  var total = 0.0;
  for (var i = 0; i < KNIFE_TAPS; i++) {
    let lag = (f32(i) + jitter) / f32(KNIFE_TAPS) * back;
    let weight = exp(-lag / (drag * 0.6));
    let tap = textureSampleLevel(snapTexture, linearSampler, (uv - dir * lag) / stroke.extent, 0.0);
    paint += paint_weight(tap, weight);
    amount += weight * tap.a;
    total += weight;
  }
  // 油絵の具は厚いので、薄くのびても透けにくくする
  let body = smoothstep(0.04, 0.3, amount / total);

  let base = textureLoad(snapTexture, vec2i(in.position.xy), 0);
  let carry = mix(0.5, 1.0, smoothstep(0.25, 0.65, load)) * inside;
  let carried = paint_weight(vec4f(mixed_paint(paint, max(amount, 1e-5)), 1.0), carry * body);
  let kept = paint_weight(base, 1.0 - carry);
  let alpha = mix(base.a, body, carry);
  let rgb = mixed_paint(carried + kept, max(carry * body + (1.0 - carry) * base.a, 1e-5));
  var color = vec4f(rgb * alpha, alpha);
  let ridge = smoothstep(0.78, 0.92, vnoise(vec2f(s * 190.0, 0.5), stroke.seed + 11u)) * inside;
  let groove = smoothstep(0.8, 0.95, vnoise(vec2f(s * 260.0, 0.5), stroke.seed + 19u)) * inside;
  color = vec4f(color.rgb * (1.0 - 0.18 * ridge), color.a);
  color = vec4f(
    mix(color.rgb, stroke.paper.rgb * color.a, 0.35 * groove * (1.0 - carry * 0.5)),
    color.a,
  );

  var out: KnifeOutput;
  out.color = color;
  out.depth = clamp(d / (stroke.radius * 1.4), 0.0, 1.0);
  return out;
}

@fragment
fn fs_composite_place(@builtin(position) position: vec4f) -> @location(0) vec4f {
  let pixel = vec2i(position.xy);
  let base = textureLoad(snapTexture, pixel, 0);
  let coverage = textureLoad(maskTexture, pixel, 0).r;
  let uv = position.xy * stroke.texel;
  let tone = 0.9 + 0.2 * fbm(uv * 520.0, stroke.seed)
    + 0.08 * (vnoise(uv * 1400.0, stroke.seed + 2u) - 0.5);
  let paint = vec4f(clamp(stroke.color.rgb * tone, vec3f(0.0), vec3f(1.0)), 1.0);
  return mix(base, paint, coverage);
}

fn scratch_height(pixel: vec2i) -> f32 {
  let mask = textureLoad(maskTexture, pixel, 0);
  return mask.g * (1.0 - mask.a) - 0.7 * mask.b;
}

@fragment
fn fs_composite_scratch(@builtin(position) position: vec4f) -> @location(0) vec4f {
  let pixel = vec2i(position.xy);
  let base = textureLoad(snapTexture, pixel, 0);
  let mask = textureLoad(maskTexture, pixel, 0);
  let thick = smoothstep(0.02, 0.5, base.a);
  let shown = mix(stroke.paper.rgb, base.rgb / max(base.a, 1e-4), thick);
  let luma = vec3f(0.299, 0.587, 0.114);
  let line = select(stroke.light.rgb, stroke.color.rgb, dot(shown, luma) > 0.5);
  // 下地と絵の具が近い色だと、下地を見せても溝が見えないので、線の色に寄せて影にする
  let apart = smoothstep(0.08, 0.2, abs(dot(shown, luma) - dot(stroke.paper.rgb, luma)));
  let revealed = mix(mix(shown, line, 0.55), mix(stroke.paper.rgb, shown, 0.12), thick * apart);
  let grain = smoothstep(0.35, 0.65, fbm(position.xy * stroke.texel * 700.0, stroke.seed + 59u));
  let color = mix(base, vec4f(revealed, 1.0), mask.r * mix(0.25 + 0.6 * grain, 1.0, thick));

  let gradient = vec2f(
    scratch_height(pixel + vec2i(1, 0)) - scratch_height(pixel - vec2i(1, 0)),
    scratch_height(pixel + vec2i(0, 1)) - scratch_height(pixel - vec2i(0, 1)),
  ) * 0.5;
  let facing = -dot(gradient, TO_LIGHT) * stroke.radius / stroke.texel * 0.12;
  let relief = clamp(facing, -0.45, 0.4) * mix(0.3, 1.0, thick);
  return vec4f(clamp(color.rgb * (1.0 + relief), vec3f(0.0), vec3f(color.a)), color.a);
}
`;

export const DISPLAY_SHADER = /* wgsl */ `
${NOISE}

struct Display {
  paper: vec4f,
  size: vec2f,
  extent: vec2f,
};

@group(0) @binding(0) var<uniform> display: Display;
@group(0) @binding(1) var paintTexture: texture_2d<f32>;
@group(0) @binding(2) var paintSampler: sampler;

@fragment
fn fs_display(@builtin(position) position: vec4f) -> @location(0) vec4f {
  let uv = position.xy / display.size;
  let paint = textureSampleLevel(paintTexture, paintSampler, uv, 0.0);
  let at = uv * display.extent;
  let alpha = clamp(paint.a, 0.0, 1.0);
  var color = mix(display.paper.rgb, paint.rgb / max(alpha, 1e-4), smoothstep(0.02, 0.5, alpha));
  color *= 0.965 + 0.05 * fbm(at * 260.0, 101u);
  color *= 1.0 + (fbm(at * 9.0, 103u) - 0.5) * 0.05;
  let gray = dot(color, vec3f(0.299, 0.587, 0.114));
  color = mix(vec3f(gray), color, 0.92);
  color += (hash(vec2i(floor(at * 1680.0)), 107u) - 0.5) * 0.025;
  return vec4f(clamp(color, vec3f(0.0), vec3f(1.0)), 1.0);
}
`;
