"use client";

import { RouteError } from "@/components/RouteStates";

/** The error screen for every route inside the layout. The exception is not shown to the learner. */
export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <RouteError reset={reset} />;
}
