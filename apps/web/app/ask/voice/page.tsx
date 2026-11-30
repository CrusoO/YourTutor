import { notFound } from "next/navigation";
import VoiceTest from "@/components/jarvis/VoiceTest";
import { jarvisEnabled, jarvisVoiceEnabled } from "@/lib/flags";

/** A page to compare the voices installed in this browser. Behind the same master switch as /ask, and the voice switch. */
export default function VoiceTestPage() {
  if (!jarvisEnabled() || !jarvisVoiceEnabled()) notFound();
  return <VoiceTest />;
}
