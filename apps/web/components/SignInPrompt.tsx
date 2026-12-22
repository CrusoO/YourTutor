import Link from "next/link";
import { EmptyState } from "@/components/learn/EmptyState";
import { buttonVariants } from "@/components/ui/button";
import { ui } from "@/lib/agreement-copy";

/** The signed-out state of a staff or guardian screen: one sentence and one filled Sign in link. */
export default function SignInPrompt() {
  return (
    <EmptyState icon="lock" title={ui.signInFirst} action={<Link href="/staff/login" className={buttonVariants()}>{ui.signInLink}</Link>} />
  );
}
