// Render a seamless, silent Railor Pay background. Requires ffmpeg on PATH.
// node scripts/render-hero.mjs [preview]
import { spawn } from "node:child_process";
import { once } from "node:events";
const { sin, cos, PI, pow, exp, abs, min, max } = Math;
const tau = 2*PI;
const preview = process.argv.includes('preview');
const clamp = n => max(0,min(1,n));
const glow = n => exp(-n*n);

// Each fold has a soft reflected band, a polished rim and fine engraved lines.
function frame(w,h,t,mobile) {
  const pixels = new Uint8ClampedArray(w*h*3);
  for(let i=0;i<w;i++){
    const x=mobile ? .38+.55*i/w : i/w;
    const light=.65+.23*sin(t+1.5*x)+.12*cos(9*x-t);
    const horizon=.69-.56*x+.19*sin(4*x+.42*sin(t))+.06*sin(8*x-t);
    for(let j=0;j<h;j++){
      const a=(j*w+i)*3;
      const lum=glow((j/h-horizon)*2.7)*light*pow(x,.7);
      pixels[a]=18+165*lum;
      pixels[a+1]=10+41*lum;
      pixels[a+2]=24+36*lum;
    }
    for(let k=0;k<5;k++){
      const phase=t+.72*k;
      const u=x+.055*sin(phase);
      const bend=.5+.5*cos(5*u+.7*k+.5*sin(t));
      const y0= .74-.76*x+.106*k + (.14+.05*cos(k))*sin(5.6*u+.59*k-.38*sin(phase)) + .075*sin(8*x+phase);
      const width=.12+.23*bend;
      const sheen=pow(.5+.5*sin(7*x-2*t+1.45*k),4);
      const warm=.48+.52*pow(.5+.5*cos(6*x+.95*k-t),2);
      const gain=(.18+.82*x)*(.86+.14*sin(k+3*x));
      const top=mobile ? .16+y0*.88 : y0;
      for(let j=max(0,Math.floor(top*h));j<h;j++){
        const z=(j/h-top)/width;
        const a=(j*w+i)*3;
        const edge=exp(-z*52);
        const band=glow((z-.115-.115*sin(phase+4*x))*4.2);
        const glint=glow((z-.04-.19*bend)*15)*sheen;
        const groove=pow(.5+.5*cos(105*z+3*sin(t+5*x)),7)*exp(-z*1.55);
        const copper=gain*(.75*exp(-z*2.7)+.54*band+.32*groove);
        const reflection=gain*(edge*(.4+1.6*sheen)+glint*.93+band*sheen*.43);
        const opacity=clamp((j-top*h)*.7+.35);
        const blend=(v,c)=>v+(c-v)*opacity;
        pixels[a]=blend(pixels[a],16+223*copper+291*reflection);
        pixels[a+1]=blend(pixels[a+1],7+78*copper*warm+187*reflection);
        pixels[a+2]=blend(pixels[a+2],21+38*copper+133*reflection);
      }
    }
  }
  return pixels;
}
for(const [w,h,suffix] of [[1600,900,""],[720,1280,"-m"]]){
  const base="public/brand/pay-flow"+suffix;
  const args=["-hide_banner","-loglevel","error","-y","-f","rawvideo","-pixel_format","rgb24","-video_size",w+"x"+h,"-framerate","24","-i","-"];
  const encode=spawn("ffmpeg",[...args,...(preview ? ["-frames:v","1","-q:v","4",base+".jpg"] : ["-an","-c:v","libx264","-threads","4","-preset","medium","-crf","22","-pix_fmt","yuv420p","-movflags","+faststart",base+".mp4"])],{stdio:["pipe","inherit","inherit"]});
  const done=once(encode,"close");
  for(let n=0;n<(preview?1:288);n++){
    if(!encode.stdin.write(frame(w,h,tau*n/288,!!suffix)))await once(encode.stdin,"drain");
  }
  encode.stdin.end();
  if((await done)[0])throw Error("Encoding failed");
}
