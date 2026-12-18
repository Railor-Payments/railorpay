import { quickstart } from "@/lib/quickstart";
import { useRef, useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { Link } from "wouter";

const examples = {
  ...quickstart,
  "cURL": [
    'curl https://pay.railor.xyz/api/payments/create \\',
    '  -H "Authorization: Bearer $RAILOR_PAY_SECRET_KEY" \\',
    '  -H "Content-Type: application/json" \\',
    '  -d \x27{"amount":"100.00","currency":"USDC","isTest":true}\x27',
  ].join("\n"),
};

type Language = keyof typeof examples;

export function IntegrationCode() {
  const [language, setLanguage] = useState<Language>("JavaScript");
  const [copied, setCopied] = useState("");
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry])=>{
      if(entry.isIntersecting){
        entry.target.classList.add("visible-code");
        observer.disconnect();
      }
    });
    if(panel.current) observer.observe(panel.current);
    return ()=>observer.disconnect();
  },[]);
  return <div ref={panel} className="pay-code pay-integration-code">
    <div className="pay-code-languages" role="group" aria-label="Integration language">
      {(Object.keys(examples) as Language[]).map(item => <button type="button" key={item} aria-pressed={item === language} onClick={() => {setLanguage(item);setCopied("");}}>{item}</button>)}
    </div>
    <button type="button" onClick={async () => {
      try { await navigator.clipboard.writeText(examples[language]); setCopied("Copied"); }
      catch { setCopied("Select the code to copy"); }
    }} className="pay-code-copy" aria-label="Copy code">{copied === "Copied" ? <Check size={15}/> : <Copy size={15}/>} {copied==="Copied"?"Copied":"Copy"}</button>
    {language !== "cURL" && <div className="sdk-install"><span>Install once</span><code>{language==="Python"?"pip install https://pay.railor.xyz/sdk/railorpay-0.5.0-py3-none-any.whl":"npm install https://pay.railor.xyz/sdk/railorpay-0.5.1.tgz"}</code></div>}
    <pre tabIndex={0} aria-label={language + " checkout example"}><code key={language}>{examples[language].split("\n").map((line, i) => <span style={{display:"block",width:"fit-content"}} className={line.includes("checkout(") ? "sdk-call" : ""} key={i}>{line}</span>)}</code></pre>
    <div className="pay-code-footer">{language === "cURL" ? <Link href="/docs">API reference</Link> : <a download href={language==="Python"?"/sdk/railorpay-0.5.0-py3-none-any.whl":"/sdk/railorpay-0.5.1.tgz"}>Download {language} SDK ↓</a>}<span role="status">{copied}</span></div>
  </div>;
}
