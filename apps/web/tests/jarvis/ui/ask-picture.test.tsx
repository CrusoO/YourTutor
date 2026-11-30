import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import FigureCanvas from "@/components/jarvis/FigureCanvas";
import { renderFigure } from "@/lib/jarvis/figures";
import { isAskable, partSay } from "@/lib/jarvis/parts";
import { copy } from "@/lib/jarvis/copy";
import type { FigureSpec } from "@/lib/jarvis/types";

afterEach(cleanup);

const spec: FigureSpec = { id: "mirror", params: { f: 0.1, u: 0.3 }, data: { kind: "concave" } };
const state = { params: spec.params, cues: ["ray1_in", "ray1_out"] };

function setup(on: boolean) {
  const onPart = vi.fn();
  const view = renderFigure(spec, state);
  render(
    <FigureCanvas
      view={view}
      cues={state.cues}
      zonesLive={false}
      onZone={() => undefined}
      ask={{ on, askable: (id) => isAskable(spec, id), label: (id) => copy(partSay(spec, id)!), picked: null, onPart }}
    />,
  );
  return onPart;
}

describe("tap-to-ask on the picture", () => {
  it("makes parts tappable only while ask mode is on", async () => {
    setup(false);
    expect(screen.queryByRole("button", { name: /principal axis/ })).toBeNull();
    cleanup();
    const on = setup(true);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /principal axis/ }));
    expect(on).toHaveBeenCalledWith("axis");
    await user.click(screen.getByRole("button", { name: /concave mirror/ }));
    expect(on).toHaveBeenCalledWith("mirror");
  });

  it("works from the keyboard", async () => {
    const onPart = setup(true);
    const user = userEvent.setup();
    screen.getByRole("button", { name: /principal axis/ }).focus();
    await user.keyboard("{Enter}");
    expect(onPart).toHaveBeenCalledWith("axis");
  });
});
