import { useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import "./hero-stack.css";
import { TokenLogo } from "@/components/TokenLogo";
import { ArrowDownLeft, Check, Radio } from "lucide-react";

export function HeroPreview() {
  const [front,select]=useState("receipt");
  const dragging=useRef(false);
  const reduce=useReducedMotion();
  function layer(name:string, angle:number){
    const active = name===front;
    return {
      drag:true as const, dragConstraints:{left:0,right:0,top:0,bottom:0},
      dragElastic:.62,dragMomentum:false,dragSnapToOrigin:true,
      dragTransition:{bounceStiffness:350,bounceDamping:26},
      onPointerDown:()=>{dragging.current=false},
      onDragStart:()=>{dragging.current=true;select(name)},
      onClick:(e:React.MouseEvent)=>{if(!dragging.current || e.detail===0)select(active?(name==="card"?"receipt":"card"):name)},
      initial:false as const,
      animate:{rotate:angle,scale:active?1:.97},
      whileHover:reduce?{}:{scale:active?1.025:1},
      whileDrag:{scale:reduce?1:1.055,rotate:reduce?angle:angle*.35,zIndex:4},
      transition:{type:"spring" as const,damping:24,stiffness:290},
      style:{zIndex:active?2:1,touchAction:"none" as const}
    }
  }
  return <figure className="rp-art" aria-label="Example receipt for a 250 USDC payment on Arc">
    <motion.button type="button" className="rp-plate" {...layer("card",12)} aria-label="Drag the Railor Pay card or click to swap layers">
      <svg viewBox="0 0 440 290" preserveAspectRatio="none">
        {Array.from({length: 95}, (_, i) => <path key={i} d={`M-30 ${60+i*3} C160 ${420-i*5} 260 ${-180+i*5} 470 ${25+i*3}`} />)}
      </svg>
      <img src="/brand/railor-pay-light.svg" width="128" height="29" draggable="false" alt=""/><Radio/>
      <span className="plate-detail">DEMO &nbsp; / &nbsp; ARC <b>•••• 5042</b></span>
    </motion.button>
    <motion.div className="rp-slip" {...layer("receipt",-5)} role="button" tabIndex={0}
      aria-label="Sample receipt for 250 USDC. Drag or press Enter to swap layers"
      onKeyDown={e=>{if(e.key===" "||e.key==="Enter"){e.preventDefault();select(front==="receipt"?"card":"receipt")}}}>
      <div><span><ArrowDownLeft size={19}/> Payment received</span><Check size={16}/></div>
      <strong>250.00 <small><TokenLogo currency="USDC"/> USDC</small></strong>
      <dl><dt>Network</dt><dd>Arc</dd><dt>Processing fee</dt><dd>1.25 USDC</dd>
        <dt>You receive</dt><dd>248.75 USDC</dd></dl>
      <figcaption>Sample receipt <i /></figcaption>
    </motion.div>
    <button type="button" className="swap-hint" onClick={()=>select(front==="receipt"?"card":"receipt")}>↔ &nbsp; Drag or tap to swap</button>
  </figure>
}
