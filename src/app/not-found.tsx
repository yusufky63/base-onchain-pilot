import { ArrowLeft } from "lucide-react";
import Link from "next/link";

export default function NotFound() {
  return (
    <main className="system-state-page">
      <section className="system-state-panel" aria-labelledby="not-found-title">
        <span className="system-state-code" aria-hidden="true">404</span>
        <p className="eyebrow">Route not found</p>
        <h1 id="not-found-title">This Onchain Pilot view does not exist.</h1>
        <p>
          Return to the console and open a token through its verified Base
          address.
        </p>
        <Link className="system-state-action" href="/">
          <ArrowLeft size={16} /> Back to console
        </Link>
      </section>
    </main>
  );
}
