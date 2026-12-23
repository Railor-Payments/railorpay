// Renders the hero film. Needs ffmpeg on PATH and a local Chromium.
// node scripts/hero-film/render.mjs <wide|tall> <master.mkv>
// node scripts/hero-film/render.mjs <wide|tall|horizon> still <phase> <out.png>   (horizon.webp is phase .72)
import { spawn } from "node:child_process";
import { once } from "node:events";
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
const here = new URL(".", import.meta.url);
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || "playwright");

const scenes = {
  wide: { w: 1920, h: 1320, u: { hz: .6745, f: .8, h: 1.09, figZ: 25, calm: 1, bare: 0, coin: [40.7, 16.8, 400, 3.2] } },
  tall: { w: 864, h: 1536, u: { hz: .4155, f: .8, h: 1.7, figZ: 30, calm: 0, bare: 0, coin: [50.5, 30.9, 400, 3.8] } },
  horizon: { w: 1920, h: 1200, u: { hz: .66, f: .85, h: 1.3, figZ: 25, calm: .6, bare: 1, coin: [40, 16, 400, 3] } },
};
const [name = "wide", mode, phase, file] = process.argv.slice(2);
const scene = scenes[name], frames = 360, fps = 30;
const samples = Number(process.env.SAMPLES || 20), scale = Number(process.env.SCALE || 1);
const w = Math.round(scene.w * scale / 2) * 2, h = Math.round(scene.h * scale / 2) * 2;

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, headless: true,
  args: ["--headless=new", "--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--force_high_performance_gpu"] });
const page = await browser.newPage();
page.on("console", m => m.type() === "error" && console.error(m.text().slice(0, 2000)));
const shader = await readFile(new URL("film.glsl", here), "utf8"), sky = (await readFile(new URL("sky.png", here))).toString("base64");
await page.evaluate(async ({ shader, sky, w, h, u, samples }) => {
  const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
  const gl = canvas.getContext("webgl2", { preserveDrawingBuffer: true, antialias: false, powerPreference: "high-performance" });
  gl.getExtension("EXT_color_buffer_float"); gl.getExtension("EXT_float_blend"); gl.getExtension("OES_texture_float_linear");
  const make = source => {
    const p = gl.createProgram();
    for (const [type, text] of [[gl.VERTEX_SHADER, "#version 300 es\nin vec2 a;void main(){gl_Position=vec4(a,0.,1.);}"], [gl.FRAGMENT_SHADER, source]]) {
      const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.bindAttribLocation(p, 0, "a"); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return p;
  };
  const target = (tw, th) => { const x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, tw, th, 0, gl.RGBA, gl.HALF_FLOAT, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, x, 0); return { x, f, tw, th }; };
  const film = make(shader);
  const blur = make(`#version 300 es
precision highp float;uniform sampler2D s;uniform vec2 d;uniform float cut;out vec4 o;
void main(){vec2 r=vec2(textureSize(s,0));vec2 u=gl_FragCoord.xy*(cut>0.?4.:1.)/r;vec3 c=vec3(0);float n=0.;for(int i=-14;i<=14;i++){float k=exp(-float(i*i)/70.);vec3 q=texture(s,u+d*float(i)/r).rgb;if(cut>0.)q=min(max(q-cut,0.),3.5);c+=q*k;n+=k;}o=vec4(c/n,1.);}`);
  const finish = make(`#version 300 es
precision highp float;uniform sampler2D s,b;uniform vec2 r;uniform float seed;out vec4 o;
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33+seed);return fract((q.x+q.y)*q.z);}
void main(){vec2 u=gl_FragCoord.xy/r;vec3 c=texture(s,u).rgb+texture(b,u).rgb*.55;
vec3 k=max(c-.62,0.);c=min(c,.62)+.38*(1.-exp(-k/.38));float L=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(L),c,1.06);
c=pow(max(c,0.),vec3(1./2.2));c+=(h(gl_FragCoord.xy)+h(gl_FragCoord.xy+91.)-1.)*(1.6/255.);o=vec4(c,1.);}`);
  const quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const img = new Image(); img.src = "data:image/png;base64," + sky; await img.decode();
  const grad = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, grad); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  const sum = target(w, h), a = target(w >> 2, h >> 2), b = target(w >> 2, h >> 2);
  const at = (p, n) => gl.getUniformLocation(p, n);
  const pass = (p, to, tex, set) => { gl.useProgram(p); gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.f : null); gl.viewport(0, 0, to ? to.tw : w, to ? to.th : h); tex.forEach((x, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x); }); set(p); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  const halton = (i, k) => { let f = 1, r = 0; while (i) { f /= k; r += f * (i % k); i = Math.floor(i / k); } return r; };
  const px = new Uint8Array(4);
  window.draw = async (phase, step) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, sum.f); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE); gl.blendColor(0, 0, 0, 1 / samples);
    for (let i = 0; i < samples; i++) {
      pass(film, sum, [grad], p => {
        gl.uniform2f(at(p, "res"), w, h); gl.uniform2f(at(p, "jitter"), halton(i + 1, 2) - .5, halton(i + 1, 3) - .5);
        gl.uniform1f(at(p, "t"), (phase + step * .5 * (i / samples)) % 1); gl.uniform1i(at(p, "grad"), 0);
        for (const [k, v] of Object.entries(u)) Array.isArray(v) ? gl.uniform4fv(at(p, k), v) : gl.uniform1f(at(p, k), v);
      });
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, new Float32Array(4)); // keep each batch short
    }
    gl.disable(gl.BLEND);
    pass(blur, a, [sum.x], p => { gl.uniform2f(at(p, "d"), 4, 0); gl.uniform1f(at(p, "cut"), .8); gl.uniform1i(at(p, "s"), 0); });
    pass(blur, b, [a.x], p => { gl.uniform2f(at(p, "d"), 0, 1); gl.uniform1f(at(p, "cut"), 0); gl.uniform1i(at(p, "s"), 0); });
    pass(finish, null, [sum.x, b.x], p => { gl.uniform1i(at(p, "s"), 0); gl.uniform1i(at(p, "b"), 1); gl.uniform2f(at(p, "r"), w, h); gl.uniform1f(at(p, "seed"), phase * 7); });
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    return canvas.toDataURL("image/png").slice(22);
  };
  const info = gl.getExtension("WEBGL_debug_renderer_info"); console.log(info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
}, { shader, sky, w, h, u: scene.u, samples });

const frame = async p => Buffer.from(await page.evaluate(([p, s]) => window.draw(p, s), [p, 1 / frames]), "base64");
if (mode === "still") {
  const began = Date.now();
  for (const [i, p] of phase.split(",").entries()) await writeFile(file.replace("#", i), await frame(Number(p)));
  console.log(name, w + "x" + h, ((Date.now() - began) / 1000 / phase.split(",").length).toFixed(1) + "s a frame");
} else {
  // Lossless master. For the web: libx264, preset slow, crf 26 wide and 28 tall, yuv420p, aq-mode 3, faststart, no audio.
  const from = Number(process.env.FROM || 0), to = Number(process.env.TO || frames);
  const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(fps), "-i", "-", "-c:v", "libx264rgb", "-qp", "0", "-preset", "ultrafast", mode], { stdio: ["pipe", "inherit", "inherit"] });
  for (let i = from; i < to; i++) { if (!ff.stdin.write(await frame(i / frames))) await once(ff.stdin, "drain"); if (i % 30 === 0) console.log(name, i); }
  ff.stdin.end(); await once(ff, "close");
}
await browser.close();
