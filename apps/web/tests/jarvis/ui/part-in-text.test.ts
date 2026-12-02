import { describe, expect, it } from "vitest";
import { partInText } from "@/lib/jarvis/ui/part-in-text";

const ATOM = [
  { id: "nucleus", label: "Nucleus" },
  { id: "protons", label: "Protons" },
  { id: "neutrons", label: "Neutrons" },
  { id: "electrons", label: "Electrons" },
  { id: "shells", label: "Electron shells" },
];

describe("a part named in a typed message", () => {
  it.each([
    ["what is the nucleus", "nucleus"],
    ["what are protons?", "protons"],
    ["tell me about neutron", "neutrons"], // singular and plural are the same word
    ["what do electrons do", "electrons"],
    ["what are the electron shells", "shells"], // the whole name beats one shared word
    ["explain shell", "shells"],
  ])("reads %s as %s", (text, id) => {
    expect(partInText(text, ATOM)).toBe(id);
  });

  it("returns null when no part is named, when two are named equally, or when it is a long message", () => {
    expect(partInText("why is the sky blue", ATOM)).toBeNull();
    expect(partInText("protons and neutrons", ATOM)).toBeNull(); // two parts: let the usual routing decide
    expect(partInText("", ATOM)).toBeNull();
    expect(partInText("I have been wondering for a long time about what the nucleus really is", ATOM)).toBeNull();
    expect(partInText("nucleus", [])).toBeNull();
  });

  it("ignores very short words so 'is' or 'a' never match a name", () => {
    expect(partInText("what is a part", [{ id: "ax", label: "Axis a" }])).toBeNull();
  });
});
