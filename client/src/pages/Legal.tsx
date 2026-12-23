import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import PolicyReader from "./PolicyReader";
import { policies } from "./policies";
import "@/styles/site.css";
import "@/styles/pages.css";

export default function Legal({ kind }: { kind: keyof typeof policies }) {
  return <div className="site">
    <a href="#content" className="sr-only focus:not-sr-only skip">Skip to content</a>
    <Navbar/>
    <main id="content" className="page is-policy"><PolicyReader kind={kind} policy={policies[kind]}/></main>
    <Footer/>
  </div>;
}
