import { Track } from "@/components/rail/Track";

/** Shown while a page's code or data is on its way. The frame around it stays put. */
export function PageWait({ label = "Loading" }: { label?: string }) {
  return <main className="page page-wait" role="status"><Track count={12} run/><span>{label}</span></main>;
}
