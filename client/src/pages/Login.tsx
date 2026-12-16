import { useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import { Card, CardContent } from "@/components/ui/card";
import { Wallet, Loader2, CheckCircle2, Circle, Lock } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAccount, useSignMessage } from "wagmi";
import { ConnectWalletButtonCustom } from "@/components/ConnectWalletButton";
import { useWalletProviderReady } from "@/lib/WalletProviderContext";
import "./workspace.css";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useTestMode } from "@/hooks/useTestMode";
import { useLogo } from "@/hooks/useTheme";

/**
 * Login Content
 */
function LoginContent() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { setTestMode } = useTestMode();

  const [showSuccess, setShowSuccess] = useState(false);
  const [referralCode, setReferralCode] = useState<string>("");
  const [referralCodeError, setReferralCodeError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const fromUrl = params.get("invite") || params.get("ref");
      if (fromUrl && /^[A-Z0-9]{4,20}$/i.test(fromUrl)) {
        setReferralCode(fromUrl.toUpperCase());
      }
    }
  }, []);

  // Clear logout flag if present
  useEffect(() => {
    const justLoggedOut = sessionStorage.getItem("logout");
    if (justLoggedOut) {
      sessionStorage.removeItem("logout");
    }
  }, []);

  // useAccount hook - will only work when WagmiProvider is ready
  const { address, isConnected } = useAccount();

  // Authenticate with wallet address and signature
  const walletAuthMutation = useMutation({
    retry: false,
    mutationFn: async ({
      address,
      signature,
      message,
      referralCode: code,
    }: {
      address: string;
      signature: string;
      message: string;
      referralCode?: string;
    }) => {
      const res = await fetch("/api/auth/wallet-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          address,
          signature,
          message,
          referralCode: code?.trim() || undefined,
        }),
      });
      const isJson = res.headers.get("content-type")?.includes("application/json");
      if (!isJson && (res.status === 404 || res.ok)) {
        throw new Error("The Railor Pay sign-in server is unavailable. Open the full app preview and try again.");
      }
      const text = await res.text();
      if (!res.ok) {
        throw new Error(`${res.status}: ${text}`);
      }
      try {
        return text ? (JSON.parse(text) as { signupBonus?: { days: number; kind: string } }) : {};
      } catch {
        return {};
      }
    },
    onSuccess: async (data: { signupBonus?: { days: number; kind: string } }) => {
      console.log("✅ Login mutation successful, setting up session...");

      if (data?.signupBonus?.days) {
        const d = data.signupBonus.days;
        toast({
          title: "Premium trial unlocked",
          description:
            d >= 30
              ? "You received 1 month of Premium free from this invite."
              : `You received ${d} days of Premium free.`,
        });
      }

      // Show success pulse animation
      setShowSuccess(true);

      // Invalidate and clear any cached auth data
      queryClient.removeQueries({ queryKey: ["/api/auth/me"] });

      // Wait for session cookie to be set by browser
      await new Promise(resolve => setTimeout(resolve, 500));

      // Verify session by fetching auth data
      try {
        console.log("🔄 Verifying session...");
        const response = await fetch("/api/auth/me", {
          credentials: "include",
        });

        if (response.ok) {
          const authData = await response.json();

          // Set the auth data in query cache
          queryClient.setQueryData(["/api/auth/me"], authData);

          // Ensure new users default to demo mode (test mode = true)
          // Check if test mode is not set or is false, and set it to true
          const currentTestMode = localStorage.getItem("railor_pay_test_mode") ?? localStorage.getItem("arcpaykit_test_mode");
          if (currentTestMode === null || currentTestMode === "false") {
            setTestMode(true);
            localStorage.setItem("railor_pay_test_mode", "true");
            console.log("✅ Set test mode to demo (true) for new user");
          }

          // Check for return URL and premium action
          const params = new URLSearchParams(window.location.search);
          const returnUrl = params.get("returnUrl");
          const action = params.get("action");
          const currency = params.get("currency") as "USDC" | "EURC" | null;

          // Wait for success animation, then redirect
          await new Promise(resolve => setTimeout(resolve, 800));

          // If coming from premium purchase, create checkout automatically
          if (action === "premium" && currency) {
            try {
              const response = await fetch("/api/premium/create-checkout", {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                },
                credentials: "include",
                body: JSON.stringify({ currency }),
              });

              if (response.ok) {
                const { checkoutUrl } = await response.json();
                window.location.href = checkoutUrl;
                return;
              }
            } catch (error) {
              console.error("Failed to create premium checkout after login:", error);
              // Fall through to returnUrl or dashboard
            }
          }

          // Redirect to returnUrl if provided, otherwise dashboard
          if (returnUrl) {
            setLocation(returnUrl.startsWith("/") && !returnUrl.startsWith("//") && !returnUrl.includes("\\\\") ? returnUrl : "/dashboard");
          } else {
            setLocation("/dashboard");
          }
        } else {
          console.error("❌ Session verification failed:", response.status);
          setShowSuccess(false);
          toast({
            title: "Session error",
            description: "Please try signing in again",
            variant: "destructive",
          });
        }
      } catch (error) {
        console.error("❌ Error verifying session:", error);
        setShowSuccess(false);
        // Still redirect - the session might work
        // Check for return URL
        const params = new URLSearchParams(window.location.search);
        const returnUrl = params.get("returnUrl");
        await new Promise(resolve => setTimeout(resolve, 800));
        if (returnUrl) {
          setLocation(returnUrl.startsWith("/") && !returnUrl.startsWith("//") && !returnUrl.includes("\\\\") ? returnUrl : "/dashboard");
        } else {
          setLocation("/dashboard");
        }
      }
    },
    onError: (error: Error) => {
      const errorMessage = error.message || "Could not authenticate with wallet";
      if (errorMessage.includes("already been used")) {
        setReferralCode("");
        setReferralCodeError("This code has already been used. Try another or leave blank to sign up.");
        toast({
          title: "Code already used",
          description: "This code has already been used. Enter a different code or continue without one.",
          variant: "destructive",
        });
      } else if (errorMessage.includes("expired")) {
        setReferralCodeError("This code has expired. Enter a valid code or continue without one.");
        toast({
          title: "Code expired",
          description: "This code has expired. Try another or leave blank to sign up.",
          variant: "destructive",
        });
      } else if (errorMessage.includes("invalid_format") || errorMessage.includes("Invalid referral code format")) {
        setReferralCodeError("Use only letters and numbers (4–20 characters).");
        toast({
          title: "Invalid format",
          description: "Referral codes are 4–20 letters or numbers.",
          variant: "destructive",
        });
      } else if (errorMessage.includes("maximum usage limit") || errorMessage.includes("Invalid referral")) {
        setReferralCodeError(
          errorMessage.includes("maximum")
            ? "This code has reached its usage limit."
            : "Invalid code. Check and try again, or leave blank to sign up."
        );
        toast({
          title: "Invalid code",
          description: errorMessage.includes("maximum")
            ? "This code has reached its maximum usage limit."
            : "Invalid referral or invite code.",
          variant: "destructive",
        });
      } else {
        toast({
          title: "Authentication failed",
          description: errorMessage,
          variant: "destructive",
        });
      }
    },
  });

  // Sign message hook - wagmi v2 mutation
  const {
    signMessageAsync,
    isPending: isSigning,
    error: signError
  } = useSignMessage();

  // Log signError if it exists
  useEffect(() => {
    if (signError) {
      console.error("❌ Sign error detected:", signError);
      // Check if user rejected the signature
      const errorMessage = signError.message || "";
      const isUserRejection = errorMessage.toLowerCase().includes("reject") ||
        errorMessage.toLowerCase().includes("denied") ||
        errorMessage.toLowerCase().includes("user") ||
        errorMessage.toLowerCase().includes("cancel");

      toast({
        title: isUserRejection ? "Signature cancelled" : "Signing failed",
        description: isUserRejection
          ? "Signature cancelled. Please try again."
          : errorMessage || "Could not sign message. Please try again.",
        variant: "destructive",
      });
    }
  }, [signError, toast]);

  const [startingSignIn, setStartingSignIn] = useState(false);

  async function handleSignIn() {
    if (!address || startingSignIn || walletAuthMutation.isPending) return;
    setStartingSignIn(true);
    try {
      const response = await fetch("/api/auth/wallet-challenge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address }),
      });
      if (!response.headers.get("content-type")?.includes("application/json")) {
        throw new Error("Open the full Railor Pay preview to sign in.");
      }
      const result = await response.json();
      if (!response.ok || typeof result.message !== "string") {
        throw new Error(result.error || "Could not start wallet sign-in.");
      }
      const signature = await signMessageAsync({ message: result.message });
      walletAuthMutation.mutate({ address, signature, message: result.message, referralCode: referralCode.trim() || undefined });
    } catch (error) {
      toast({ title: "Could not sign in", description: error instanceof Error ? error.message : "Try again.", variant: "destructive" });
    } finally {
      setStartingSignIn(false);
    }
  }

  return (
    <>
        <ConnectWalletButtonCustom>{({ account, mounted, openConnectModal, openAccountModal }) => (
          <div className="rp-auth-controls">
            {account && <button className="rp-wallet-pill" onClick={openAccountModal}><Wallet size={17} />{account.displayName}<span>Change</span></button>}
            <details open={Boolean(referralCode || referralCodeError) || undefined}><summary>Have an invite code?</summary>
              <Label htmlFor="referral-code">Invite code</Label><Input id="referral-code" value={referralCode} autoComplete="off" maxLength={20} onChange={e => {setReferralCodeError(null);setReferralCode(e.target.value.replace(/[^A-Za-z0-9]/g, "").toUpperCase());}} />
              {referralCodeError && <p role="alert">{referralCodeError}</p>}
            </details>
            <button className="rp-action" disabled={!mounted || startingSignIn || isSigning || walletAuthMutation.isPending || showSuccess}
              onClick={account ? handleSignIn : openConnectModal} data-testid={account ? "button-verify-wallet" : "button-connect-wallet-login"}>
              {showSuccess ? "Opening workspace…" : walletAuthMutation.isPending ? "Verifying signature…" : isSigning ? "Check your wallet…" : startingSignIn ? "Preparing sign-in…" : account ? "Sign in to your workspace" : "Connect wallet"} <span aria-hidden="true">↗</span>
            </button>
          </div>
        )}</ConnectWalletButtonCustom>
        <div className="rp-auth-note"><Lock size={14} /> Signing in is free and only verifies wallet ownership.</div>
    </>
  );
}

type Method = "email" | "code" | "password" | "wallet";
export default function Login() {
  const { isReady } = useWalletProviderReady();
  const params = new URLSearchParams(location.search);
  const [method, choose] = useState<Method>(params.get("method")==="wallet" || params.has("invite") || params.has("ref") ? "wallet" : params.get("error") === "password" ? "password" : "email");
  const [email,setEmail] = useState("");
  const [secret,setSecret] = useState("");
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState(params.has("error") ? "Sign-in didn't finish. Try again or use your existing login." : "");
  const [options,setOptions] = useState<{google:boolean;github:boolean;email:boolean}>();
  useEffect(() => {
    sessionStorage.removeItem("logout");
    fetch("/api/auth/options").then(r=>r.json()).then(setOptions).catch(()=>setError("Sign-in is temporarily unavailable. Reload to retry."));
  },[]);
  function select(next: Method) { choose(next); setError(""); setSecret(""); }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const path = method === "password" ? "login" : method === "code" ? "email/verify" : "email";
      const response = await fetch("/api/auth/"+path,{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify(method === "password" ? {email,password:secret} : method === "code" ? {code:secret} : {email})});
      const data = await response.json();
      if (!response.ok) { setError(data.error || "Please try again."); return; }
      if (method === "email") select("code");
      else {
        const check = await fetch("/api/auth/me");
        if (!check.ok) throw new Error();
        location.assign("/dashboard");
      }
    } catch { setError("Could not reach your workspace. Check your connection and cookies."); }
    finally { setBusy(false); }
  }
  return <main className="rp-auth identity" data-testid="page-login">
    <div className="rp-auth-top"><Link href="/" data-testid="link-home"><img src="/brand/railor-pay-light.svg" alt="Railor Pay" /></Link><Link href="/docs">Documentation ↗</Link></div>
    <section className="rp-auth-card">
      <h1>{method === "code" ? "Check your inbox" : method === "wallet" ? "Wallet sign-in" : "Sign in to Railor Pay"}</h1>
      <p>{method === "code" ? "Enter the 8-digit code sent to "+email+". It expires in 10 minutes." : method === "wallet" ? "Sign a free message to confirm wallet ownership." : method === "password" ? "Use your existing workspace password." : "Enter your email to sign in or create a workspace."}</p>
      {method === "wallet" ? isReady ? <LoginContent/> : <Loader2 className="animate-spin"/> :
        <form onSubmit={submit}>
          {method !== "code" && <label>Work email<input value={email} onChange={e=>setEmail(e.target.value)} type="email" autoComplete="email" required placeholder="you@company.com"/></label>}
          {method === "code" && <label>Sign-in code<input autoFocus required inputMode="numeric" pattern="[0-9]{8}" maxLength={8} autoComplete="one-time-code" value={secret} onChange={e=>setSecret(e.target.value)}/></label>}
          {method === "password" && <label>Password<input type="password" required autoComplete="current-password" value={secret} onChange={e=>setSecret(e.target.value)}/></label>}
          <button className="rp-action" disabled={busy || (method==="email" && options?.email===false)}>{busy ? "Please wait…" : method === "email" ? "Continue with email" : "Sign in"} <span>→</span></button>
        </form>}
      {error && <p role="alert">{error}</p>}
      {method==="email" ? <>
        <div className="identity-or">or</div>
        {(["google","github"] as const).map(id=><button className="id-provider" key={id} disabled={!options?.[id]} onClick={()=>location.assign("/api/auth/oauth/"+id)}>
          <img src={"/brand/"+id+".png"} alt="" width="18" height="18"/> Continue with {id==="google"?"Google":"GitHub"}
        </button>)}
        {options && (!options.google || !options.github || !options.email) && <small>Dimmed sign-in options aren’t configured here.</small>}
        <div className="id-switch"><button onClick={()=>select("wallet")} disabled={busy}><Wallet size={15}/> Use wallet</button><button onClick={()=>select("password")} disabled={busy}>Use password</button></div>
      </> : <div className="id-switch"><button onClick={()=>select("email")} disabled={busy}>← Back to email</button></div>}
    <small>Read the <a className="underline" href="/legal/terms" target="_blank" rel="noopener">Terms of Service</a> and <a className="underline" href="/legal/privacy" target="_blank" rel="noopener">Privacy Policy</a>.</small>
    </section>
  </main>;
}
