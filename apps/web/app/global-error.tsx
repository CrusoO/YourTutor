"use client";

/** Last resort, when the layout itself breaks: it brings its own html and body, so it cannot use the page styles. Same two sentences. */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body>
        <main role="alert" style={{ maxWidth: "32rem", margin: "4rem auto", padding: "0 1rem", font: "1rem system-ui, sans-serif" }}>
          <p>Something went wrong. Try again.</p>
          <button type="button" onClick={reset} style={{ minHeight: 44, minWidth: 44, padding: "0 1.25rem", font: "inherit" }}>
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
