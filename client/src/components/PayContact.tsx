import { useState } from "react";
import { ArrowUpRight } from "lucide-react";

export function PayContact() {
  const [status, setStatus] = useState<"idle"|"sending"|"sent"|"failed">("idle");
  return <section className="pay-width rp-contact" id="contact">
    <div><p className="pay-label">Contact</p><h2>Talk to Railor Pay.</h2>
      <p>Get help with checkout, integrations or your merchant account.</p>
      <a href="mailto:support@railor.xyz">support@railor.xyz ↗</a>
    </div>
    <form onSubmit={async event=>{
      event.preventDefault();
      const form=event.currentTarget;
      setStatus("sending");
      try {
        const response=await fetch("/api/contact",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(Object.fromEntries(new FormData(form)))});
        if(!response.ok || !(await response.json()).sent) throw new Error();
        form.reset();
        setStatus("sent");
      } catch { setStatus("failed"); }
    }}>
      <label>Your email<input type="email" name="email" autoComplete="email" spellCheck={false} required maxLength={254}/></label>
      <label>How can we help?<textarea name="message" required minLength={10} maxLength={2500} rows={4} aria-describedby="contact-note"/></label>
      <small id="contact-note">Keep private keys, recovery phrases and API keys out of your message.</small>
      <button className="pay-primary" disabled={status==="sending"}>{status==="sending"?"Sending…":"Send message"} <ArrowUpRight size={16}/></button>
      <p role="status">{status==="sent"?"Message sent. We’ll reply by email.":status==="failed"?"Couldn’t send your message. Please email support@railor.xyz directly.":""}</p>
    </form>
  </section>
}