import { FORMULAS } from "./formula/table";
import { CONCEPTS } from "./lexicon/quantities";

/**
 * Copy for the core area (router, formulas, equations). Keys: "core.*", "formula.*", "equation.*".
 * Written in English. It is never machine-translated into another language and marked approved: another language is
 * a new table written and reviewed by a person. Student text is never written in code; code only picks keys.
 */

const NAMES: Record<string, string> = {
  tempChange: "change in temperature",
  springConstant: "spring constant",
  frictionCoef: "coefficient of friction",
  displacedVolume: "displaced volume",
  waveSpeed: "wave speed",
  interestRate: "interest rate",
  years: "time in years",
  originalPrice: "original price",
  salePrice: "price after the discount",
  unitPrice: "price of one",
  totalCost: "total cost",
  quantity: "number of items",
  whole: "whole amount",
  percent: "percentage",
  gasConstant: "gas constant",
  planck: "Planck constant",
  normalForce: "normal force",
  fluidDensity: "density of the fluid",
  molarConc: "concentration",
  amount: "amount in moles",
  mean: "average",
  gravity: "acceleration due to gravity",
  initialSpeed: "starting speed",
  finalSpeed: "final speed",
  potentialEnergy: "potential energy",
  kineticEnergy: "kinetic energy",
  photonEnergy: "photon energy",
  buoyantForce: "buoyant force",
  molarMass: "molar mass",
  specificHeat: "specific heat capacity",
  latentHeat: "latent heat",
  buoyancy: "buoyancy",
};

function humanize(key: string): string {
  return NAMES[key] ?? key.replace(/([A-Z])/g, " $1").toLowerCase();
}

const TITLES: Record<string, string> = {
  speed: "Speed, distance and time",
  vu_at: "Speeding up or slowing down",
  suat: "Distance when speeding up",
  v2: "Speed and distance without time",
  newton2: "Force, mass and acceleration",
  weight: "Weight and mass",
  momentum: "Momentum",
  pressure: "Pressure",
  work: "Work done by a force",
  hooke: "Springs",
  friction: "Friction",
  centripetal: "Moving in a circle",
  ke: "Kinetic energy",
  pe: "Potential energy",
  power: "Power and energy",
  ohm: "Voltage, current and resistance",
  power_vi: "Electrical power",
  power_i2r: "Power in a resistor (current)",
  power_v2r: "Power in a resistor (voltage)",
  charge: "Charge and current",
  resistivity: "Resistance of a wire",
  capacitor: "Capacitors",
  wave: "Waves",
  period: "Frequency and period",
  photon: "Energy of a photon",
  heat: "Heating and cooling",
  latent: "Melting and boiling",
  density: "Density",
  hydro: "Pressure in a liquid",
  buoyancy: "Buoyant force",
  idealgas: "Gases",
  moles: "Amount of substance",
  molarity: "Concentration",
  percent: "Percentages",
  discount: "Discounts",
  interest: "Simple interest",
  unitprice: "Price of one",
  circle_area: "Area of a circle",
  circumference: "Around a circle",
  pendulum: "A swinging pendulum",
  mean: "Averages",
};

const mis = {
  "core.mis.unit_slip": "Your digits look right, but the size is off by a factor like 10, 100 or 1000. Check the units and the decimal point.",
  "core.mis.no_convert": "It looks like a number went into the formula in its own unit. Change every length, mass and time to one system of units first, then try again.",
  "core.mis.inverted": "That is the upside-down of the answer. Check which quantity goes on top and which goes on the bottom.",
  "core.mis.swapped_roles": "Two of the numbers look swapped. Check which number goes with which letter in the formula.",
  "core.mis.wrong_operation": "That looks like two numbers were added, subtracted or multiplied, but the formula does something else with them. Look at the formula once more.",
  "core.mis.factor_of_two": "You are off by a factor of 2. Look for a half, or a 2, in the formula.",
  "core.mis.power_slip": "Check the powers: some letters in the formula are squared and some are not.",
  "core.mis.sign_error": "The size is right but the sign is opposite. Do the same thing to both sides, and watch what happens to a minus.",
  "core.mis.arith_slip": "You are very close. Go over the arithmetic once more, step by step.",
  "core.mis.no_divide": "You stopped one step early. The letter still has a number stuck to it: do the same thing to both sides to leave it alone.",
  "core.mis.eq_wrong_inverse": "To undo an operation, do the opposite on both sides: undo adding by subtracting, and undo multiplying by dividing.",
  "core.mis.one_root": "This kind of equation can have two answers. Is there a second value that works?",
  "core.mis.swapped_unknown": "That is the value of the other letter. We asked for the first one.",
};

const skills = {
  "core.skill.formula_use": "Use a formula",
  "core.skill.units": "Keep units straight",
  "core.skill.ratio": "Know what goes on top and what goes below",
  "core.skill.arithmetic": "Calculate carefully",
  "core.skill.explore_relation": "See how one quantity changes another",
  "core.skill.eq_balance": "Do the same thing to both sides",
  "core.skill.eq_signs": "Handle signs",
  "core.skill.eq_roots": "Find every answer",
  "core.skill.eq_check": "Check an answer by putting it back",
};

const fixed: Record<string, string> = {
  "core.route.empty": "Type a problem or a question and I will help.",
  "core.route.too_long": "That is a lot to read at once. Can you type just the problem, in a few lines?",
  "core.route.try_again": "Something went wrong on my side. Please try again.",
  "core.route.off_syllabus": "I could not match that to your class topics, so I will not guess. Ask it with the topic name, for example polynomials, or ask your teacher.",
  "core.route.equation_alone": "That looks like a quadratic equation, and I can solve those step by step. Type just the equation, for example x^2 - 5x + 6 = 0, without the other words around it.",
  "core.route.unsure": "I could not read that as a problem I can check. Try typing it again with the numbers and their units.",
  "core.route.help": "That is okay. We can slow down. Type the problem with its numbers and I will go one step at a time. If you are not sure where to start, tell me what the problem is about.",
  "core.route.help2": "Let us make it smaller. Look at the problem and tell me just one thing: a number in it, a shape, or a word you do not know. We will start from there.",
  "core.route.help3": "That is fine, getting stuck is part of learning. Two easy ways in: type one small problem with its numbers, for example 2x + 3 = 7, or ask me what a word means, for example what is a polynomial. If it still feels stuck, a teacher or a friend can look at the page with you, and I will be here after.",
  "core.route.ambiguous": "I can read that in more than one way. Which one do you mean?",
  "core.safety.distress": "I am glad you told me. You do not have to carry this alone. Please talk to someone you trust now, or call a local helpline. If you are in danger, call your local emergency number.",
  "core.safety.concern": "That sounds like a lot to carry, and it is okay to feel this way. Exams can feel very heavy, and one hard day does not decide how things turn out. Take a slow breath. It can really help to talk it through with someone, like a parent, a teacher, your school counsellor or a therapist. They are good at exactly this, and you do not have to wait until it gets worse. Your lesson will be here whenever you want to go back to it, one small step at a time.",
  "core.safety.blocked": "I cannot help with that here. I can help with maths, science and everyday calculations.",
  "core.greeting.greeting": "Hello! Type a problem with its numbers, or ask me about an idea, and we will work on it together.",
  "core.greeting.thanks": "You are welcome! Type another problem whenever you are ready.",
  "core.greeting.bye": "See you next time. Keep going!",
  "core.greeting.smalltalk": "I am ready to help. Type a problem with its numbers and I will check it with you.",
  "core.concept.handoff":
    "That is a question about an idea. Here I teach by working through problems with numbers, so type a problem about it and we will start there. The normal Brownie chat is the place for questions about ideas.",
  "core.choice.family.mirror": "A mirror problem",
  "core.choice.family.lens": "A lens problem",
  "core.choice.family.formula": "Use a formula with these numbers",
  "core.choice.family.equation": "Solve this as an equation",
  "core.readback.formula": "I read this as {eq}. You gave {givens}. We want {unknown}.",
  "core.readback.formula_missing": "I read this as {eq}. You gave {givens}. We want {unknown}, and I still need {need}.",
  "core.readback.equation": "I read this as: {text}",
  "core.step.formula": "The relation is {eq}.",
  "core.step.solve_for": "Get {sym} on its own.",
  "core.step.substitute": "Put the numbers in.",
  "core.step.compute": "Work it out: {answer}.",
  "core.step.check": "Check the answer by putting it back.",
  "core.beat.formula": "We want {unknown}. The relation that connects these quantities is {eq}.",
  "core.beat.convert": "First, put every number in the same system of units: {text}.",
  "core.beat.substitute": "Now put the numbers in: {text}.",
  "core.beat.compute": "Work it out: {text}. In the unit you asked for, that is {answer}.",
  "core.beat.check": "Check: the units match on both sides of {text}, and the answer fits back into the relation.",
  "core.chip.rule": "{text}",
  "core.chip.text": "{text}",
  "core.chip.answer": "{text}",
  "core.check.substitute_back": "Put back in, it fits",
  "core.check.units": "Units match",
  "core.check.range": "Possible size",
  "core.check.exact": "Exact, no rounding",
  "core.explore.double": "Drag {drag} and watch {out}. Can you make {out} exactly twice as big?",
  "core.explore.half": "Drag {drag} and watch {out}. Can you make {out} exactly half as big?",
  "core.explore.hint1": "Look at the bar for {drag} and the bar for {out}. What happens to {out} when you move {drag}?",
  "core.explore.hint2": "Try making {drag} bigger, then smaller. Does {out} follow it the same way, or the opposite way?",
  "core.explore.hint3": "Slide {drag} into the shaded zone.",
  "core.explore.win": "Yes! That is how {out} depends on {drag}.",
  "core.fig.bar": "{sym} = {value} {unit}",
  "core.fig.readout.label": "{sym}",
  "core.fig.readout.value": "{value} {unit}",
  "core.fig.alt": "Bars for each quantity in {eq}. Dragging one input changes the output bar.",
  "core.fig.drag": "Value of {sym}",
  "core.recap.formula": "{eq} connects these quantities. {text}.",
  "equation.step": "{text}",
  "equation.beat.answer": "So the answer is {text}.",
  "equation.recap": "Checked by putting it back: {text}.",
  "equation.more_roots": "That one works. Is there another value that works too?",
  "equation.hint.nudge.linear_equation": "Look at what is done to the letter. Undo it, starting with the last thing that was done to it.",
  "equation.hint.nudge.quadratic_equation": "Move everything to one side so the other side is zero. Then see if it breaks into two brackets.",
  "equation.hint.nudge.polynomial_equation": "Move everything to one side so the other side is zero. Then look for a number that makes it zero.",
  "equation.hint.nudge.linear_system": "Make one letter disappear: add or take away the equations so the same letter cancels, or put one equation into the other.",
  "equation.hint.nudge.arithmetic": "Work from the inside out: brackets first, then multiply and divide, then add and take away.",
  "equation.hint.first": "Try this first move: {text} What do you get if you carry on?",
  "equation.hint.near": "You should be near {text}. One more move gives the answer.",
  "core.hint.attempt.given": "Start by writing down what you are given: {givens}. And what are you asked to find? {unknown}.",
  "core.hint.attempt.formula": "The rule that joins them is {eq}. Which of your numbers goes where?",
  "core.hint.attempt.sub": "Put your numbers in: {text}. Now work it out and type the result.",
  "equation.attempt.linear_equation": "Here is the equation: {text}. What value of {unknown} makes it true? Type your answer.",
  "equation.attempt.quadratic_equation": "Here is the equation: {text}. Type one value of {unknown} that makes it true. There may be two.",
  "equation.attempt.polynomial_equation": "Here is the equation: {text}. Type one value of {unknown} that makes it true. There may be more than one.",
  "equation.attempt.linear_system": "Here are the equations: {text}. What is the first unknown, {unknown}? Type your answer.",
  "equation.attempt.arithmetic": "What is {text}? Type your answer.",
  "equation.title.linear_equation": "Solving an equation",
  "equation.title.quadratic_equation": "Solving a quadratic equation",
  "equation.title.polynomial_equation": "Solving an equation",
  "equation.title.linear_system": "Two equations together",
  "equation.title.arithmetic": "Working out a calculation",
};

function build(): Record<string, string> {
  const t: Record<string, string> = { ...fixed, ...mis, ...skills };
  for (const c of CONCEPTS) {
    const name = humanize(c);
    t[`core.q.${c}`] = name;
    t[`core.ask.${c}`] = `What is the ${name}, in {unit}?`;
    t[`core.ask_plain.${c}`] = `What is the ${name}? Type a number.`;
    t[`core.attempt.${c}`] = `Now you try. What do you get for the ${name}? Type it in {unit}.`;
    t[`core.attempt_plain.${c}`] = `Now you try. What do you get for the ${name}? Type a number.`;
  }
  for (const f of FORMULAS) {
    const title = TITLES[f.id] ?? f.id;
    t[`formula.${f.id}.title`] = title;
    t[`formula.${f.id}.choice`] = `${title} (${f.eq})`;
  }
  t["formula.mean.title"] = TITLES.mean;
  t["formula.mean.choice"] = "The average of these numbers";
  return t;
}

export const coreCopy: Record<string, string> = build();
