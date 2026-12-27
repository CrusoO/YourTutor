/** Copy for the optics area. Keys are namespaced "optics.*" and "session.*". Written in English; never machine-translated into another language and marked approved. */

const KIND: Record<string, string> = {
  mirror_conv: "a concave mirror",
  mirror_div: "a convex mirror",
  lens_conv: "a convex lens",
  lens_div: "a concave lens",
};
const TITLE: Record<string, string> = {
  mirror_conv: "Concave mirror",
  mirror_div: "Convex mirror",
  lens_conv: "Convex lens",
  lens_div: "Concave lens",
};

const READBACK: Record<string, string> = {
  fu: "I read your problem as: {K}, focal length {f}, and an object {u} from it.",
  uv: "I read your problem as: {K}, an object {u} from it, and an image {v} from it. I will find the focal length.",
  fv: "I read your problem as: {K}, focal length {f}, and an image {v} from it. I will find how far the object is.",
  f: "I can see {K} with focal length {f}. I still need to know how far the object is.",
  u: "I can see {K} with an object {u} from it. I still need the focal length.",
  none: "I can see {K}, but I still need some numbers.",
};

function variantRows(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const v of Object.keys(KIND)) {
    out[`optics.title.${v}`] = TITLE[v];
    out[`optics.fig.alt.${v}`] = `${TITLE[v]} drawing: an object on the axis, the marked points, and the rays that form its image.`;
    for (const [suffix, text] of Object.entries(READBACK)) {
      out[`optics.readback.${v}.${suffix}`] = text.replace("{K}", KIND[v]);
    }
  }
  return out;
}

const MIS: Record<string, string> = {
  "JV.OPT.NO_IMAGE_EXPECTED": "The rays do come together here, so an image does form. Let us see where.",
  "JV.OPT.IMAGE_AT_FOCUS": "When the object sits exactly at F, the rays leave parallel and never meet, so no image forms.",
  "JV.MIRROR.IMAGE_BEHIND": "A flat mirror puts its image behind it. A concave mirror bends light inwards, so for this object the image forms in front.",
  "JV.MIRROR.IMAGE_NEAR_POLE": "An image close to the mirror belongs to an object very close to the mirror. This object is further away, so its image is further out.",
  "JV.MIRROR.IMAGE_BETWEEN_F_C": "An image between F and C belongs to an object beyond C. This object is closer than that, so its image lands further out.",
  "JV.MIRROR.IMAGE_BEYOND_C": "An image beyond C belongs to an object between F and C. This object is further away, so its image lands closer in.",
  "JV.MIRROR.REAL_FOR_CLOSE_OBJECT": "An object closer than F gives a virtual image behind the mirror, not a real one in front.",
  "JV.MIRROR.CONVEX_REAL_IMAGE": "A convex mirror spreads light out, so it never makes a real image in front of it. Its image is behind the mirror.",
  "JV.MIRROR.CONVEX_IMAGE_BEYOND_F": "The image in a convex mirror always sits between the mirror and F, never beyond F.",
  "JV.LENS.IMAGE_SAME_SIDE": "A convex lens makes a real image on the far side when the object is beyond F. Only an object inside F gives an image on its own side.",
  "JV.LENS.IMAGE_NEAR_LENS": "A real image from a convex lens forms beyond F on the far side, never between the lens and F.",
  "JV.LENS.IMAGE_BETWEEN_F_2F": "An image between F and 2F belongs to an object beyond 2F. This object is closer than that, so its image lands further out.",
  "JV.LENS.IMAGE_BEYOND_2F": "An image beyond 2F belongs to an object between F and 2F. This object is further away, so its image lands closer in.",
  "JV.LENS.REAL_FOR_CLOSE_OBJECT": "An object closer than F gives a virtual image on the same side as the object, not a real one on the far side.",
  "JV.LENS.DIVERGING_REAL_IMAGE": "A concave lens spreads light out, so it never makes a real image on the far side. Its image is on the object's side.",
  "JV.LENS.DIVERGING_IMAGE_BEYOND_F": "The image in a concave lens always sits between the lens and F, never beyond F.",
  "JV.RAY.RETRACES": "The ray does not turn back along itself. It leaves at a new angle that depends on the focus.",
  "JV.RAY.NO_BEND": "A curved surface changes the direction of the ray, so it does not stay parallel to the axis.",
  "JV.RAY.BENDS_AWAY": "A convex lens bends light towards the axis, not away from it.",
  "JV.RAY.DIVERGING_CONVERGES": "This kind of device spreads light out, so the ray does not pass through F. It only seems to come from F.",
  "JV.OPT.SIGN_FLIPPED": "The size is right but the sign is not. Check which side the focus is on for this kind of device.",
  "JV.OPT.NOT_INVERTED": "That looks like 1 divided by the distance. Flip it over to get the distance itself.",
};

const ZONES: Record<string, string> = {
  behind: "Behind the mirror",
  PF: "Between P and F",
  FC: "Between F and C",
  beyond: "Beyond C",
  front: "In front of the mirror",
  behindPF: "Behind, between P and F",
  behindFar: "Behind, beyond F",
  same: "Same side as the object",
  lensF: "Between the lens and F",
  F2F: "Between F and 2F",
  beyond2F: "Beyond 2F",
  farSide: "Other side of the lens",
  nearLens: "Same side, between lens and F",
  beyondF: "Same side, beyond F",
};

const ZONE_SHORT: Record<string, string> = {
  behind: "Behind",
  PF: "P to F",
  FC: "F to C",
  beyond: "Beyond C",
  front: "In front",
  behindPF: "P to F",
  behindFar: "Beyond F",
  same: "Object side",
  lensF: "Inside F",
  F2F: "F to 2F",
  beyond2F: "Beyond 2F",
  farSide: "Far side",
  nearLens: "Inside F",
  beyondF: "Beyond F",
};

function zoneRows(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [id, text] of Object.entries(ZONES)) out[`optics.zone.${id}`] = text;
  for (const [id, text] of Object.entries(ZONE_SHORT)) out[`optics.zone.short.${id}`] = text;
  return out;
}

function misRows(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [id, text] of Object.entries(MIS)) out[`optics.mis.${id}`] = text;
  return out;
}

const SIZE_WORD: Record<string, string> = { bigger: "bigger", smaller: "smaller", same: "the same size" };

function natureRows(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const kind of ["real", "virtual"]) {
    for (const size of ["bigger", "smaller", "same"]) {
      const cap = kind === "real" ? "Real, upside down" : "Virtual, upright";
      out[`optics.nature.${kind}_${size}`] = `${cap}, ${SIZE_WORD[size]}`;
      const low = kind === "real" ? "real and upside down" : "virtual and upright";
      out[`optics.sol.nature.${kind}_${size}`] = size === "same" ? `The image is ${low}, and the same size as the object.` : `The image is ${low}, and ${SIZE_WORD[size]} than the object.`;
    }
  }
  return out;
}

export const opticsCopy: Record<string, string> = {
  ...variantRows(),
  ...zoneRows(),
  ...misRows(),
  ...natureRows(),

  // figure
  "optics.pt.P": "P",
  "optics.pt.F": "F",
  "optics.pt.C": "C",
  "optics.pt.O": "O",
  "optics.pt.2F": "2F",
  "optics.band.try": "try here",
  "optics.note.no_image": "The object is at F, so the rays come out parallel and no image forms.",
  "optics.note.offscreen": "The image is too big or too far to fit on this screen.",
  "optics.note.clamped": "Drawn with the object at {n} {unit} so it fits the screen. The numbers below use your real distance.",
  "optics.read.u": "Object distance",
  "optics.read.v": "Image distance",
  "optics.read.m": "Size of image",
  "optics.read.nature": "The image is",
  "optics.val.dist": "{n} {unit}",
  "optics.val.none": "none",
  "optics.val.dash": "-",
  "optics.val.times": "{n} times",
  "optics.val.v.mirror.real": "{n} {unit}, in front of the mirror",
  "optics.val.v.mirror.virtual": "{n} {unit}, behind the mirror",
  "optics.val.v.lens.real": "{n} {unit}, on the far side",
  "optics.val.v.lens.virtual": "{n} {unit}, on the object's side",
  "optics.nature.none": "no image (rays parallel)",
  "optics.drag.object": "Object position",

  // predict and test
  "optics.predict.prompt": "Where do you think the image will form? Tap a spot on the axis. If you think it will not form anywhere, use the button.",
  "optics.choice.none": "It will not form anywhere",
  "optics.test.prompt.mirror_conv": "Let us test it together. This ray leaves the object parallel to the axis and hits the mirror. Where does it go next?",
  "optics.test.prompt.mirror_div": "Let us test it together. This ray leaves the object parallel to the axis and hits the convex mirror. Where does it go next?",
  "optics.test.prompt.lens_conv": "Let us test it together. This ray leaves the object parallel to the axis and hits the lens. Where does it go next?",
  "optics.test.prompt.lens_div": "Let us test it together. This ray leaves the object parallel to the axis and hits the concave lens. Where does it go next?",
  "optics.ray.through_f": "Through the focus F",
  "optics.ray.from_f": "Spreads out, as if it came from F",
  "optics.ray.back": "Straight back along itself",
  "optics.ray.parallel": "Stays parallel to the axis",
  "optics.ray.away": "Bends away from the axis",

  // reveal
  "optics.ray1.mirror_conv": "A ray parallel to the axis always passes through the focus F after it bounces.",
  "optics.ray1.mirror_div": "A ray parallel to the axis bounces away spread out, as if it came from the focus F behind the mirror. The dashed line shows where it seems to come from.",
  "optics.ray1.lens_conv": "A ray parallel to the axis bends at the lens and passes through the focus F on the far side.",
  "optics.ray1.lens_div": "A ray parallel to the axis spreads out after the lens, as if it came from the focus F on the object's side. The dashed line shows where it seems to come from.",
  "optics.ray3.mirror": "A ray aimed at the middle of the mirror, P, bounces away at the same angle on the other side of the axis.",
  "optics.ray3.lens": "A ray through the centre of the lens carries straight on without bending.",
  "optics.image.mirror_conv.real": "Where the two rays cross is the image. It forms in front of the mirror, so it is real.",
  "optics.image.mirror_conv.virtual": "Now the rays spread apart, so they never cross in front. Follow them back behind the mirror: the dashed lines cross there. That is a virtual image.",
  "optics.image.mirror_conv.none": "The two rays leave parallel to each other, so they never cross. No image forms.",
  "optics.image.mirror_div.virtual": "The rays always spread apart. Follow them back behind the mirror: the dashed lines cross there, between P and F. The image is virtual, upright and smaller.",
  "optics.image.lens_conv.real": "Where the two rays cross, on the far side of the lens, is the image. It is real.",
  "optics.image.lens_conv.virtual": "Now the rays spread apart after the lens. Follow them back: the dashed line meets the straight ray on the object's side. That is a virtual image.",
  "optics.image.lens_conv.none": "The two rays leave parallel to each other, so they never cross. No image forms.",
  "optics.image.lens_div.virtual": "The rays always spread apart. Follow them back: the dashed line meets the straight ray on the object's side, between the lens and F. The image is virtual, upright and smaller.",
  "optics.chip.your_guess": "your guess",
  "optics.guess.mark": "?",
  "optics.guess.label": "your guess",
  "optics.confront.guess.behind": "You picked behind the mirror. Here is that spot, marked with a question mark.",
  "optics.confront.guess.pf": "You picked between P and F. Here is that spot, marked with a question mark.",
  "optics.confront.seeded.behind": "Last time you thought the image would form behind the mirror. Here is that spot, marked with a question mark.",
  "optics.confront.seeded.pf": "Last time you thought the image would form between P and F. Here is that spot, marked with a question mark.",
  "optics.confront.rays": "Now follow the two rays after they bounce off the mirror. Neither one goes to your spot.",
  "optics.chip.parallel_ray": "parallel ray",
  "optics.chip.focus": "focus F",
  "optics.chip.pole": "pole P",
  "optics.chip.centre": "centre of the lens",
  "optics.chip.same_angle": "same angle",
  "optics.chip.real": "real",
  "optics.chip.virtual": "virtual",
  "optics.chip.upright": "upright",
  "optics.chip.inverted": "upside down",
  "optics.chip.size.bigger": "bigger",
  "optics.chip.size.smaller": "smaller",
  "optics.chip.size.same": "same size",
  "optics.chip.parallel_out": "parallel rays",
  "optics.chip.no_image": "no image",
  "optics.chip.rays_cross": "rays cross",
  "optics.chip.position_size": "position changes size",
  "optics.rule.parallel_conv": "Rule: a parallel ray goes through F",
  "optics.rule.parallel_div": "Rule: a parallel ray seems to come from F",

  // explore goals
  "optics.goal.real.ask": "Your turn. Right now the image is virtual. Drag the object so the image becomes real and upside down.",
  "optics.goal.real.h1": "What changes when the object passes the point F?",
  "optics.goal.real.h2": "Try moving the object further away than F.",
  "optics.goal.real.h3": "The glowing zone shows where to put the object.",
  "optics.goal.real.win": "Yes! Once the object is outside F, the image becomes real and turns upside down.",
  "optics.goal.small.ask": "Your turn. Drag the object. Can you make the image smaller than the object?",
  "optics.goal.small.h1": "Compare the object with the point {c}. Which side gives a smaller image?",
  "optics.goal.small.h2": "Try moving the object beyond {c}.",
  "optics.goal.small.h3": "The glowing zone shows where to put the object.",
  "optics.goal.small.win": "Yes! Beyond {c} the image is smaller than the object. As you come closer to {c} it grows.",
  "optics.goal.big.ask": "Your turn. Drag the object. Can you make the image bigger than the object, and still upside down?",
  "optics.goal.big.h1": "Look at the marked points F and {c}. What changes as the object crosses them?",
  "optics.goal.big.h2": "Try moving the object to between F and {c}.",
  "optics.goal.big.h3": "The glowing zone shows where to put the object.",
  "optics.goal.big.win": "Yes! Between F and {c} the image grows and stays upside down. Now slide the object inside F and watch it flip upright.",
  "optics.goal.close.ask": "Your turn. Drag the object. Can you make the image almost as big as the object?",
  "optics.goal.close.h1": "Does the image grow when the object moves closer, or further away?",
  "optics.goal.close.h2": "Try moving the object very close.",
  "optics.goal.close.h3": "The glowing zone shows where to put the object.",
  "optics.goal.close.win": "Yes! Close up, the image is nearly full size. Notice it is never bigger than the object, and never upside down.",
  "optics.goal.tiny.ask": "Your turn. Drag the object. Can you make the image much smaller than the object?",
  "optics.goal.tiny.h1": "Does the image shrink when the object moves closer, or further away?",
  "optics.goal.tiny.h2": "Try moving the object far away.",
  "optics.goal.tiny.h3": "The glowing zone shows where to put the object.",
  "optics.goal.tiny.win": "Yes! Far away, the image shrinks to a small upright copy near the focus.",

  // recap
  "optics.recap.mirror_conv": "Well done. You saw that a parallel ray goes through F, that crossing rays make the image, and that the object's position changes its size.",
  "optics.recap.mirror_div": "Well done. You saw that a parallel ray seems to come from F, that the image is always behind the mirror, upright and smaller.",
  "optics.recap.lens_conv": "Well done. You saw that a parallel ray goes through F, that crossing rays make the image, and that the object's position changes its size.",
  "optics.recap.lens_div": "Well done. You saw that a parallel ray seems to come from F, that the image is always on the object's side, upright and smaller.",

  // attempt (finding f or u)
  "optics.attempt.f": "Use 1/f = 1/u + 1/v. What is the focal length? Type just the number, in {unit}.",
  "optics.attempt.u": "Use 1/u = 1/f - 1/v. How far is the object? Type just the number, in {unit}.",

  // questions for a missing value
  "optics.ask.f": "What is the focal length, in {unit}? Type just the number.",
  "optics.ask.u": "How far is the object, in {unit}? Type just the number.",

  // how the reader found each number (shown in the "how I read it" panel)
  "optics.how.f_words": "f came from the words focal length.",
  "optics.how.f_eq": "f came from f =.",
  "optics.how.f_before": "f came from the number before focal length.",
  "optics.how.f_radius": "f is half of the radius of curvature.",
  "optics.how.f_other": "f is the other number.",
  "optics.how.u_eq": "u came from u =.",
  "optics.how.u_phrase": "u is how far the object is from the device.",
  "optics.how.u_other": "u is the other number.",
  "optics.how.v_eq": "v came from v =.",
  "optics.how.v_phrase": "v is how far the image is from the device.",
  "optics.how.no_unit": "No unit was typed, so I read the numbers as cm.",
  "optics.how.cartesian": "A minus sign on u was read as the object being on the incoming side; the drawing uses the plain distance.",
  "optics.how.kind_assumed": "The kind was not named, so I picked it from the numbers.",
  "optics.how.followup": "A number you typed afterwards.",

  // worked solution
  "optics.sol.formula": "The mirror and lens formula links the three distances.",
  "optics.sol.at_focus": "The object is at F ({f}), so 1/v would be 0: the rays leave parallel and no image forms.",
  "optics.sol.sub_f": "Put in the object distance {u} and the image distance {v}.",
  "optics.sol.result_f": "The focal length is {f}.",
  "optics.sol.rearrange_u": "Rearrange to find the object distance.",
  "optics.sol.sub_u": "Put in the focal length {f} and the image distance {v}.",
  "optics.sol.result_u": "The object is {u} away.",
  "optics.sol.rearrange_v": "Rearrange to find the image distance.",
  "optics.sol.sub_v": "Put in the focal length {f} and the object distance {u}.",
  "optics.sol.result_v.mirror.real": "The image distance is {v}. The image forms in front of the mirror.",
  "optics.sol.result_v.mirror.virtual": "The image distance is {v}. A minus sign means a virtual image, and it sits behind the mirror.",
  "optics.sol.result_v.lens.real": "The image distance is {v}. The image forms on the far side of the lens, away from the object.",
  "optics.sol.result_v.lens.virtual": "The image distance is {v}. A minus sign means a virtual image, and it sits on the same side of the lens as the object.",
  "optics.sol.mag": "The magnification tells the size and whether it is upside down.",
  "optics.sol.height": "The image height is the magnification times the object height.",

  // the reducer
  "session.predict.right": "Good guess. Let us watch why it lands there.",
  "session.predict.wrong": "Let us test it together.",
  "session.test.right": "Yes. That rule is the key.",
  "session.test.wrong": "Not quite yet. Watch the ray closely.",
  "session.attempt.right": "Yes, that matches. Let us see why.",
  "session.attempt.wrong": "Not quite. Check your numbers and try once more.",
  "session.attempt.unreadable": "I could not read that as a number. Type just the number.",
  "session.attempt.ladder_end": "That was a lot of help, and that is completely fine. Let us work it out together, then you will try one with new numbers.",
  "session.attempt.show": "Let us work it out together.",
  "session.hint": "Give me a hint",
  "session.stuck_btn": "I am still stuck",
  "session.stuck": "No problem. Here is a short video on just that idea. Then try again.",
  "session.next": "Now you try",
  "session.continue": "Continue",
  "session.finish": "Finish the lesson",
  "session.done": "Well done. Type another problem any time.",
  "session.done.check": "Good try. Seeing the answer is not the same as having it, so let us check it has stuck: one more like it, with new numbers.",
  "session.simpler.choose": "No problem. One thing at a time. Look at the picture, then tap the one that feels closest. A tap that misses is fine: it shows me what to explain.",
  "session.simpler.attempt": "Let us go slowly. Say what you are given, then what you are asked, then try just the number.",
  "session.simpler.reveal": "Let me say that again, slowly.",
  "session.simpler.explore": "Take your time. Move the object a little and watch what the image does. The glowing zone shows where to put it.",
  "session.skill_unknown": "A skill you practised",

  // skills
  "optics.skill.where": "Where the image forms",
  "optics.skill.ray": "How a ray parallel to the axis behaves",
  "optics.skill.size": "How the object's position changes the image",
  "optics.skill.formula": "Using 1/f = 1/u + 1/v",
};
