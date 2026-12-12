export function TokenLogo({currency,size=20}:{currency:string;size?:number}) {
  if(currency!=="USDC" && currency!=="EURC") return null;
  return <img className="rp-token" src={"/brand/"+currency.toLowerCase()+".svg"} width={size} height={size} alt="" aria-hidden="true"/>;
}