import type { Metadata } from "next";
import { redirect } from "next/navigation";
import BrownieLanding from "./brownie/Landing";
import { landingContent } from "./brownie/content";
import { jarvisEnabled } from "@/lib/flags";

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
 * The front door is the tutor screen. With the tutor switched on, askbrownie.com lands straight on /ask; the story page is only
 * shown while the tutor is off (a host that has not turned it on keeps working exactly as before).
 */
export default function HomePage() {
  if (jarvisEnabled()) redirect("/ask");
  return <BrownieLanding />;
}
