import { Link } from "wouter";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";

export default function NotFound() {
  return (
    <div className="pay-site">
      <Navbar />
      <main className="pay-width" style={{ padding: "96px 0 120px", textAlign: "center" }}>
        <p className="pay-label">404</p>
        <h1 style={{ fontSize: "clamp(48px, 8vw, 72px)", margin: 0 }}>Page not found.</h1>
        <p className="pay-lede" style={{ margin: "20px auto 28px" }}>This URL is not part of Railor Pay. Head back to checkout or your merchant workspace.</p>
        <div className="pay-actions" style={{ justifyContent: "center" }}>
          <Link href="/" className="pay-primary">Back to home</Link>
          <Link href="/login" className="pay-secondary">Merchant login</Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}