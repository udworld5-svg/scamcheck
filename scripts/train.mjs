// Trains the ScamCheck classifier: binary logistic regression over word
// unigrams, character 3-4 grams and a few structural features.
// Fully deterministic: fixed seed, full-batch gradient descent, zero init.
// Writes src/model/weights.json and src/model/eval.json.

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { extractFeatures } from "../src/lib/text.js";
import { parseMessage } from "../src/lib/parse.js";
import { runRules } from "../src/lib/rules.js";
import { combineScores } from "../src/lib/model.js";
import { verdictForScore } from "../src/lib/analyze.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SEED = 42;

function mulberry32(a) {
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(arr, rng) {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Stratified split: each class keeps its 80/20 share. */
export function stratifiedSplit(docs, testRatio = 0.2, seed = SEED) {
  const rng = mulberry32(seed);
  const byLabel = { scam: [], legit: [] };
  for (const d of docs) byLabel[d.label].push(d);
  const train = [];
  const test = [];
  for (const label of Object.keys(byLabel)) {
    const shuffled = shuffle(byLabel[label], rng);
    const cut = Math.round(shuffled.length * testRatio);
    test.push(...shuffled.slice(0, cut));
    train.push(...shuffled.slice(cut));
  }
  return { train: shuffle(train, rng), test: shuffle(test, rng) };
}

function buildVocab(trainDocs, minDf = 2) {
  const df = new Map();
  for (const doc of trainDocs) {
    const feats = extractFeatures(doc.text, parseMessage(doc.text));
    for (const key of feats.keys()) df.set(key, (df.get(key) || 0) + 1);
  }
  const names = [...df.entries()]
    .filter(([key, count]) => count >= minDf || key.startsWith("shape:") || key.startsWith("num:"))
    .map(([key]) => key)
    .sort();
  return names;
}

export function vectorize(doc, index) {
  const feats = extractFeatures(doc.text, parseMessage(doc.text));
  const idx = [];
  const val = [];
  for (const [name, value] of feats) {
    const i = index.get(name);
    if (i === undefined) continue;
    idx.push(i);
    val.push(value);
  }
  return { idx, val, y: doc.label === "scam" ? 1 : 0 };
}

const sigmoid = (x) => (x >= 0 ? 1 / (1 + Math.exp(-x)) : Math.exp(x) / (1 + Math.exp(x)));

export function trainModel(vectors, dim, { l2 = 0.002, epochs = 400, lr = 0.35 } = {}) {
  const w = new Float64Array(dim);
  const m = new Float64Array(dim);
  const v = new Float64Array(dim);
  let b = 0;
  let mb = 0;
  let vb = 0;
  const beta1 = 0.9;
  const beta2 = 0.999;
  const eps = 1e-8;
  const n = vectors.length;

  for (let epoch = 1; epoch <= epochs; epoch += 1) {
    const gw = new Float64Array(dim);
    let gb = 0;
    for (const doc of vectors) {
      let z = b;
      for (let k = 0; k < doc.idx.length; k += 1) z += w[doc.idx[k]] * doc.val[k];
      const err = sigmoid(z) - doc.y;
      for (let k = 0; k < doc.idx.length; k += 1) gw[doc.idx[k]] += (err * doc.val[k]) / n;
      gb += err / n;
    }
    for (let i = 0; i < dim; i += 1) {
      gw[i] += l2 * w[i];
      m[i] = beta1 * m[i] + (1 - beta1) * gw[i];
      v[i] = beta2 * v[i] + (1 - beta2) * gw[i] * gw[i];
      const mh = m[i] / (1 - Math.pow(beta1, epoch));
      const vh = v[i] / (1 - Math.pow(beta2, epoch));
      w[i] -= (lr * mh) / (Math.sqrt(vh) + eps);
    }
    mb = beta1 * mb + (1 - beta1) * gb;
    vb = beta2 * vb + (1 - beta2) * gb * gb;
    b -= (lr * (mb / (1 - Math.pow(beta1, epoch)))) / (Math.sqrt(vb / (1 - Math.pow(beta2, epoch))) + eps);
  }
  return { w, b };
}

function predict(model, index, doc) {
  const vec = vectorize(doc, index);
  let z = model.b;
  for (let k = 0; k < vec.idx.length; k += 1) z += model.w[vec.idx[k]] * vec.val[k];
  return sigmoid(z);
}

export function metrics(preds, labels) {
  let tp = 0, fp = 0, tn = 0, fn = 0;
  preds.forEach((p, i) => {
    const positive = p === 1;
    if (positive && labels[i] === 1) tp += 1;
    else if (positive && labels[i] === 0) fp += 1;
    else if (!positive && labels[i] === 0) tn += 1;
    else fn += 1;
  });
  const accuracy = (tp + tn) / preds.length;
  const precision = tp + fp === 0 ? 0 : tp / (tp + fp);
  const recall = tp + fn === 0 ? 0 : tp / (tp + fn);
  const f1 = precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
  const specificity = tn + fp === 0 ? 0 : tn / (tn + fp);
  return { tp, fp, tn, fn, accuracy, precision, recall, f1, specificity, total: preds.length };
}

function kFoldCV(docs, index, options, k = 5) {
  const rng = mulberry32(SEED + 7);
  const byLabel = { scam: shuffle(docs.filter((d) => d.label === "scam"), rng), legit: shuffle(docs.filter((d) => d.label === "legit"), rng) };
  const folds = Array.from({ length: k }, () => []);
  for (const label of Object.keys(byLabel)) {
    byLabel[label].forEach((doc, i) => folds[i % k].push(doc));
  }
  let correct = 0;
  let total = 0;
  for (let f = 0; f < k; f += 1) {
    const trainFold = docs.filter((d) => !folds[f].includes(d));
    const vectors = trainFold.map((d) => vectorize(d, index));
    const model = trainModel(vectors, index.size, options);
    for (const doc of folds[f]) {
      const p = predict(model, index, doc) >= 0.5 ? 1 : 0;
      if (p === (doc.label === "scam" ? 1 : 0)) correct += 1;
      total += 1;
    }
  }
  return correct / total;
}

function main() {
  const docs = JSON.parse(readFileSync(join(ROOT, "data/messages.json"), "utf8"));
  const scamCount = docs.filter((d) => d.label === "scam").length;
  const legitCount = docs.filter((d) => d.label === "legit").length;
  if (scamCount < 120 || legitCount < 120) {
    throw new Error(`Dataset too small: ${scamCount} scam, ${legitCount} legit`);
  }
  const { train, test } = stratifiedSplit(docs, 0.2, SEED);
  const vocab = buildVocab(train, 2);
  const index = new Map(vocab.map((name, i) => [name, i]));
  const trainVectors = train.map((d) => vectorize(d, index));

  const grid = [
    { l2: 0.0005, epochs: 300, lr: 0.35 },
    { l2: 0.002, epochs: 400, lr: 0.35 },
    { l2: 0.01, epochs: 400, lr: 0.3 },
    { l2: 0.05, epochs: 500, lr: 0.25 },
  ];
  const cvResults = grid.map((opt) => ({ ...opt, cv: kFoldCV(train, index, opt) }));
  const best = cvResults.reduce((a, b) => (b.cv > a.cv ? b : a));

  const model = trainModel(trainVectors, index.size, best);
  const weightMap = {};
  vocab.forEach((name, i) => {
    const value = Number(model.w[i].toFixed(5));
    if (value !== 0) weightMap[name] = value;
  });
  const weights = {
    version: 1,
    algorithm: "binary logistic regression (word + char n-grams)",
    l2: best.l2,
    epochs: best.epochs,
    learningRate: best.lr,
    featureCount: Object.keys(weightMap).length,
    vocabularySize: vocab.length,
    bias: Number(model.b.toFixed(5)),
    trainedOn: train.length,
    features: weightMap,
  };

  // Pure model evaluation on the held-out test set.
  const testPreds = test.map((d) => (predict(model, index, d) >= 0.5 ? 1 : 0));
  const testLabels = test.map((d) => (d.label === "scam" ? 1 : 0));
  const mlEval = metrics(testPreds, testLabels);

  // End to end (model + rule layer) evaluation on the same held-out set.
  const hybridPreds = [];
  const hybridScores = [];
  for (const doc of test) {
    const prob = predict(model, index, doc);
    const rules = runRules(doc.text, parseMessage(doc.text));
    const score = combineScores(prob, rules.score);
    hybridScores.push(score);
    hybridPreds.push(verdictForScore(score).key === "high" ? 1 : 0);
  }
  const hybridEval = metrics(hybridPreds, testLabels);
  const banded = hybridScores.map((s) => {
    const v = verdictForScore(s).key;
    return v;
  });
  const bandCounts = banded.reduce((acc, v) => ({ ...acc, [v]: (acc[v] || 0) + 1 }), {});

  // Rule-only baseline, for an honest comparison in the README. The threshold
  // is the point where any single red flag counts as a scam, which is the most
  // generous setting for a keyword-only system.
  const rulePreds = test.map((d) => (runRules(d.text, parseMessage(d.text)).score >= 30 ? 1 : 0));
  const ruleEval = metrics(rulePreds, testLabels);

  const evalOut = {
    trainedAt: "2026-12-22",
    dataset: {
      total: docs.length,
      scam: scamCount,
      legit: legitCount,
      train: train.length,
      test: test.length,
      split: "80/20 stratified, seed " + SEED,
      source: "synthetic messages written for this project",
    },
    model: {
      algorithm: weights.algorithm,
      l2: best.l2,
      epochs: best.epochs,
      featureCount: weights.featureCount,
      cvAccuracy: Number(best.cv.toFixed(4)),
      cvFolds: 5,
      grid: cvResults.map((r) => ({ l2: r.l2, epochs: r.epochs, cvAccuracy: Number(r.cv.toFixed(4)) })),
    },
    test: {
      model: mlEval,
      hybrid: hybridEval,
      rulesOnly: ruleEval,
      bandCounts,
    },
    notes: [
      "Accuracy is measured on the 20% test split that the model never trained on.",
      "The same split is used for every number above, so the comparison is fair.",
      "Messages are synthetic, so real-world accuracy will be lower and needs a pilot check.",
    ],
  };

  mkdirSync(join(ROOT, "src/model"), { recursive: true });
  writeFileSync(join(ROOT, "src/model/weights.json"), JSON.stringify(weights));
  writeFileSync(join(ROOT, "src/model/eval.json"), JSON.stringify(evalOut, null, 2));

  const pct = (x) => `${(x * 100).toFixed(1)}%`;
  console.log(`Dataset: ${docs.length} messages (${scamCount} scam, ${legitCount} legit)`);
  console.log(`Split: ${train.length} train / ${test.length} test, stratified, seed ${SEED}`);
  console.log(`Vocabulary: ${vocab.length} kept features (from ${weights.featureCount} non-zero)`);
  for (const r of cvResults) console.log(`  CV l2=${r.l2} epochs=${r.epochs}: ${pct(r.cv)}`);
  console.log(`Chosen: l2=${best.l2} epochs=${best.epochs} cv=${pct(best.cv)}`);
  console.log(`Test model: acc ${pct(mlEval.accuracy)} prec ${pct(mlEval.precision)} rec ${pct(mlEval.recall)} f1 ${pct(mlEval.f1)}`);
  console.log(`  confusion TP=${mlEval.tp} FP=${mlEval.fp} TN=${mlEval.tn} FN=${mlEval.fn}`);
  console.log(`Test hybrid: acc ${pct(hybridEval.accuracy)} prec ${pct(hybridEval.precision)} rec ${pct(hybridEval.recall)}`);
  console.log(`Test rules-only: acc ${pct(ruleEval.accuracy)} prec ${pct(ruleEval.precision)} rec ${pct(ruleEval.recall)}`);
  console.log(`Bands: ${JSON.stringify(bandCounts)}`);
}

if (process.argv[1] && process.argv[1].endsWith("train.mjs")) main();
