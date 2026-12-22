import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { sigmoid, scoreFeatures, scamProbability, combineScores } from "../src/lib/model.js";
import { extractFeatures } from "../src/lib/text.js";
import { parseMessage } from "../src/lib/parse.js";
import { stratifiedSplit, metrics, trainModel, vectorize } from "../scripts/train.mjs";

const weights = JSON.parse(readFileSync(join(process.cwd(), "src/model/weights.json"), "utf8"));
const evalInfo = JSON.parse(readFileSync(join(process.cwd(), "src/model/eval.json"), "utf8"));
const docs = JSON.parse(readFileSync(join(process.cwd(), "data/messages.json"), "utf8"));

const prob = (text) => scamProbability(weights, text, parseMessage(text)).prob;

describe("shipped model", () => {
  it("has a real trained weight set", () => {
    expect(weights.algorithm).toMatch(/logistic regression/);
    expect(weights.featureCount).toBeGreaterThan(1500);
    expect(typeof weights.bias).toBe("number");
    expect(Object.keys(weights.features).length).toBe(weights.featureCount);
  });

  it("scores a clear scam above 0.5", () => {
    expect(prob("Dear customer your account will be blocked. Share your OTP now at http://bank-verify.xyz")).toBeGreaterThan(0.5);
    expect(prob("Congratulations, you won 10 lakh. Pay 2000 processing fee on WhatsApp 9812345670")).toBeGreaterThan(0.5);
  });

  it("scores a normal bank message below 0.5", () => {
    expect(prob("Your A/c XX4431 has been debited Rs 320 on 20-12-26. Balance 8,220. Thank you.")).toBeLessThan(0.5);
    expect(prob("Your OTP is 448219 for login. Valid 10 minutes. Do not share it with anyone.")).toBeLessThan(0.5);
  });

  it("gives a probability between 0 and 1 for every dataset message", () => {
    for (const doc of docs.slice(0, 60)) {
      const p = prob(doc.text);
      expect(p).toBeGreaterThanOrEqual(0);
      expect(p).toBeLessThanOrEqual(1);
    }
  });
});

describe("scoring helpers", () => {
  it("sigmoid is bounded and centred", () => {
    expect(sigmoid(0)).toBeCloseTo(0.5, 6);
    expect(sigmoid(50)).toBeGreaterThan(0.99);
    expect(sigmoid(-50)).toBeLessThan(0.01);
  });

  it("scoreFeatures ignores features the model never saw", () => {
    const feats = new Map([["w:unknownword", 1]]);
    expect(scoreFeatures(weights, feats).z).toBeCloseTo(weights.bias, 6);
  });

  it("combines model and rules with a noisy OR", () => {
    expect(combineScores(0, 0)).toBe(0);
    expect(combineScores(1, 0)).toBe(100);
    expect(combineScores(0, 32)).toBe(70);
    expect(combineScores(0.1, 12)).toBeGreaterThan(combineScores(0.1, 0));
    expect(combineScores(0.9, 12)).toBeLessThanOrEqual(100);
    for (let p = 0; p < 1; p += 0.1) {
      expect(combineScores(p + 0.1, 20)).toBeGreaterThanOrEqual(combineScores(p, 20));
    }
  });
});

describe("evaluation file", () => {
  it("reports numbers that match the documented split", () => {
    expect(evalInfo.dataset.train).toBe(240);
    expect(evalInfo.dataset.test).toBe(60);
    expect(evalInfo.dataset.scam).toBeGreaterThanOrEqual(120);
    expect(evalInfo.dataset.legit).toBeGreaterThanOrEqual(120);
    const m = evalInfo.test.model;
    expect(m.tp + m.fp + m.tn + m.fn).toBe(60);
    expect(m.accuracy).toBeGreaterThan(0.8);
    expect(m.precision).toBeGreaterThan(0.8);
  });
});

describe("training code", () => {
  it("splits 80/20 and keeps the class balance", () => {
    const { train, test } = stratifiedSplit(docs, 0.2, 42);
    expect(train).toHaveLength(240);
    expect(test).toHaveLength(60);
    expect(test.filter((d) => d.label === "scam")).toHaveLength(30);
    expect(test.filter((d) => d.label === "legit")).toHaveLength(30);
  });

  it("is deterministic for the same seed", () => {
    const a = stratifiedSplit(docs, 0.2, 42).test.map((d) => d.id).join(",");
    const b = stratifiedSplit(docs, 0.2, 42).test.map((d) => d.id).join(",");
    expect(a).toBe(b);
  });

  it("never puts one message in both splits", () => {
    const { train, test } = stratifiedSplit(docs, 0.2, 42);
    const trainIds = new Set(train.map((d) => d.id));
    expect(test.some((d) => trainIds.has(d.id))).toBe(false);
  });

  it("computes a confusion matrix", () => {
    const m = metrics([1, 1, 0, 0], [1, 0, 0, 1]);
    expect(m).toMatchObject({ tp: 1, fp: 1, tn: 1, fn: 1 });
    expect(m.accuracy).toBe(0.5);
    expect(m.precision).toBe(0.5);
  });

  it("learns a tiny separable problem", () => {
    const small = [
      { text: "win prize click link claim lottery", label: "scam" },
      { text: "you won a prize click here", label: "scam" },
      { text: "otp do not share balance debited", label: "legit" },
      { text: "your otp is valid for ten minutes", label: "legit" },
    ];
    const names = [...new Set(small.flatMap((d) => [...extractFeatures(d.text).keys()]))].sort();
    const index = new Map(names.map((n, i) => [n, i]));
    const vectors = small.map((d) => vectorize(d, index));
    const model = trainModel(vectors, index.size, { l2: 0.0001, epochs: 600, lr: 0.5 });
    const score = (doc) => {
      const v = vectorize(doc, index);
      let z = model.b;
      v.idx.forEach((i, k) => {
        z += model.w[i] * v.val[k];
      });
      return sigmoid(z);
    };
    expect(score(small[0])).toBeGreaterThan(0.5);
    expect(score(small[3])).toBeLessThan(0.5);
  });
});
