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
  let r = stroke.radius
    * (0.88 + 0.2 * vnoise(uv * 31.0, stroke.seed) + 0.05 * vnoise(uv * 260.0, stroke.seed + 1u));
  let d = segment_distance(uv, in.ends.xy, in.ends.zw);
  return vec4f(1.0 - smoothstep(r - 2.5 * stroke.texel, r, d), 0.0, 0.0, 0.0);
}

@fragment
fn fs_mask_scratch(in: Segment) -> @location(0) vec4f {
  let uv = in.position.xy * stroke.texel;
  let d = segment_distance(uv, in.ends.xy, in.ends.zw);
  let r = stroke.radius;
  return vec4f(1.0 - smoothstep(r - stroke.texel, r + stroke.texel, d), 0.0, 0.0, 0.0);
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
  var gathered = vec4f(0.0);
  var total = 0.0;
  for (var i = 0; i < KNIFE_TAPS; i++) {
    let lag = (f32(i) + jitter) / f32(KNIFE_TAPS) * back;
    let weight = exp(-lag / (drag * 0.6));
    gathered += weight * textureSampleLevel(snapTexture, linearSampler, (uv - dir * lag) / stroke.extent, 0.0);
    total += weight;
  }
  gathered /= total;
  // 油絵の具は厚いので、薄くのびても透けにくくする
  let body = smoothstep(0.04, 0.3, gathered.a);
  let carried = vec4f(gathered.rgb / max(gathered.a, 1e-4) * body, body);

  let base = textureLoad(snapTexture, vec2i(in.position.xy), 0);
  let carry = mix(0.5, 1.0, smoothstep(0.25, 0.65, load)) * inside;
  var color = mix(base, carried, carry);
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

@fragment
fn fs_composite_scratch(@builtin(position) position: vec4f) -> @location(0) vec4f {
  let pixel = vec2i(position.xy);
  let base = textureLoad(snapTexture, pixel, 0);
  let coverage = textureLoad(maskTexture, pixel, 0).r;
  let uv = position.xy * stroke.texel;
  let shown = mix(stroke.paper.rgb, base.rgb / max(base.a, 1e-4), smoothstep(0.02, 0.5, base.a));
  let bright = dot(shown, vec3f(0.299, 0.587, 0.114)) > 0.5;
  let line = select(stroke.light.rgb, stroke.color.rgb, bright);
  let strength = coverage * (0.7 + 0.3 * vnoise(uv * 300.0, stroke.seed)) * 0.85;
  return mix(base, vec4f(line, 1.0), strength);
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
