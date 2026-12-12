import React from "react";
import { AbsoluteFill, Composition, Img, interpolate, registerRoot, staticFile, useCurrentFrame, spring } from "remotion";
import { QRCodeSVG } from "qrcode.react";
import { ArrowUpRight, Check, ChevronDown, Copy, Wallet, Link2, ScanLine, Mail, Code2, FileText, Send, ArrowRight, ShieldCheck, Webhook, CircleCheck, LoaderCircle, Lock, Terminal } from "lucide-react";
import { demos } from "./demos.mjs";

const ink="#211d24",muted="#706a74",line="#e8e5e7",green="#0b7653";
const flex={display:"flex",alignItems:"center",gap:14};
const between={...flex,justifyContent:"space-between"};
const box={background:"white",border:"1px solid #e1dce2",borderRadius:28,boxShadow:"0 18px 46px -20px #31182a40",overflow:"hidden"};
const field={...between,border:"2px solid "+line,borderRadius:15,padding:"16px 21px",fontSize:29,fontWeight:550};
const big={fontWeight:660,fontSize:43,letterSpacing:-1.8};
const border="2px solid "+line;
const pct=(f,a,b)=>interpolate(f,[a,b],[0,1],{extrapolateLeft:"clamp",extrapolateRight:"clamp"});
const ease=f=>spring({fps:24,frame:Math.max(0,f),config:{damping:20,stiffness:145}});
const enter=(f,d=0)=>({opacity:pct(f,d,d+7),transform:"translateY("+((1-ease(f-d))*26)+"px)"});
const type=(f,s)=>s.slice(0,Math.round(s.length*pct(f,4,32)));
function Asset({name="usdc.svg",size=36}){return <Img style={{borderRadius:10}} width={size} height={size} src={staticFile("brand/"+name)}/>}
function Chip({children,ok=false}){return <span style={{...flex,gap:8,fontSize:22,fontWeight:600,borderRadius:25,padding:"9px 18px",background:ok?"#def7eb":"#f5f2f4",color:ok?green:muted}}>{ok&&<Check size={22}/>}{children}</span>}
function Row({label,children}){return <div style={{...between,padding:"16px 0",fontSize:27}}><span style={{color:muted}}>{label}</span><span style={{...flex,fontWeight:580}}>{children}</span></div>}
function Action({children,done=false,frame=0}){
 const hit=interpolate(frame,[29,34,39],[1,.965,1],{extrapolateLeft:"clamp",extrapolateRight:"clamp"});
 return <div style={{...flex,justifyContent:"center",borderRadius:15,background:done?"#e2f6ed":ink,color:done?green:"white",fontSize:28,fontWeight:600,height:77,transform:"scale("+hit+")"}}>{done&&<CircleCheck size={31}/>}{children}</div>
}
function Pointer({f,x,y}){
 const a=pct(f,5,29),r=pct(f,33,44);
 return <div style={{position:"absolute",left:x+130*(1-a)**2,top:y+90*(1-a)**2,opacity:pct(f,4,14)*(1-pct(f,40,51)),zIndex:4}}>
 <div style={{position:"absolute",inset:-44,border:"4px solid #996eae",borderRadius:100,width:88,height:88,opacity:r?1-r:0,transform:"scale("+r+")"}}/>
 <svg width="53" height="62" viewBox="0 0 44 52" style={{filter:"drop-shadow(0 3px 5px #1e142557)"}}><path fill="#201c22" stroke="white" strokeWidth="3" d="M3 3L37 29L23 30L32 46L22 50L14 34L3 43Z"/></svg>
 </div>
}
function Checkout({f,step=0}){
 return <div style={{...box,width:884,display:"grid",gridTemplateColumns:"360px auto"}}>
   <div style={{padding:38,background:"#faf8f5",borderRight:border}}>
     <div style={{...flex,fontSize:29,fontWeight:650}}><div style={{borderRadius:50,padding:"7px 16px",background:"#293e35",color:"white",fontFamily:"Georgia"}}>F</div>Forma Studio</div>
     <div style={{marginTop:62,color:muted}}>Design session</div>
     <div style={{...big,fontSize:64,marginTop:10}}>100.00</div>
     <div style={{...flex,marginTop:10}}><Asset/>USDC</div>
   </div>
   <div style={{padding:36}}>
    <div style={{...between,fontWeight:650,fontSize:33}}>Checkout <Lock size={25}/></div>
    <div style={{margin:"23px 0",borderBlock:border}}>
      <Row label="Network"><Asset name="arc-icon.png" size={32}/>Arc</Row>
      <Row label="Wallet">{step===0?"Connect":<span style={enter(f)}>0x71…B827</span>}</Row>
      <Row label="Total">100.00 USDC</Row>
    </div>
    <Action frame={f} done={step===2}>{step===0?<><Wallet/> Connect wallet</>:step===1?"Pay 100.00 USDC":"Payment confirmed"}</Action>
   </div>
 </div>
}
function Links({f,step}){
 if(step===2)return <div style={enter(f)}><Checkout f={f}/></div>;
 return <div style={{...box,width:775,padding:36}}>
  <div style={{...between,...big}}>Payment link <Chip ok={step===1}>{step?"Active":"New"}</Chip></div>
  <div style={{margin:"24px 0 12px",color:muted}}>{step?"Checkout URL":"Amount"}</div>
  <div style={{...field,borderColor:step?line:"#995974",height:82}}>{step?<><Link2/>pay.railor.xyz/checkout/…<Copy/></>:<><span>{type(f,"100.00")}<span style={{color:"#8a3358"}}>|</span></span><div style={flex}><Asset/> USDC <ChevronDown/></div></>}</div>
  <div style={{margin:"8px 0 15px"}}><Row label="Description">Design session</Row></div>
  <Action frame={f} done={step===1&&f>34}>{step===0?<>Create payment link <ArrowRight/></>:f>34?"Link copied":<><Copy/> Copy link</>}</Action>
 </div>
}
function Invoice({f,step}){
 return <div style={{...flex,gap:28}}>
  <div style={{...box,width:580,padding:32}}>
    <div style={between}><b style={big}>Invoice #0042</b><Chip ok={step===2}>{["Draft","Sent","Paid"][step]}</Chip></div>
    <div style={{...between,margin:"26px 0",fontSize:26}}>Forma Studio <ArrowRight/> Haven Co.</div>
    <div style={{borderBlock:border,paddingBlock:23}}>
      <div style={{...between,color:muted,fontSize:22}}>Item <span>USDC</span></div>
      <div style={{...between,marginTop:16,height:38,fontWeight:550}}><span>{step?"Design session":type(f,"Design session")}</span>100.00</div>
    </div>
    <Row label={step===2?"Balance due":"Total"}><Asset/>{step===2?"0.00":"100.00"}</Row>
  </div>
  <div style={{...box,width:375,padding:28,...enter(f)}}>
    {step===2?<CircleCheck size={50} color={green}/>:<Mail size={48} color={muted}/>}
    <div style={{fontSize:30,fontWeight:600,margin:"20px 0 8px"}}>{["Send invoice","Invoice received","Payment received"][step]}</div>
    <div style={{fontSize:23,color:muted,marginBottom:28}}>billing@example.com</div>
    <Action frame={f} done={step===2}>{step===0?<><Send/> Send now</>:step===1?"Pay invoice":"100.00 USDC"}</Action>
  </div>
 </div>
}
function Scan({f,step}){
 if(step===2)return <div style={enter(f)}><Checkout f={f}/></div>;
 const scan=pct(f,0,41);
 return <div style={{...flex,gap:72}}>
  <div style={{...box,textAlign:"center",width:400,padding:24,transform:"rotate(-4deg)"}}>
    <b style={{fontSize:31}}>Forma Studio</b>
    <div style={{marginBlock:20}}><QRCodeSVG value="https://pay.railor.xyz" size={240} fgColor="#1c1820"/></div>
    <div style={{...flex,justifyContent:"center"}}><Asset/>100.00 USDC</div>
  </div>
  <div style={{...box,background:ink,color:"white",width:300,height:460,border:"7px solid #3c353c",borderRadius:46,textAlign:"center",padding:20,transform:"translateY("+(!step?(1-ease(f-5))*160:0)+"px)"}}>
    <div style={{background:"black",width:98,height:22,borderRadius:20,margin:"0 auto 30px"}}/>
    <div style={{...flex,justifyContent:"center"}}><ScanLine/>Scan code</div>
    <div style={{marginBlock:28,padding:17,background:"white",borderRadius:18,position:"relative",overflow:"hidden",height:234}}>
      <QRCodeSVG value="https://pay.railor.xyz" size={199} style={{filter:"blur("+(step?(1-scan)*5:5)+"px)"}}/>
      {step===1&&<div style={{position:"absolute",insetInline:0,height:5,background:"#00bc84",top:scan*220,boxShadow:"0 0 15px #03f9b0"}}/>}
    </div>
    <div style={{fontSize:22,color:"#acf6d9"}}>{step&&scan===1?"Code detected":"Align inside frame"}</div>
  </div>
 </div>
}
function Receipt({f,step}){
 const value=step===0?100:step===1?.5:99.5;
 return <div style={{...box,width:810,padding:"32px 42px"}}>
  <div style={between}><b style={{fontSize:32}}>Payment breakdown</b><Chip ok={step===2}>{step===2?"Settled":"USDC"}</Chip></div>
  <div style={{...flex,marginTop:16,fontSize:62,fontWeight:630,letterSpacing:-2,...enter(f)}}><Asset size={54}/>{value.toFixed(2)} USDC</div>
  <div style={{height:12,background:"#eceaec",borderRadius:9,overflow:"hidden",marginBlock:20}}><div style={{background:step===2?green:ink,height:"100%",width:(step?99.5:100*pct(f,0,34))+"%"}}/></div>
  <Row label="Customer paid">100.00 USDC</Row>
  <div style={{opacity:step?1:.55}}><Row label="Platform fee · 0.5%">{step?"−0.50 USDC":"—"}</Row></div>
  <div style={{borderTop:border,color:step===2?green:ink}}><Row label="Merchant receives">{step===2?"99.50 USDC":"—"}</Row></div>
 </div>
}
function Developer({f,step,api}){
 if(api&&step===2)return <div style={enter(f)}><Checkout f={f}/></div>;
 const lines=api?['import { checkout } from "railorpay";','const url = await checkout("100.00");','console.log(url);']:['payment.confirmed','GET /api/payments/demo_42','Order #0042'];
 return <div style={{...box,width:955,background:"#211f27",color:"#f8f5fc",borderColor:"#504858"}}>
  <div style={{...between,padding:"20px 34px",background:"#322f38"}}><span style={flex}>{api?<Code2/>:<Webhook/>}{api?"checkout.mjs":"Webhook deliveries"}</span><span style={{fontSize:21,color:"#d0c7d5"}}>{api?"Node.js":"Test endpoint"}</span></div>
  <div style={{padding:"24px 36px",font:"30px/1.85 monospace"}}>
   {lines.map((line,i)=><div key={i} style={{...between,color:api?i===1?"#f8bf94":"#eae2f1":i<=step?"#adf4d9":"#a19ca8"}}>
    <span><span style={{color:"#94899b",marginRight:28}}>{i+1}</span>{api&&step===0&&i===1?type(f,line):line}</span>
    {!api&&i<=step&&<span style={{fontSize:23,...enter(i===step?f:24)}}>{["Signed event","200 OK","Paid ✓"][i]}</span>}
   </div>)}
  </div>
  <div style={{padding:"22px 36px",background:"#151419",height:120}}>
    <div style={{...flex,color:"#ac9eb5",fontSize:21}}><Terminal/>{api?"Output":"Delivery log"}</div>
    <div style={{font:"26px monospace",marginTop:16,color:"#aceed3",...enter(f)}}>{api?step?"https://pay.railor.xyz/checkout/demo_42":"$ node checkout.mjs":['Signature verified','status: "confirmed"','Order updated · 100.00 USDC'][step]}</div>
  </div>
 </div>
}
function Scene({index}){
 const frame=useCurrentFrame(),step=Math.floor(frame/60),f=frame%60;
 const View=[Links,Checkout,Scan,Invoice,Receipt,Developer,Developer][index];
 const title=["Payment links","Wallet checkout","QR payments","Invoicing","Settlement","Checkout API","Webhooks"][index];
 const cursor=[[710,477],[835,471],null,[943,416]][index];
 return <AbsoluteFill style={{fontFamily:"Inter, sans-serif",color:ink,fontSize:26,background:["#f2edea","#ebeef3","#e7efe9","#f3efeb","#e7efe9","#ece9f2","#ece9f2"][index]}}>
  <style>{`@font-face{font-family:Inter;src:url(${staticFile("brand/inter.woff2")});font-weight:100 900}*{box-sizing:border-box}`}</style>
  <div style={{...between,padding:"25px 45px",height:87}}>
    <Img src={staticFile("brand/railor-pay.svg")} width={178}/>
    <div style={{...flex,fontSize:23,fontWeight:550}}>{title}<span style={{color:muted}}> / Demo</span></div>
  </div>
  <div style={{...flex,justifyContent:"center",height:505,transform:"scale("+(.98+.02*ease(frame)+frame*.000085)+")"}}><View f={f} step={step} api={index===5}/></div>
  {cursor&&step<2&&<Pointer f={f} x={cursor[0]} y={cursor[1]}/>}
 </AbsoluteFill>
}
function Root(){
 return <>{demos.map((demo,index)=><Composition key={demo.id} id={demo.id} component={Scene} durationInFrames={180} fps={24} width={1152} height={648} defaultProps={{index}}/>)}</>
}
registerRoot(Root);
