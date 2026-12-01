"use client";

import { notFound } from "next/navigation";
import ObjectReview from "@/components/jarvis/ObjectReview";
import { devToolsEnabled } from "@/lib/dev";

/** Dev and reviewer tool: the checklist for signing an object's structure facts. Only exists when the dev tools are on. */
export default function DevObjectsPage() {
  if (!devToolsEnabled()) notFound();
  return <ObjectReview />;
}
