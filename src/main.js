import model from "./model/weights.json";
import evalInfo from "./model/eval.json";
import { analyzeMessage, buildComplaintNote } from "./lib/analyze.js";
import { loadHistory, addToHistory, clearHistory } from "./lib/history.js";

const $ = (id) => document.getElementById(id);

const SAMPLES = {
  kyc: "Dear SBI customer, your KYC has expired. Your account will be blocked in 24 hours. Update now at http://sbi-kyc-verify.xyz",
  upi: "Hello, I sent you Rs 5,000 by mistake. Please approve the UPI collect request from my number to return the money. 9822113344@ybl",
  safe: "Your SBI A/c XX8891 has been debited Rs 450 on 22-12-26 to VPA tea.shop@ybl. Balance 12,300. Do not share your OTP with anyone.",
};

const state = { history: [], lastResult: null };

const esc = (value) =>
  String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const inr = (n) => new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(n);

function timeLabel(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

/* ---------- views ---------- */

function showView(name) {
  for (const view of document.querySelectorAll(".view")) {
    view.hidden = view.id !== `view-${name}`;
  }
  for (const tab of document.querySelectorAll(".tab")) {
    const active = tab.dataset.view === name;
    tab.classList.toggle("is-active", active);
    tab.setAttribute("aria-current", active ? "page" : "false");
  }
  window.scrollTo({ top: 0, behavior: "auto" });
}

/* ---------- result ---------- */

function flagMarkup(flags) {
  if (!flags.length) return "";
  return `
    <h3 class="section-title">What is wrong with it</h3>
    <p class="section-sub">Every red flag below points to the exact words in the message.</p>
    <ul class="flag-list">
      ${flags
        .map(
          (f) => `
        <li class="flag">
          <p class="flag-title">${esc(f.title)}</p>
          <p class="flag-detail">${esc(f.detail)}</p>
          <p class="flag-evidence">${esc(f.evidence)}</p>
        </li>`,
        )
        .join("")}
    </ul>`;
}

function actionMarkup(actions) {
  return `
    <h3 class="section-title">What to do now</h3>
    <ul class="action-list">
      ${actions
        .map(
          (a) => `
        <li class="action">
          <p class="action-title">${esc(a.title)}</p>
          <p class="action-detail">${esc(a.detail)}</p>
        </li>`,
        )
        .join("")}
    </ul>`;
}

function foundMarkup(result) {
  const bits = [];
  if (result.parsed.urls.length) bits.push(`Link: ${result.parsed.urls.map((u) => u.host).join(", ")}`);
  if (result.parsed.upiIds.length) bits.push(`UPI ID: ${result.parsed.upiIds.join(", ")}`);
  if (result.parsed.phones.length) bits.push(`Number: ${result.parsed.phones.slice(0, 2).join(", ")}`);
  if (result.parsed.amounts.length) bits.push(`Money: Rs ${result.parsed.amounts.map(inr).join(", ")}`);
  if (!bits.length) return "";
  return `<p class="breakdown">${bits.map(esc).join(" &middot; ")}</p>`;
}

function breakdownMarkup(result) {
  const b = result.breakdown;
  return `<p class="breakdown">Model score ${b.mlScore}/100 &middot; rule score ${b.ruleScore}/100 &middot; ${b.ruleHits} rule hit${
    b.ruleHits === 1 ? "" : "s"
  } &middot; ${b.featureCount} text features read. All of it runs on this device.</p>`;
}

function renderResult(result) {
  const box = $("result");
  state.lastResult = result;

  if (!result.ok) {
    box.innerHTML = `<div class="empty-state">${esc(result.message)}</div>`;
    return;
  }

  box.innerHTML = `
    <article class="verdict-card" data-tone="${result.verdict.tone}">
      <p class="verdict-eyebrow">Result</p>
      <h2 class="verdict-label" data-verdict="${result.verdict.key}">${esc(result.verdict.label)}</h2>
      <p class="verdict-summary">${esc(result.explanation)}</p>
      <div class="score-row">
        <div class="score-number">${result.score}<small>/100</small></div>
        <div class="score-caption">Risk score<br />0 is safe, 100 is a clear scam</div>
      </div>
      <div class="score-bar" role="img" aria-label="Risk score ${result.score} out of 100">
        <div class="score-fill" style="width: ${Math.max(3, result.score)}%"></div>
      </div>
    </article>
    ${flagMarkup(result.flags)}
    ${actionMarkup(result.actions)}
    <div class="copy-row">
      <button type="button" class="secondary-button" id="copy-note">Copy complaint note</button>
      <button type="button" class="secondary-button" id="reset-check">Check another message</button>
    </div>
    <p class="copy-status" id="copy-status" role="status" hidden></p>
    ${foundMarkup(result)}
    ${breakdownMarkup(result)}
  `;

  $("copy-note").addEventListener("click", () => copyComplaint(result));
  $("reset-check").addEventListener("click", resetCheck);
  box.scrollIntoView({ behavior: "smooth", block: "start" });
}

function copyComplaint(result) {
  const note = buildComplaintNote(result);
  const status = $("copy-status");
  const done = () => {
    status.textContent = "Complaint note copied. Send it to 1930 or your bank.";
    status.hidden = false;
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(note).then(done).catch(() => fallbackCopy(note, done));
  } else {
    fallbackCopy(note, done);
  }
}

function fallbackCopy(text, done) {
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  try {
    document.execCommand("copy");
    done();
  } catch {
    const status = $("copy-status");
    status.textContent = "Could not copy. Select the text below and copy it yourself.";
    status.hidden = false;
  }
  document.body.removeChild(area);
}

function resetCheck() {
  $("message-input").value = "";
  $("input-upi").value = "";
  $("input-phone").value = "";
  $("input-amount").value = "";
  $("char-count").textContent = "0";
  $("result").innerHTML = "";
  state.lastResult = null;
  $("message-input").focus();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

/* ---------- checking ---------- */

function runCheck(text) {
  const value = (text !== undefined ? text : $("message-input").value).trim();
  const error = $("input-error");
  error.hidden = true;

  if (value.length < 8) {
    error.textContent = "Add a little more of the message so the check has something to read.";
    error.hidden = false;
    return;
  }

  const result = analyzeMessage(value, model, {
    upi: $("input-upi").value,
    phone: $("input-phone").value,
    amount: $("input-amount").value,
  });
  renderResult(result);

  if (result.ok) {
    state.history = addToHistory({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      at: new Date().toISOString(),
      text: result.text,
      verdictKey: result.verdict.key,
      verdictLabel: result.verdict.label,
      tone: result.verdict.tone,
      score: result.score,
    });
    renderHistory();
  }
}

/* ---------- history ---------- */

const TONE_BY_KEY = { high: "danger", suspicious: "warn", safe: "ok" };

function renderHistory() {
  const list = $("history-list");
  const clearBtn = $("clear-history");
  if (!state.history.length) {
    list.innerHTML = `<div class="empty-state">No messages checked yet.<br />Your checks will appear here, on this device only.</div>`;
    clearBtn.disabled = true;
    clearBtn.style.opacity = "0.45";
    return;
  }
  clearBtn.disabled = false;
  clearBtn.style.opacity = "1";
  list.innerHTML = state.history
    .map(
      (entry) => `
      <button type="button" class="history-item" data-id="${esc(entry.id)}">
        <span class="history-top">
          <span class="pill" data-tone="${TONE_BY_KEY[entry.verdictKey] || "warn"}">${esc(entry.verdictLabel)} · ${entry.score}</span>
          <span class="history-time">${esc(timeLabel(entry.at))}</span>
        </span>
        <p class="history-text">${esc(entry.text)}</p>
      </button>`,
    )
    .join("");

  for (const item of list.querySelectorAll(".history-item")) {
    item.addEventListener("click", () => {
      const entry = state.history.find((e) => e.id === item.dataset.id);
      if (!entry) return;
      $("message-input").value = entry.text;
      $("char-count").textContent = String(entry.text.length);
      showView("check");
      runCheck(entry.text);
    });
  }
}

/* ---------- how it works ---------- */

function pct(x) {
  return `${(x * 100).toFixed(1)}%`;
}

function renderEval() {
  const t = evalInfo.test;
  const rows = [
    ["Accuracy", t.model.accuracy, t.hybrid.accuracy],
    ["Precision (scam)", t.model.precision, t.hybrid.precision],
    ["Recall (scam)", t.model.recall, t.hybrid.recall],
    ["F1 (scam)", t.model.f1, t.hybrid.f1],
  ];
  $("eval-table").innerHTML = rows
    .map(([label, a, b]) => `<tr><td>${label}</td><td>${pct(a)}</td><td>${pct(b)}</td></tr>`)
    .join("");
  $("eval-detail").textContent = `${evalInfo.dataset.test} messages held out for testing (${evalInfo.dataset.train} used for training). Split: ${evalInfo.dataset.split}. 5-fold cross-validation accuracy on the training set: ${pct(
    evalInfo.model.cvAccuracy,
  )}. Rules alone found ${t.rulesOnly.recall > 0 ? pct(t.rulesOnly.recall) : "0%"} of the scam messages, which is why the model matters.`;
  $("confusion").innerHTML = `
    <div>True scam, caught<strong>${t.model.tp}</strong></div>
    <div>Scam, missed<strong>${t.model.fn}</strong></div>
    <div>Real message, wrongly flagged<strong>${t.model.fp}</strong></div>
    <div>Real message, passed<strong>${t.model.tn}</strong></div>
  `;
}

/* ---------- boot ---------- */

function boot() {
  state.history = loadHistory();
  renderHistory();
  renderEval();

  $("message-input").addEventListener("input", (e) => {
    $("char-count").textContent = String(e.target.value.length);
  });

  $("check-button").addEventListener("click", () => runCheck());
  $("message-input").addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") runCheck();
  });

  for (const chip of document.querySelectorAll(".chip")) {
    chip.addEventListener("click", () => {
      const sample = SAMPLES[chip.dataset.sample];
      $("message-input").value = sample;
      $("char-count").textContent = String(sample.length);
      runCheck(sample);
    });
  }

  for (const tab of document.querySelectorAll(".tab")) {
    tab.addEventListener("click", () => showView(tab.dataset.view));
  }

  $("clear-history").addEventListener("click", () => {
    const sure = window.confirm("Remove every saved message from this device?");
    if (!sure) return;
    state.history = clearHistory();
    renderHistory();
  });

  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        /* offline install is a bonus; the checker works without it */
      });
    });
  }
}

boot();
