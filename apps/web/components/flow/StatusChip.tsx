import type { ChapterStatus } from "@/lib/api";
import type { Messages } from "@/lib/messages";
import { StatusChip as UiStatusChip } from "@/components/ui/status-chip";

/** A status in words, with a shape-and-colour cue so it never relies on colour alone. The look lives in components/ui/status-chip.tsx. */
export default function StatusChip({ status, copy }: { status: ChapterStatus; copy: Messages }) {
  return <UiStatusChip status={status} copy={copy} className="self-start whitespace-nowrap" />;
}
