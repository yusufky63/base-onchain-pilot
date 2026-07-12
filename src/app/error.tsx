"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";
import { useEffect } from "react";

export default function ErrorPage({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="system-state-page">
      <section className="system-state-panel" aria-labelledby="error-title">
        <span className="system-state-icon" aria-hidden="true">
          <AlertTriangle size={22} />
        </span>
        <p className="eyebrow">Application error</p>
        <h1 id="error-title">This workspace could not be rendered.</h1>
        <p>
          No transaction was submitted. Retry the view, then verify the RPC
          connection if the problem continues.
        </p>
        <button className="system-state-action" onClick={unstable_retry}>
          <RotateCcw size={16} /> Retry
        </button>
      </section>
    </main>
  );
}
