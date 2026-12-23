import { Link, useLocation } from "wouter";
import { useMutation } from "@tanstack/react-query";
import { useAccount, useSignMessage } from "wagmi";
import { ConnectWalletButtonCustom } from "@/components/ConnectWalletButton";
import { useWalletProviderReady } from "@/lib/WalletProviderContext";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { AuthFrame } from "@/components/AuthFrame";

function useAdminLogin<Credentials>(authenticate: (credentials: Credentials) => Promise<Response>) {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  return useMutation({
    retry: false,
    mutationFn: authenticate,
    onSuccess: () => setLocation("/admin/dashboard"),
    onError: () => toast({ title: "Could not sign in", description: "Check your credentials or reconnect your admin wallet.", variant: "destructive" }),
  });
}

function AdminWalletSignIn() {
  const { address } = useAccount();
  const { signMessageAsync } = useSignMessage();
  const login = useAdminLogin(async (wallet: `0x${string}`) => {
    const response = await apiRequest("POST", "/api/admin/login/challenge", { address: wallet });
    const { message } = await response.json() as { message: string };
    const signature = await signMessageAsync({ message });
    return apiRequest("POST", "/api/admin/login", { address: wallet, signature });
  });
  return address
    ? <button type="button" className="btn" disabled={login.isPending} onClick={() => login.mutate(address)}>
        {login.isPending ? "Please wait…" : "Sign in with wallet"}
      </button>
    : <ConnectWalletButtonCustom>{({ mounted, openConnectModal }: { mounted: boolean; openConnectModal: () => void }) =>
        <button type="button" className="btn" disabled={!mounted} onClick={openConnectModal}>Connect admin wallet</button>
      }</ConnectWalletButtonCustom>;
}

function AdminEmailSignIn() {
  const login = useAdminLogin((credentials: { email: string; password: string }) => apiRequest("POST", "/api/admin/login", credentials));
  return <details>
    <summary>Use email and password</summary>
    <form onSubmit={event => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      login.mutate({ email: String(data.get("email")), password: String(data.get("password")) });
    }}>
      <label className="field">Email<input name="email" type="email" autoComplete="username" required /></label>
      <label className="field">Password<input name="password" type="password" autoComplete="current-password" required /></label>
      <button className="btn" disabled={login.isPending}>Sign in</button>
    </form>
  </details>;
}

export default function AdminLogin() {
  const { isReady } = useWalletProviderReady();
  return <AuthFrame side={<Link href="/login" className="text-link">Merchant login</Link>}>
    <h1>Admin sign-in</h1>
    <p>Use your authorized wallet or admin credentials.</p>
    <div className="auth-wallet">
      {isReady ? <AdminWalletSignIn /> : <p role="status">Wallet access is unavailable. Reload to try again.</p>}
      <AdminEmailSignIn />
    </div>
  </AuthFrame>;
}
