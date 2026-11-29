"use client";

import { useMemo } from "react";
import JarvisApp from "./JarvisApp";
import { defaultDeps } from "./defaultDeps";

/** The page's client entry: the app with the real modules wired in. Tests render JarvisApp with fakes instead. */
export default function JarvisClient() {
  const deps = useMemo(() => defaultDeps(), []);
  return <JarvisApp deps={deps} />;
}
