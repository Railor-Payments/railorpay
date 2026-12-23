import { Link } from "wouter";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import "@/styles/site.css";
import "@/styles/pages.css";

export default function NotFound() {
  return <div className="site">
    <Navbar over/>
    <main className="lost">
      <h1>Page not found.</h1>
      <p>This URL is not part of Railor Pay. Head back to checkout or your merchant workspace.</p>
      <div><Link href="/" className="btn btn-white">Back to home</Link><Link href="/login" className="btn btn-glass">Merchant login</Link></div>
    </main>
    <Footer/>
  </div>;
}
