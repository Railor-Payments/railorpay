import {useEffect,useRef,useState} from "react";
import {ArrowLeft,ArrowRight,ArrowUpRight} from "lucide-react";
import {Track} from "@/components/rail/Track";
import "@/styles/bridge.css";
import {usePublicClient,useWriteContract,useSwitchChain} from "wagmi";
import {formatUnits,keccak256,stringToHex,parseEventLogs,type Address,type Hash} from "viem";
import {fundingDomain,fundingQuote,gatewayAbi,usdt,approvalAbi} from "@/lib/bridge/usdtFunding";

type Quote=Awaited<ReturnType<typeof fundingQuote>>;
type Pending={hash:Hash;recipient:string};
const fmt=(n:bigint)=>formatUnits(n,6);

export default function UsdtFunding({gateway,payer,id,chainId,amount,before,back,complete}:{
  gateway:Address;payer:Address;id:string;chainId:number;amount:string;
  before:()=>Promise<void>;back:()=>void;complete:(recipient:string)=>void;
}){
  const client=usePublicClient({chainId:1});
  const {switchChainAsync}=useSwitchChain();
  const {writeContractAsync}=useWriteContract();
  const key=["railorpay-fund",gateway,payer,id,chainId].join(":");
  const [quote,setQuote]=useState<Quote>();
  const [pending,setPending]=useState<Pending|undefined>(()=>{
    try{const saved=JSON.parse(localStorage.getItem(key)||"null");
      if(/^0x[a-f0-9]{64}$/i.test(saved?.hash))return saved;
    }catch{}
  });
  const [step,setStep]=useState("");
  const [error,setError]=useState("");
  const mounted=useRef(true);
  const active=useRef(false);
  useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false}},[]);

  async function run(){
    if(!client || active.current)return;
    active.current=true;
    setError("");
    try{
      let ticket=pending;
      if(!ticket){
        setStep("Checking order");
        await before();
        if(!quote){
          setStep("Getting Uniswap and Circle quotes");
          setQuote(await fundingQuote(client,gateway,payer,id,chainId,amount));
          return;
        }
        const f=quote.request;
        const checkTime=()=>{if(Number(f.deadline)<=Date.now()/1000+20)throw Error("Quote expired. Get a fresh quote.")};
        checkTime();
        setStep("Switching to Ethereum");
        await switchChainAsync({chainId:1});
        const allowance=await client.readContract({address:usdt,abi:approvalAbi,functionName:"allowance",args:[payer,gateway]});
        const approve=async(value:bigint)=>{
          if(!mounted.current)throw Error("Checkout closed.");
          setStep(value===BigInt(0)?"Resetting previous allowance":"Approve the USDT spending limit");
          const hash=await writeContractAsync({chainId:1,account:payer,address:usdt,abi:approvalAbi,functionName:"approve",args:[gateway,value]});
          if((await client!.waitForTransactionReceipt({hash})).status!=="success")throw Error("USDT approval failed.");
        }
        if(allowance!==f.maxUsdt){
          if(allowance>BigInt(0))await approve(BigInt(0));
          checkTime();
          await approve(f.maxUsdt);
        }
        await before();
        checkTime();
        setStep("Confirm swap and bridge");
        const call={address:gateway,account:payer,abi:gatewayAbi,functionName:"fund",args:[f]} as const;
        await client.simulateContract(call);
        if(!mounted.current)return;
        const hash=await writeContractAsync({...call,chainId:1});
        ticket={hash,recipient:quote.recipient};
        setPending(ticket);
        try{localStorage.setItem(key,JSON.stringify(ticket))}catch{}
      }
      setStep("Confirming source transaction");
      const receipt=await client.waitForTransactionReceipt({hash:ticket.hash,timeout:120000});
      if(receipt.status!=="success"){
        setPending(undefined);
        localStorage.removeItem(key);
        throw Error("Source transaction reverted. Review a new quote.");
      }
      const log=parseEventLogs({abi:gatewayAbi,eventName:"FundingInitiated",logs:receipt.logs}).find(l=>
        l.address.toLowerCase()===gateway.toLowerCase() && l.args.payer.toLowerCase()===payer.toLowerCase());
      if(!log || log.args.order!==keccak256(stringToHex("railorpay:"+id)) || log.args.domain!==fundingDomain(chainId))throw Error("Funding event unavailable. Check the source transaction.");
      setStep("Waiting for Circle to deliver USDC");
      for(let i=0;i<60 && mounted.current;i++){
        const result=await fetch("https://iris-api.circle.com/v2/messages/0?transactionHash="+receipt.transactionHash,{cache:"no-store"});
        if(result.ok){
          const data=await result.json();
          const message=data.messages?.find((m:{forwardState?:string;forwardTxHash?:string})=>m.forwardState==="CONFIRMED" && m.forwardTxHash);
          if(message){
            await before();
            if(mounted.current){if(pending)back();else complete(ticket.recipient)}
            return;
          }
        }
        await new Promise(resolve=>setTimeout(resolve,5000));
      }
      throw Error("Delivery still pending. Check this same transfer again later.");
    }catch(e){
      setQuote(undefined);
      setError((e instanceof Error?e.message:"Funding unavailable").split("\n")[0].slice(0,240));
    }finally{active.current=false;setStep("")}
  }
  return <div className="bridge">
    <button type="button" className="bridge-back" disabled={!!step} onClick={back}><ArrowLeft size={16}/>Back to checkout</button>
    <p className="bridge-path"><b>Ethereum USDT</b><ArrowRight size={16}/><b>USDC</b><span>Uniswap v3, then Circle CCTP</span></p>
    {quote && !pending && <dl className="bridge-rows">
      <div><dt>USDT quote</dt><dd className="num">{fmt(quote.price)} USDT</dd></div>
      <div><dt>Maximum debit including 0.5% slippage</dt><dd className="num">{fmt(quote.request.maxUsdt)} USDT</dd></div>
      <div><dt>Circle fee limit included</dt><dd className="num">{fmt(quote.request.maxBridgeFee)} USDC</dd></div>
      <div><dt>Minimum delivery</dt><dd className="num">{amount} USDC</dd></div>
      <div data-stack><dt>Receiving wallet</dt><dd className="mono">{quote.recipient}</dd></div>
    </dl>}
    <p className="bridge-note">Keep ETH for gas. Review your wallet address and spending limit. The swap returns unused USDT. CCTP delivery can outlast the order.</p>
    {pending && <a className="text-link" href={"https://etherscan.io/tx/"+pending.hash} target="_blank" rel="noreferrer">View Ethereum transaction <ArrowUpRight size={16}/></a>}
    <button type="button" className="btn" disabled={!!step||!client} data-busy={!!step} onClick={run}>{step && <Track count={9} run/>}{step || (pending?"Check delivery and return to checkout":quote?"Swap, bridge & pay":"Get USDT quote")}</button>
    {error && <p role="alert" className="bridge-alert">{error}</p>}
  </div>;
}
