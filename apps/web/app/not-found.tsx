import Link from "next/link";

/** Unknown address. Uses the theme tokens (through the page's own classes) so it reads in light and dark. */
export default function NotFound() {
  return (
    <main className="stack" data-testid="not-found" style={{ color: "var(--c-text)" }}>
      <h1>We could not find that page</h1>
      <p className="muted">The link may be old or mistyped. Nothing is wrong with your account.</p>
      <p>
        <Link href="/ask" className="not-found-link">
          Go to Ask Brownie
        </Link>
      </p>
    </main>
  );
}
