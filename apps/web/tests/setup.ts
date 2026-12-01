import "@testing-library/jest-dom/vitest";
import { configure } from "@testing-library/react";

// findBy* and waitFor give up after 1 s by default. When the whole suite runs in parallel on a busy machine a screen can take longer than
// that to appear, which made tests fail that pass when run alone. A test that is meant to fail still fails, only a little later.
configure({ asyncUtilTimeout: 15000 });
