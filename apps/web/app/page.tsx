import type { Metadata } from "next";
import BrownieLanding from "./brownie/Landing";
import { landingContent } from "./brownie/content";

export const metadata: Metadata = {
  title: landingContent.metadata.title,
  description: landingContent.metadata.description,
  openGraph: {
    title: landingContent.metadata.title,
    description: landingContent.metadata.description,
    type: "website",
  },
};

/**
 * The front door is the story page: askbrownie.com shows it, and its "Try Brownie" buttons lead to the tutor at /ask.
 * (An earlier version redirected / straight to /ask when the tutor was on; the owner wants the story page back.)
 */
export default function HomePage() {
  return <BrownieLanding />;
}
