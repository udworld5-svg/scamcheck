// Multinomial (binary) logistic regression scorer. The weights are trained by
// scripts/train.mjs and shipped as JSON, so scoring is plain arithmetic and
// needs no library at runtime.

import { extractFeatures } from "./text.js";

export function sigmoid(x) {
  if (x >= 0) return 1 / (1 + Math.exp(-x));
  const e = Math.exp(x);
  return e / (1 + e);
}

/** Score a pre-computed feature map against a weights object. */
export function scoreFeatures(weights, features) {
  let z = weights.bias || 0;
  for (const [name, value] of features) {
    const w = weights.features[name];
    if (w !== undefined) z += w * value;
  }
  return { z, prob: sigmoid(z) };
}

/** Probability that the message is a scam, from raw text. */
export function scamProbability(model, text, parsed = null) {
  const features = extractFeatures(text, parsed);
  const { prob, z } = scoreFeatures(model, features);
  return { prob, z, featureCount: features.size };
}

export function combineScores(prob, ruleScore) {
  // Noisy-OR: either signal alone can raise the alarm, and both together are
  // stronger than either one. Rule evidence is scaled so that one decisive rule
  // (a request for an OTP, an arrest threat) already reaches the top band.
  const ruleRisk = Math.min(100, ruleScore * 2.2) / 100;
  const combined = 1 - (1 - prob) * (1 - ruleRisk);
  return Math.round(Math.max(0, Math.min(100, combined * 100)));
}
