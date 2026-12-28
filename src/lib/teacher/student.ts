import { bankLesson } from "./bank";
import { chapters, question as practice } from "@/data/jeeData";
import { type Lesson } from "../tutor";
import { algebra, normalize, worked } from "./algebra";
import lessons from "./lessons.json";
import { compute, explain } from "./compute";
import { asset, embed } from "./embeddings.mjs";

let index: number[][][];
async function match(q: string) {
  index ??= asset("index.json");
  const v = await embed(q);
  const scores = index.map((row) =>
    Math.max(...row.map((s) => s.reduce((sum, x, i) => sum + x * v[i], 0))),
  );
  const best = Math.max(...scores);
  return best >= 0.47 ? lessons[scores.indexOf(best)] : null;
}

function coordinates(q: string) {
  const pairs = Array.from(
    q.matchAll(
      /[(\[]\s*(-?\d{1,5})\s*,\s*(-?\d{1,5})(?:\s*,\s*(-?\d{1,5}))?\s*[\])]/g,
    ),
    (m) => m.slice(1).filter(Boolean).map(Number),
  );
  if (pairs.length !== 2 || pairs[0].length !== pairs[1].length) return;
  const [u, v] = pairs;
  const [a, b, c] = u,
    [d, e, f] = v;
  if (q.includes("dot product") || q.includes("scalar product")) {
    const sum = u.reduce((s, n, i) => s + n * v[i], 0);
    return worked(
      "The dot product is a scalar. Pair entries on the same axis.",
      "$u\\cdot v=\\sum_i u_i v_i$",
      [
        "Multiply and add $" +
          u.map((n, i) => "(" + n + ")(" + v[i] + ")").join("+") +
          "$.",
      ],
      "$u\\cdot v=" + sum + "$",
      "Vectors",
    );
  }
  if (q.includes("cross product") && u.length === 3) {
    return worked(
      "Calculate the cross product in the order given.",
      "$u\\times v=(u_2v_3-u_3v_2, u_3v_1-u_1v_3, u_1v_2-u_2v_1)$",
      [
        "Compute the three signed minors. The first is $(" +
          b +
          ")(" +
          f +
          ")-(" +
          c +
          ")(" +
          e +
          ")=" +
          (b * f - c * e) +
          "$.",
        "Cycle the coordinate indices to get the next two components.",
      ],
      "$(" + [b * f - c * e, c * d - a * f, a * e - b * d].join(",") + ")$",
      "Vectors",
    );
  }
  if (q.includes("distance")) {
    const delta = v.map((x, i) => x - u[i]),
      n = delta.reduce((s, x) => s + x * x, 0);
    return worked(
      "Use Pythagoras across the coordinate axes.",
      "$d^2=\\sum_i(v_i-u_i)^2$",
      [
        "The displacement is $(" + delta.join(",") + ")$.",
        "Square and sum the components to get $d^2=" + n + "$.",
      ],
      q.includes("squared")
        ? "$d^2=" + n + "$"
        : "$d=" +
            (Number.isInteger(Math.sqrt(n))
              ? Math.sqrt(n)
              : "\\sqrt{" + n + "}") +
            "$",
      u.length === 3 ? "3D geometry" : "Coordinate geometry",
    );
  }
  if (u.length === 2 && /slope|gradient/.test(q)) {
    return worked(
      "Slope is rise divided by run.",
      "$m=(y_2-y_1)/(x_2-x_1)$",
      [
        "The vertical change is " +
          (e - b) +
          " and the horizontal change is " +
          (d - a) +
          ".",
      ],
      a === d
        ? b === e
          ? "These points coincide, so no unique line is determined."
          : "A vertical line has undefined slope."
        : "$m=" +
            (Number.isInteger((e - b) / (d - a))
              ? (e - b) / (d - a)
              : "\\frac{" + (e - b) + "}{" + (d - a) + "}") +
            "$",
      "Coordinate geometry",
    );
  }
  if (u.length === 2 && /determinant|det\b/.test(q)) {
    return worked(
      "For a two-by-two matrix subtract the off-diagonal product from the diagonal product.",
      "$\\det A=ad-bc$",
      [
        "The diagonal product is $(" + a + ")(" + e + ")=" + a * e + "$.",
        "The other product is $(" + b + ")(" + d + ")=" + b * d + "$.",
      ],
      "$\\det A=" + (a * e - b * d) + "$",
      "Matrices",
    );
  }
}
function previous(history: string[]) {
  // Treat prior replies as untrusted. Recompute from the last problem only.
  for (const raw of [...history].reverse()) {
    try {
      const q = JSON.parse(raw)?.question;
      if (typeof q === "string" && q.length <= 2400 && !followUp(normalize(q)))
        return normalize(q);
    } catch {}
  }
}
function followUp(q: string) {
  return (
    /^(?:(?:what (?:about|if)|and|now|evaluate (?:it )?|find it )\s*)?(?:at |when |for )?x\s*=\s*-?\d+(\.\d+)?$/.test(
      q,
    ) ||
    /^(?:why|how|explain (?:it|that|step \d+|again)|show (?:the )?steps|(?:please )?(?:differentiate|integrate) (?:it|that))$/.test(
      q,
    )
  );
}
export async function solveQuestion(
  question: string,
  history: string[],
  language?: string,
): Promise<Lesson | null> {
  const lesson = await teach(question, history);
  if (lesson) {
    if (!language || language === "English") return lesson;
    // Keep the exact solver's result, even when requesting a second language.
    const hindi = language === "Hindi";
    const linear = normalize(question)
      .replace(/^solve\s+/, "")
      .replace(/\s+/g, "")
      .match(/^([+-]?\d+)x([+-]\d+)=(-?\d+)$/);
    if (linear && Number(linear[1]) !== 0) {
      const [, a, b, c] = linear.map(Number);
      return {
        ...lesson,
        concept: hindi
          ? "एक चर वाला रैखिक समीकरण"
          : "Ek variable ki linear equation",
        steps: [
          (hindi
            ? "दोनों ओर से स्थिर पद हटाएँ। "
            : "Dono taraf se constant hatao. ") +
            "$" +
            a +
            "x=" +
            c +
            "-(" +
            b +
            ")=" +
            (c - b) +
            "$",
          (hindi
            ? "अब दोनों पक्षों को गुणांक से भाग दें। "
            : "Ab dono taraf coefficient se divide karo. ") +
            "$x=(" +
            (c - b) +
            ")/(" +
            a +
            ")$",
          hindi
            ? "मान को मूल समीकरण में रखकर जाँचें।"
            : "Value ko original equation mein rakh kar check karo.",
        ],
      };
    }
    const translated = await explain(
      "Explain this maths solution. Keep the same maths and numerical values. Problem: " +
        question +
        "\nSolution: " +
        [lesson.formula, ...lesson.steps, lesson.answer]
          .join(" ")
          .slice(0, 1950),
      language,
    ).catch(() => null);
    if (translated)
      return {
        ...lesson,
        concept: translated.concept,
        steps: translated.steps,
        translated: true,
      };
    return { ...lesson, translated: false };
  }
  const q = normalize(question);
  const prior =
    (followUp(q) ||
      /^(?:what if|what about|instead|why |how did|explain (?:that|the |step )|now |and )/.test(
        q,
      )) &&
    previous(history);
  return explain(
    prior
      ? "Previous problem: " + prior + "\nFollow-up: " + question
      : question,
    language === "English" ? undefined : language,
  );
}

export async function teach(
  question: string,
  history: string[],
): Promise<Lesson | null> {
  const q = normalize(question);
  const prior = followUp(q) && previous(history);
  if (prior) {
    const at = q.match(/x\s*=\s*(-?\d+(?:\.\d+)?)$/);
    if (at) {
      const src = prior.replace(
        /\b(?:at|when|for)\s*(?:x\s*=\s*)?-?\d+(\.\d+)?$/,
        "",
      );
      return algebra(src + " at x=" + at[1]);
    }
    if (/^(?:please )?(?:differentiate|integrate)/.test(q)) {
      const src = prior.replace(
        /^(?:differentiate|integrate|find the derivative of|find the integral of)\s+/,
        "",
      );
      return algebra(
        (q.includes("integrate") ? "integrate " : "differentiate ") + src,
      );
    }
    const problem =
      bankLesson(prior) ??
      algebra(prior) ??
      coordinates(prior) ??
      (await compute(prior));
    if (problem) {
      const step = Number(q.match(/step (\d+)/)?.[1]) || 1;
      if (step > problem.steps.length) return null;
      const hint = prior.includes("integr")
        ? "Reverse the process by differentiating the result. A constant vanishes."
        : problem.concept.includes("slope")
          ? "For a power, the first-order term of $(x+h)^n$ is $nx^{n-1}h$. Dividing by $h$ explains the power rule."
          : problem.concept.includes("quadratic")
            ? "Completing the square gives $(2ax+b)^2=b^2-4ac$. Taking both square roots explains the two signs."
            : "Check the result by substituting it back into the original relationship.";
      return {
        ...problem,
        concept: problem.steps[step - 1],
        steps: [hint, ...problem.steps.filter((_, i) => i !== step - 1)],
      };
    }
  }
  const direct = bankLesson(question) ?? coordinates(q) ?? algebra(q);
  if (direct) {
    if (direct.steps.length === 1)
      direct.steps.push(
        "Use the stated formula with the given values and simplify to " +
          direct.answer +
          ".",
      );
    return direct;
  }
  // Examples are for explanations. Never use a neighbouring lesson's answer
  // for a calculation, proof or word problem.
  const prompt = prior || q;
  const problem =
    /[0-9=+^*/<>!∫π]|\b(?:solve|prove|verify|disprove|derive|evaluate|find|simplify|integrate|differentiate|calculate|compute|dice|coins?|determinant of|sum of|how many|show that|tossed|drawn|given that|a bag|if)\b/i.test(
      prompt,
    );
  if (problem) return await compute(prompt);
  const found = await match(prompt);
  if (!found) return null;

  const { prompts, ...lesson } = found;
  return {
    ...lesson,
    a: 1,
    b: 0,
    c: 0,
    source: "example",
    concept: lesson.concept,
  };
}

export async function coach(action: string, source: string) {
  if (action === "notes") {
    const related = await match(source);
    if (!related) return null;
    return worked(
      "Revision example based on the closest topic in your notes. " +
        related.concept,
      related.formula,
      related.steps,
      related.answer,
      related.topic,
    );
  }
  const id = chapters.indexOf(source);
  if (id < 0 || !["plan", "practice"].includes(action)) return null;
  const item = practice(6 * Math.floor(Math.random() * 18) + id);
  if (action === "plan")
    return worked(
      "A 45-minute revision session on " + source + ".",
      "10 minutes • Write the chapter formulas you remember, then check your notes.",
      [
        "25 minutes • Work through examples. Start with this question. " +
          item.front,
        "Check your approach. " + item.solution,
        "10 minutes • Try a similar question without hints. Mark the step you found hardest.",
      ],
      "Check your first answer against $" + item.answer + "$.",
    );
  return worked(
    item.front,
    "Solve it first, then compare your method.",
    [item.solution],
    "$" + item.answer + "$",
  );
}
