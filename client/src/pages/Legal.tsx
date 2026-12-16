import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import PolicyReader from "./PolicyReader";
import { policies } from "./policies";

export default function Legal({ kind }: { kind: keyof typeof policies }) {
  return <div className="pay-site">
    <a href="#content" className="sr-only focus:not-sr-only">Skip to content</a>
    <Navbar />
    <main id="content" className="pay-width pt-8">
      <PolicyReader kind={kind} policy={policies[kind]} />
    </main>
    <Footer />
  </div>;
}
