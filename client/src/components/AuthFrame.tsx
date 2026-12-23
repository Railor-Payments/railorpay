import type { ReactNode } from "react";
import { Link } from "wouter";
import { Film } from "@/components/rail/Film";
import "@/styles/auth.css";

/** Sign-in screens: the form on paper, the line at dusk beside it. */
export function AuthFrame({ side, children, testId }: { side: ReactNode; children: ReactNode; testId?: string }) {
  return <main className="auth" data-testid={testId}>
    <div className="auth-paper">
      <div className="auth-top"><Link href="/" data-testid="link-home" aria-label="Railor Pay home"><img src="/brand/railor-pay.svg" width="145" height="38" alt="Railor Pay"/></Link>{side}</div>
      <section className="auth-form">{children}</section>
      <p className="auth-legal">Read the <a href="/legal/terms" target="_blank" rel="noopener">Terms of Service</a> and <a href="/legal/privacy" target="_blank" rel="noopener">Privacy Policy</a>.</p>
    </div>
    <div className="auth-art hero-art"><Film/></div>
  </main>;
}
