import { useEffect, useState } from "react";
import { Player } from "@remotion/player";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";

const preference = "(prefers-reduced-motion: reduce)";
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

function useMotionAllowed() {
  const [allowed, setAllowed] = useState(() => !window.matchMedia(preference).matches);
  useEffect(() => {
    const query = window.matchMedia(preference);
    const update = () => setAllowed(!query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return allowed;
}

const rails = [
  "M -44 330 C 152 365 124 175 360 142 S 490 46 625 31",
  "M -44 364 C 170 390 150 191 380 158 S 507 76 625 66",
  "M -44 399 C 187 416 178 207 400 175 S 528 107 625 101",
  "M -44 434 C 204 446 205 227 420 194 S 547 138 625 135",
];

function RailLines({ frame }: { frame: number }) {
  return <svg className="pay-hero-svg" viewBox="0 0 1160 450" fill="none" aria-hidden="true">
    <g>
      {[false, true].map(reverse => <g key={String(reverse)} transform={reverse ? "translate(1160 450) rotate(180)" : undefined}>
        {rails.map((path, index) => {
          const start = index * 4 + (reverse ? 10 : 0);
          const progress = interpolate(frame, [start, start + 50], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
          return <g key={path}>
            <path d={path} pathLength="1" stroke="currentColor" opacity={.19 - index * .035}/>
            <path d={path} pathLength="1" stroke={index === 0 ? "#e9562a" : "#a1727d"} opacity={index === 0 ? .83 : .35} strokeWidth={index === 0 ? 2 : 1}
              strokeDasharray=".1 1.2" strokeDashoffset={.1 - progress}/>
          </g>;
        })}
      </g>)}
    </g>
  </svg>;
}

function RailComposition() {
  const frame = useCurrentFrame();
  return <AbsoluteFill><RailLines frame={frame}/></AbsoluteFill>;
}

export function HeroRails() {
  const animate = useMotionAllowed();
  return <div className="pay-hero-rails" aria-hidden="true">{animate ?
    <Player component={RailComposition} compositionWidth={1160} compositionHeight={450}
      fps={30} durationInFrames={78} autoPlay controls={false} numberOfSharedAudioTags={0}
      style={{ width: "100%", height: "100%", pointerEvents: "none" }}/>
    : <RailLines frame={78}/>}</div>;
}

function ReceiptArtwork({ progress }: { progress: number }) {
  return <svg viewBox="0 0 76 76" width="100%" height="100%" fill="none" aria-hidden="true">
    <circle cx="38" cy="38" r="34" fill="#e7f4e9"/>
    <circle cx="38" cy="38" r="29" stroke="#3e805a" strokeOpacity=".45" strokeWidth="1.5"
      pathLength="1" strokeDasharray="1" strokeDashoffset={1 - progress} transform="rotate(-90 38 38)"/>
    <path d="m25 38 9 9 17-19" stroke="#176344" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"
      pathLength="1" strokeDasharray="1" strokeDashoffset={1 - progress}/>
  </svg>;
}

function ReceiptComposition() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const progress = interpolate(frame, [0, .68 * fps], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  return <AbsoluteFill><ReceiptArtwork progress={progress}/></AbsoluteFill>;
}

export function ReceiptSeal() {
  const animate = useMotionAllowed();
  return <div className="checkout-seal" aria-hidden="true">{animate ?
    <Player component={ReceiptComposition} compositionWidth={76} compositionHeight={76}
      fps={30} durationInFrames={26} autoPlay controls={false} numberOfSharedAudioTags={0}
      style={{ width: "100%", pointerEvents: "none" }}/>
    : <ReceiptArtwork progress={1}/>}</div>;
}
