import { describe, expect, it } from "vitest";
import { screenCommand } from "@/lib/jarvis/ui/commands";

describe("screenCommand", () => {
  it.each([
    ["hide the picture", { t: "picture", show: false }],
    ["Please remove this diagram!", { t: "picture", show: false }],
    ["get rid of the figure", { t: "picture", show: false }],
    ["show the picture", { t: "picture", show: true }],
    ["bring back the drawing please", { t: "picture", show: true }],
    ["show me the steps", { t: "words", show: true }],
    ["show me in words", { t: "words", show: true }],
    ["hide the steps", { t: "words", show: false }],
    ["what do you know about me?", { t: "learner", show: true }],
    ["show my progress", { t: "learner", show: true }],
    ["hide my progress", { t: "learner", show: false }],
    ["turn off the voice", { t: "voice", on: false }],
    ["mute the voice", { t: "voice", on: false }],
    ["be quiet", { t: "voice", on: false }],
    ["stop talking", { t: "voice", on: false }],
    ["turn the voice on", { t: "voice", on: true }],
    ["unmute", { t: "voice", on: true }],
    ["turn it to the left", { t: "view", op: "turn_left" }],
    ["rotate the model right", { t: "view", op: "turn_right" }],
    ["turn left", { t: "view", op: "turn_left" }],
    ["tilt it up", { t: "view", op: "tilt_up" }],
    ["tip the model down a bit", { t: "view", op: "tilt_down" }],
    ["show it from above", { t: "view", op: "tilt_down" }],
    ["show me the underside", { t: "view", op: "tilt_up" }],
    ["turn the model", { t: "view", op: "spin_on" }],
    ["clean the screen", { t: "clean" }],
    ["hide everything", { t: "clean" }],
    ["new problem", { t: "new" }],
    ["slow down", { t: "pace", slow: true }],
    ["please speak slower", { t: "pace", slow: true }],
    ["talk more slowly", { t: "pace", slow: true }],
    ["normal speed", { t: "pace", slow: false }],
    ["speed up", { t: "pace", slow: false }],
    ["show the whiteboard", { t: "stage", mode: "board" }],
    ["open the board please", { t: "stage", mode: "board" }],
    ["play the video", { t: "stage", mode: "video" }],
    ["show me the video", { t: "stage", mode: "video" }],
    ["start over", { t: "new" }],
  ])("reads %s", (text, cmd) => {
    expect(screenCommand(text)).toEqual(cmd);
  });

  it.each([
    "A concave mirror has focal length 15 cm and the object is 40 cm away",
    "what is organic chemistry",
    "why do I hide my picture of the mirror in a sealed box when it is cold outside and rainy",
    "12",
    "",
    "hide",
    "the picture of a lens is formed where",
  ])("leaves %s alone", (text) => {
    expect(screenCommand(text)).toBeNull();
  });
});
