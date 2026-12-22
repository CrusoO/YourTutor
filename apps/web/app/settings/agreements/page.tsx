"use client";

import AgreementSettings from "@/components/agreement/AgreementSettings";
import AgreementShell from "@/components/agreement/AgreementShell";
import SignInPrompt from "@/components/SignInPrompt";
import { settings } from "@/lib/agreement-copy";
import { staffToken } from "@/lib/api";

/** Settings: withdraw or re-tick any item of the agreements a guardian, adult or teacher gave. */
export default function AgreementSettingsPage() {
  return (
    <AgreementShell title={settings.title}>
      {staffToken() ? (
        <AgreementSettings />
      ) : (
        <SignInPrompt />
      )}
    </AgreementShell>
  );
}
