import {useState} from "react";
import {QRCodeSVG} from "qrcode.react";
import {ArrowLeft, Copy, ScanLine} from "lucide-react";
import "./scan-checkout.css";

export function ScanCheckout({id,amount,name,network,back,offline}:{
 id:string;amount:string;name:string;network:string;back:()=>void;offline:boolean
}){
 const [message,setMessage]=useState("");
 const url=new URL("/checkout/"+encodeURIComponent(id),location.origin).href;
 const local=["127.0.0.1","localhost","[::1]"].includes(location.hostname);
 async function copy(){
   try{await navigator.clipboard.writeText(url);setMessage("Checkout link copied.")}
   catch{setMessage(url)}
 }
 return <section className="scan-checkout">
   <button type="button" onClick={back}><ArrowLeft size={16}/>Pay on this device</button>
   <h2>Scan to pay</h2>
   <p>Scan with your phone’s camera or wallet browser. Check the recipient and amount before approving.</p>
   <div className="scan-paper">
     <strong>{name}</strong>
     <QRCodeSVG value={url} size={216} level="M" marginSize={4} title="Open this Railor Pay checkout on your phone"/>
     <b>{amount}</b><span>{network}</span>
   </div>
   <p role="status">{offline?"Reconnecting to payment status…":local?"Local preview. This address only works on this computer.":"Waiting for payment. This screen updates after confirmation."}</p>
   <button type="button" onClick={copy}><Copy size={15}/>Copy checkout link</button>
   <small role="status">{message}</small>
 </section>
}
export function ScanButton({onClick}:{onClick:()=>void}){
 return <button type="button" className="scan-choice" onClick={onClick}><ScanLine size={19}/>Scan to pay</button>
}
