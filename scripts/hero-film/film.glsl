#version 300 es
// Railor Pay hero film. A camera glides down a railway line over mirror water at blue hour;
// a giant coin turns on the horizon and lets the sun out. Everything repeats after one loop.
precision highp float;
precision highp int;
out vec4 o;
uniform vec2 res, jitter;
uniform float t;              // loop phase, 0..1
uniform float hz, f, h, figZ; // horizon (0 top..1 bottom), lens, eye height, walker distance
uniform vec4 coin;            // radius, centre height, distance, half thickness
uniform float bare;           // 1 leaves only sky and water, with the sun already down
uniform float calm;           // 0..1, thins clouds where the headline sits
uniform sampler2D grad;       // sky colour by height, sampled from the still artwork

const float T = 12., D = 16.8, PI = 3.14159265, TAU = 6.2831853;
vec3 SUN;
float gTurn, gOut, gHit;      // coin angle, how far the sun is out, coin flash

float h1(float n){ return fract(sin(n * 127.1) * 43758.5453); }
float h2(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p){ vec2 i = floor(p), u = fract(p); u = u*u*u*(u*(u*6.-15.)+10.);
  return mix(mix(h2(i), h2(i+vec2(1,0)), u.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), u.x), u.y); }
// The same noise, repeating every `per` cells in y.
float noiseP(vec2 p, float per){ vec2 i = floor(p), u = fract(p); u = u*u*(3.-2.*u); float a = mod(i.y, per), b = mod(i.y+1., per);
  return mix(mix(h2(vec2(i.x, a)), h2(vec2(i.x+1., a)), u.x), mix(h2(vec2(i.x, b)), h2(vec2(i.x+1., b)), u.x), u.y); }
float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 6; i++){ s += a * noise(p); p = mat2(1.62,1.18,-1.18,1.62) * p + 7.3; a *= .5; } return s; }
float fbmP(vec2 p, float per){ float s = 0., a = .5; for (int i = 0; i < 5; i++){ s += a * noiseP(p, per); p *= 2.; per *= 2.; p.x += 3.7; a *= .5; } return s; }
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

// ---------- Sky ----------
vec3 gradient(float up){ return pow(texture(grad, vec2(.5, clamp(up / (.6745 * .8), .002, .998))).rgb, vec3(2.2)); }
float cloud(vec2 p){ vec2 w = vec2(fbm(p * .7 + 3.1), fbm(p * .7 + 11.7)); return fbm(p + 1.5 * w); }
float field(vec2 p){
  // Two drifting copies, faded in and out half a loop apart, so the loop has no seam.
  float s = 0., n = 0.;
  for (int i = 0; i < 2; i++){
    float k = fract(t + .5 * float(i)), w = .5 - .5 * cos(TAU * k);
    s += w * (cloud(p + vec2(.55, 1.5) * (k - .5) + 19.3 * float(i)) - .5); n += w * w;
  }
  return .5 + s / sqrt(n);
}
vec3 sky(vec3 d, bool fine){
  float up = max(d.y, 0.) / max(length(d.xz), .001);
  float az = atan(d.x, d.z), front = smoothstep(-.35, .8, cos(az));
  vec3 c = gradient(up);
  vec3 back = mix(vec3(.24,.17,.24), vec3(.012,.05,.16), smoothstep(0., .42, up));
  c = mix(back, c, front);
  float a = length(vec2(az - SUN.x, (up - SUN.y) * 1.25));
  c += vec3(1., .33, .07) * (.3 * exp(-a * 6.5) + .05 * exp(-a * 3.)) * front * smoothstep(.42, .0, up);
  c *= mix(1., .72, smoothstep(.1, .5, up));
  if (fine && up > .004) {
    vec2 p = vec2(d.x, d.z) / (d.y + .055);
    float n = field(p * vec2(.42, .82));
    float band = smoothstep(.0, .05, up) * mix(1., .62, smoothstep(.12, .45, up));
    float cut = mix(.5, .57, smoothstep(.06, .4, up));
    float m = smoothstep(cut, cut + .24, n) * band;
    float lit = smoothstep(cut + .02, cut - .02 + .16, n);
    float near = exp(-a * 2.4);
    vec3 low = mix(vec3(.66,.21,.13), vec3(1.25,.52,.19), near), high = vec3(.15,.29,.56);
    vec3 cc = mix(low, high, smoothstep(.05, .36, up));
    vec3 core = mix(vec3(.2,.12,.2), vec3(.06,.12,.27), smoothstep(.03, .3, up));
    cc = mix(cc, core, .62 * smoothstep(cut + .1, cut + .32, n));
    cc *= .8 + .35 * lit;
    m *= 1. - calm * smoothstep(.16, .36, up) * .55;
    c = mix(c, cc, m * .86 * front);
  }
  // Far hills.
  float ridge = .002 + .019 * pow(fbm(vec2(az * 7. + 4., 1.)), 1.6) * smoothstep(.06, .34, abs(az)) + .0022 * noise(vec2(az * 70., 2.));
  vec3 hill = mix(vec3(.035,.07,.17), vec3(.15,.10,.16), exp(-abs(az) * 4.));
  c = mix(c, hill, smoothstep(ridge + .0012, ridge - .0006, up) * front * .9);
  c += vec3(1., .72, .42) * 15. * smoothstep(.0135, .0105, a) * front;
  return c;
}
vec3 soft(vec3 d){ // the sky as rough metal sees it
  float up = max(d.y, 0.) / max(length(d.xz), .001), az = atan(d.x, d.z), front = smoothstep(-.5, 1., cos(az));
  vec3 c = mix(mix(vec3(.3,.24,.3), vec3(.02,.07,.2), smoothstep(0., .8, up)), mix(vec3(1.,.5,.25), vec3(.04,.14,.36), smoothstep(0., .5, up)), front);
  if (d.y < 0.) c = mix(c, vec3(.04,.07,.15), .55);
  return c;
}

// ---------- Coin ----------
float hitCoin(vec3 ro, vec3 rd, out vec3 n, out vec3 q){
  vec3 c = vec3(0., coin.y, coin.z), p = ro - c, r = rd; p.xz = rot(gTurn) * p.xz; r.xz = rot(gTurn) * r.xz;
  float R = coin.x, H = coin.w, best = 1e9; n = vec3(0); if (bare > .5) return best;
  float tz = (-sign(r.z) * H - p.z) / r.z; vec3 a = p + r * tz;
  if (tz > 0. && dot(a.xy, a.xy) < R * R) { best = tz; n = vec3(0, 0, -sign(r.z)); q = a; }
  float A = dot(r.xy, r.xy), B = dot(p.xy, r.xy), C = dot(p.xy, p.xy) - R * R, disc = B * B - A * C;
  if (disc > 0.) { float ts = (-B - sqrt(disc)) / A; vec3 b = p + r * ts; if (ts > 0. && ts < best && abs(b.z) < H) { best = ts; n = vec3(normalize(b.xy), 0.); q = b; } }
  return best;
}
vec3 coinColour(vec3 n, vec3 q, vec3 rd){
  // Both faces read the same way round, so half a turn brings back the first frame.
  float flip = n.z > .5 ? -1. : 1., turn = n.z > .5 ? gTurn - PI : gTurn;
  vec2 fq = vec2(q.x * flip, q.y);
  float R = coin.x, r = length(q.xy) / R, side = 1. - abs(n.z), an = atan(q.y, q.x);
  vec3 alb = vec3(.68, .69, .71), m = n;
  float shade = 1.;
  vec3 brush = normalize(vec3(.82 * flip, .57, 0.));
  if (side > .5) { // reeded edge
    float w = sin(an * 260.); m = normalize(n + vec3(-n.y, n.x, 0.) * w * .75); shade = .55 + .45 * smoothstep(-.9, .5, w);
    shade *= mix(1., .5, smoothstep(.8, 1., abs(q.z) / coin.w)); brush = vec3(0, 0, 1);
  } else {
    float rim = smoothstep(.928, .936, r), lip = smoothstep(.985, 1., r);
    float groove = smoothstep(.018, 0., abs(r - .925));
    vec2 b = rot(-.61) * fq / R;
    float sc = noise(b * vec2(6., 210.)) * .5 + noise(b * vec2(11., 460.) + 9.) * .5;
    float wide = noise(b * vec2(2.2, 44.) + 4.);
    alb *= mix(.78 + .3 * sc + .09 * (wide - .5), 1.16, rim);
    m = normalize(n + vec3(q.xy / R, 0.) * (lip * .8 - groove * .55) + .05 * (sc - .5) * vec3(-.57 * flip, .82, 0.));
    shade = 1. - .6 * groove;
  }
  mat2 back = rot(-gTurn);
  m.xz = back * m.xz; brush.xz = back * brush.xz;
  vec3 across = normalize(cross(brush, m)), rf = reflect(rd, m), c = vec3(0); float sum = 0.;
  for (int i = -4; i <= 4; i++){ float k = float(i) * .2, w = exp(-k * k * 2.); c += w * soft(normalize(rf + across * k)); sum += w; }
  c = c / sum * alb * .95;
  float low = 1. - clamp((q.y + coin.y) / (coin.x * 1.5), 0., 1.);
  c += alb * (vec3(.10,.115,.14) + vec3(.62,.29,.12) * .6 * low * low);
  // A band of light crosses the brushed face as it turns.
  vec2 e = rot(.5) * fq / R; float s = e.x - (turn * 1.9 - .25);
  c += vec3(1., .82, .62) * alb * (.5 * exp(-s * s * 7.) + .1 * exp(-s * s * 1.2)) * step(side, .5);
  c += vec3(1., .5, .2) * .7 * pow(clamp(1. - abs(dot(m, -rd)), 0., 1.), 3.);
  c *= shade;
  return c + vec3(1., .78, .5) * gHit * (.16 + 1.1 * smoothstep(.9, 1., r));
}

// ---------- Line and walker ----------
float box(vec3 p, vec3 b, float r){ vec3 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.) - r; }
float cap(vec3 p, vec3 a, vec3 b, float r){ vec3 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0., 1.)) - r; }
float cone(vec3 p, vec3 a, vec3 b, float r, float s){ vec3 pa = p - a, ba = b - a; float k = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.); return (length(pa - ba * k) - mix(r, s, k)) * .9; }
float smin(float a, float b, float k){ float x = clamp(.5 + .5 * (b - a) / k, 0., 1.); return mix(b, a, x) - k * x * (1. - x); }
vec2 track(vec3 p){
  float z = p.z + D * t, i = mod(floor(z / .6), 28.), c = mod(z, .6) - .3, x = abs(p.x) - .75;
  float sx = p.x < 0. ? 17. : 0.;
  float rail = min(box(vec3(x, p.y - .163, 0.), vec3(.036, .02, 1.), .011), min(box(vec3(x, p.y - .1, 0.), vec3(.009, .06, 1.), .002), box(vec3(x, p.y - .045, 0.), vec3(.066, .009, 1.), .004)));
  float lift = .012 * h1(i + 3.), lean = (h1(i + 40.) - .5) * .05;
  vec3 s = vec3(p.x - (h1(i + 9.) - .5) * .12, p.y + .026 - lift, c + p.x * lean);
  float wood = box(s, vec3(1.28 + .07 * h1(i + 5.), .035, .115), .012);
  float plate = box(vec3(x, p.y - .034, c), vec3(.16, .014, .085), .004);
  float bolt = min(length(vec3(abs(x) - .115, p.y - .058, abs(c) - .045)) - .021, box(vec3(abs(x) - .085, p.y - .066, c), vec3(.034, .012, .03), .006));
  vec2 r = vec2(rail, 1.); if (wood < r.x) r = vec2(wood, 2.); if (plate < r.x) r = vec2(plate, 3.); if (bolt < r.x) r = vec2(bolt, 3.);
  return r;
}
float walker(vec3 p){
  float w = TAU * 11. * t; p.z -= figZ; p.x += .02 * sin(w); p.y -= .045 + .022 * cos(2. * w); p.x /= 1.; 
  float d = 1e9;
  for (int i = 0; i < 2; i++){
    float s = i == 0 ? 1. : -1., a = .46 * sin(w) * s, k = .12 + .62 * max(0., cos(w) * s);
    vec3 hip = vec3(.085 * s, .88, 0.), knee = hip + .43 * vec3(0., -cos(a), sin(a)), foot = knee + .42 * vec3(0., -cos(a - k), sin(a - k));
    d = min(d, cone(p, hip, knee, .092, .066)); d = smin(d, cone(p, knee, foot, .066, .047), .03); d = min(d, cap(p, foot + vec3(0., -.015, 0.), foot + vec3(0., -.02, .14), .042));
    float b = -.36 * sin(w) * s; vec3 sh = vec3(.2 * s, 1.4, 0.), el = sh + .29 * vec3(.12 * s, -cos(b), sin(b)), hand = el + .26 * vec3(-.02 * s, -cos(b + .3), sin(b + .3));
    d = smin(d, cone(p, sh, el, .068, .056), .03); d = smin(d, cone(p, el, hand, .055, .042), .02);
  }
  vec3 q = p; q.z *= 1.35; float sway = .03 * sin(w);
  float coat = cone(q, vec3(0., 1.38, 0.), vec3(sway, .74, 0.), .17, .215);
  coat = smin(coat, cap(q, vec3(-.13, 1.39, 0.), vec3(.13, 1.39, 0.), .085), .09);
  d = smin(d, coat, .035);
  d = smin(d, cap(p, vec3(0., 1.45, 0.), vec3(0., 1.55, .01), .06), .05);
  d = min(d, length((p - vec3(0., 1.655, .012)) * vec3(1.1, .92, 1.)) - .108);
  return min(d, box(p - vec3(0., 1.2, -.19), vec3(.135, .2, .07), .05));
}
float pulseAt(float k0){ float k = (t * T - k0) / 2.6; return k < 0. || k > 1. ? -1. : 5. * exp(k * 4.4); }
vec3 pulse(float z){
  vec3 c = vec3(0);
  for (int i = 0; i < 3; i++){ float at = pulseAt(i == 0 ? .5 : i == 1 ? 4.4 : 8.6); if (at < 0.) continue;
    float head = z - at, L = .1 * at + .2, tail = head < 0. ? exp(head / (L * 2.2)) : exp(-head / (L * .12)); c += vec3(1., .82, .56) * tail * smoothstep(5., 11., at); }
  return c;
}
vec3 normalOf(vec3 p, float e, bool man){
  vec2 k = vec2(1, -1) * e; 
  #define M(v) (man ? walker(v) : track(v).x)
  return normalize(k.xyy * M(p + k.xyy) + k.yyx * M(p + k.yyx) + k.yxy * M(p + k.yxy) + k.xxx * M(p + k.xxx));
}
// Marches the thin slab the line lives in, and a box around the walker.
float trace(vec3 ro, vec3 rd, float far, out float id){
  float best = 1e9; id = 0.; if (bare > .5) return best;
  float a = 0., b = far;
  if (abs(rd.y) > 1e-5) { float t0 = (.2 - ro.y) / rd.y, t1 = (-.03 - ro.y) / rd.y; a = max(0., min(t0, t1)); b = min(far, max(t0, t1)); } 
  if (abs(rd.x) > 1e-6) { float u0 = (-1.5 - ro.x) / rd.x, u1 = (1.5 - ro.x) / rd.x; a = max(a, min(u0, u1)); b = min(b, max(u0, u1)); } else if (abs(ro.x) > 1.5) b = -1.;
  b = min(b, 170.);
  if (a < b) { float s = a + .001; for (int i = 0; i < 110; i++){ vec3 p = ro + rd * s; vec2 d = track(p); if (d.x < .00035 * (1. + s * .35)) { best = s; id = d.y; break; } s += max(d.x * .82, .0006); if (s > b) break; } }
  vec3 c = vec3(0., .95, figZ), oc = ro - c; float B = dot(oc, rd), C = dot(oc, oc) - 1.15 * 1.15, disc = B * B - C;
  if (disc > 0.) { float s = max(0., -B - sqrt(disc)), e = -B + sqrt(disc); if (e > 0.) for (int i = 0; i < 70; i++){ float d = walker(ro + rd * s); if (d < .002) { if (s < best && s < far) { best = s; id = 9.; } break; } s += d * .85; if (s > e) break; } }
  return best;
}
vec3 ambient(vec3 n){ return mix(vec3(.05,.07,.13), vec3(.12,.26,.52), .5 + .5 * n.y) + vec3(.85,.34,.13) * .55 * pow(max(0., n.z * .8 + .2), 1.5) * (1. - .6 * abs(n.y)); }
vec3 surface(vec3 p, vec3 rd, float s, float id){
  if (id > 8.) {
    vec3 n = normalOf(p, .003, true); float rim = pow(1. - max(0., dot(n, -rd)), 3.);
    vec3 alb = p.y > 1.58 ? vec3(.05,.035,.035) : (abs(p.x) < .14 && p.y > 1. && n.z < -.4) ? vec3(.09,.12,.19) : p.y < .78 ? vec3(.025,.032,.055) : vec3(.045,.075,.15);
    return alb * ambient(n) * 1.5 + rim * (vec3(1.,.5,.24) * (.22 + .9 * gOut) + vec3(.05,.08,.14));
  }
  vec3 n = normalOf(p, .0012 + s * .0002, false); vec3 w = vec3(p.x, p.y, p.z + D * t);
  if (id < 1.5) {
    float top = smoothstep(.172, .180, p.y) * smoothstep(.5, .9, n.y);
    float grime = fbmP(vec2(w.x * 60., w.z / D * 56.), 56.);
    vec3 rust = mix(vec3(.05,.026,.018), vec3(.13,.07,.045), grime) * ambient(n) * 1.5;
    float fr = pow(1. - max(0., dot(n, -rd)), 5.);
    rust += .22 * fr * soft(reflect(rd, n));
    vec3 m = normalize(n + vec3((grime - .5) * .05, 0., 0.)), r = reflect(rd, m); r.y = abs(r.y);
    vec3 pol = sky(r, false) * (.62 + .3 * grime) + .05;
    vec3 q, cn; if (hitCoin(p, r, cn, q) < 1e8) pol = mix(pol, coinColour(cn, q, r), .8);
    vec3 c = mix(rust, pol, top);
    return c + pulse(p.z) * (2.3 * top + .05);
  }
  if (id < 2.5) {
    float g = fbmP(vec2(w.x * 3.2, w.z / D * 700.), 700.), wet = smoothstep(.034, .012, p.y);
    vec3 alb = mix(vec3(.06,.045,.04), vec3(.17,.13,.115), g) * mix(1., .45, wet);
    vec3 r = reflect(rd, normalize(n + vec3(0., 0., (g - .5) * .25))); r.y = abs(r.y);
    return alb * ambient(n) * 1.25 + soft(r) * (.05 + .55 * pow(1. - max(0., dot(n, -rd)), 5.)) * mix(.4, 1., wet) + pulse(p.z) * .1 * exp(-abs(abs(p.x) - .75) * 5.);
  }
  vec3 r = reflect(rd, n); r.y = abs(r.y);
  return vec3(.07,.045,.035) * ambient(n) * 1.4 + soft(r) * .1 + pulse(p.z) * .16;
}

// ---------- Water ----------
vec2 slope(vec2 p, float s){
  vec2 g = vec2(0); float zz = p.y + D * t;
  for (int i = 0; i < 16; i++){
    float n = float(i), m = floor(3. + pow(n, 1.55) * 1.25), kz = TAU * m / D * (h1(n + 2.) > .32 ? 1. : -1.), kx = (h1(n * 3.1 + 7.) - .5) * 2.4 * abs(kz) * .8;
    float k = length(vec2(kx, kz)), w = floor(sqrt(9.8 * k * .18) * T / TAU * .55 + 1.) * TAU / T, amp = .0042 / (1. + .12 * n);
    amp *= smoothstep(1.6, .5, k * s * .0011);
    g += vec2(kx, kz) / k * amp * cos(kx * p.x + kz * zz - w * t * T + h1(n + 50.) * TAU);
  }
  return g;
}
vec3 beyond(vec3 ro, vec3 rd){
  vec3 n, q; if (hitCoin(ro, rd, n, q) < 1e8) return coinColour(n, q, rd);
  return sky(rd, true);
}
vec3 water(vec3 p, vec3 rd, float s){
  float zz = p.z + D * t; vec2 w = vec2(p.x, zz);
  float fine = fbmP(vec2(p.x * 7., zz / D * 118.), 118.);
  float crust = smoothstep(.6, .8, fbmP(vec2(p.x * 1.1, zz / D * 18.), 18.) * .7 + fine * .34) * .16;
  vec2 g = slope(p.xz, s) * (1. - .7 * crust) + (fine - .5) * .003 * smoothstep(40., 4., s);
  vec3 n = normalize(vec3(-g.x, 1., -g.y)), r = reflect(rd, n); r.y = max(r.y, .0015); r = normalize(r);
  float fr = .03 + .97 * pow(1. - max(0., dot(n, -rd)), 4.2);
  float id, u = trace(p + vec3(0., .0015, 0.), r, 1e3, id);
  vec3 c = u < 1e8 ? surface(p + r * u, r, s + u, id) : beyond(p, r);
  vec3 bed = mix(vec3(.010,.032,.085), vec3(.03,.07,.145), fbmP(vec2(p.x * .9, zz / D * 15.), 15.)) * 1.15;
  bed += pulse(p.z) * vec3(.5,.4,.28) * .12 * exp(-abs(abs(p.x) - .75) * 6.);
  c = mix(bed, c, mix(fr, 1., .16));
  vec3 salt = mix(vec3(.17,.24,.38), vec3(.5,.4,.4), exp(-abs(p.x) * .02) * .25) * (.55 + .7 * fine) + vec3(1.,.45,.2) * .18 * gOut;
  return mix(c, salt, crust * .62 * smoothstep(90., 14., s));
}

void main(){
  SUN = bare > .5 ? vec3(0., -.012, 1.) : vec3(.052, .013, 1.);
  gTurn = PI * (t - .5 / PI * .55 * sin(TAU * t) * 1.); // slower near face-on, half a turn per loop
  float half_ = coin.x * abs(cos(gTurn)) + coin.w * abs(sin(gTurn)), edge = SUN.x * coin.z;
  gOut = smoothstep(edge * 1.25, edge * .7, half_);
  if (bare > .5) gOut = .55;
  gHit = 0.; for (int i = 0; i < 3; i++){ float k = t * T - (i == 0 ? .5 : i == 1 ? 4.4 : 8.6) - 2.45; if (k > 0.) gHit += (1. - exp(-k * 14.)) * exp(-k * 2.6); }
  gHit *= smoothstep(1., .97, t);
  vec2 v = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y); v = (v + jitter) / res;
  vec3 ro = vec3(0., h + .008 * sin(TAU * t * 5.), 0.), rd = normalize(vec3((v.x - .5) * res.x / res.y * f, (hz - v.y) * f, 1.));
  float far = rd.y < -1e-4 ? ro.y / -rd.y : 1e9, id, s = trace(ro, rd, far, id);
  vec3 c, cn, cq; float cs = hitCoin(ro, rd, cn, cq);
  if (cs < min(s, far)) c = coinColour(cn, cq, rd);
  else if (s < 1e8) c = surface(ro + rd * s, rd, s, id);
  else if (far < 1e8 && far < 3500.) c = water(ro + rd * far, rd, far);
  else c = beyond(ro, rd);
  // Glare from the sun once it clears the coin.
  vec2 sp = vec2((v.x - .5) * res.x / res.y * f - SUN.x, (hz - v.y) * f - SUN.y); float a = length(sp);
  c += gOut * (s < 1e8 ? .3 : 1.) * (vec3(1.,.5,.2) * (.5 * exp(-a * 13.) + .13 * exp(-a * 5.)) + vec3(1.,.75,.5) * .5 * exp(-abs(sp.y) * 190.) * exp(-abs(sp.x) * 6.));
  o = vec4(min(c, 24.), 1.);
}
