import { useState, useCallback } from "react";
import {
  PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis,
  Tooltip, ResponsiveContainer
} from "recharts";

/* ── Design tokens ── */
const B = {
  ci: "#5F5BF7", el: "#D8FB4B", ch: "#1C1C1E", bd: "#2B2B2E",
  g01: "#F4F4F5", g02: "#DDDDE0", g03: "#BBBBC1", g04: "#8E8E98", g05: "#55555B",
  fl: "#E66C38", ap: "#48B960", go: "#F3C215", lu: "#21AAA3", sk: "#34A6E7"
};

const IMPS = {
  revenue:     { l: "Revenue Loss",        i: "📉", c: B.fl },
  ux:          { l: "User Experience",     i: "🚪", c: B.go },
  compliance:  { l: "Compliance Risk",     i: "⚖️",  c: "#DC2626" },
  data:        { l: "Data Quality",        i: "📊", c: B.sk },
  engineering: { l: "Engineering Burden",  i: "🔧", c: B.g04 },
  performance: { l: "Site Performance",    i: "⚡", c: B.lu }
};

const SEVS = {
  critical: { bg: "#DC2626", t: "#fff" },
  high:     { bg: B.fl,      t: "#fff" },
  medium:   { bg: B.go,      t: B.ch  },
  low:      { bg: B.ap,      t: "#fff" },
  info:     { bg: B.sk,      t: "#fff" }
};

const sevO   = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };
const BENCH  = { critical: 0, high: 0, medium: 1, low: 2, info: 3, healthScore: 96 };
const API    = "https://api.anthropic.com/v1/messages";

/* ── Anthropic API helper with agentic tool loop ── */
async function callClaude({ messages, system, tools, mcp_servers, maxLoops = 10, onP }) {
  let m = [...messages];
  for (let i = 0; i < maxLoops; i++) {
    onP?.(i);
    const body = {
      model: "claude-sonnet-4-20250514",
      max_tokens: 8192,
      ...(system     ? { system }      : {}),
      ...(tools      ? { tools }       : {}),
      ...(mcp_servers ? { mcp_servers } : {}),
      messages: m
    };
    const r = await fetch(API, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    const d = await r.json();
    if (d.error) throw new Error(d.error.message);

    const tb = (d.content || []).filter(b => b.type === "tool_use" || b.type === "mcp_tool_use");
    if (d.stop_reason === "tool_use" && tb.length) {
      m.push({ role: "assistant", content: d.content });
      m.push({
        role: "user",
        content: tb.map(b => ({
          type: b.type === "mcp_tool_use" ? "mcp_tool_result" : "tool_result",
          tool_use_id: b.id,
          content: "Tool executed. Continue."
        }))
      });
    } else {
      return d;
    }
  }
  throw new Error("Max loops reached");
}

function extractText(d) {
  return (d.content || []).filter(b => b.type === "text").map(b => b.text).join("\n");
}

function xJSON(d) {
  const t = extractText(d);
  try {
    const p = JSON.parse(t.trim());
    if (Array.isArray(p) && p.length) return p;
  } catch {}
  const c = t.replace(/```json?\s*/g, "").replace(/```/g, "").trim();
  const match = c.match(/\[\s*\{[\s\S]*\}\s*\]/);
  if (match) {
    try {
      const p = JSON.parse(match[0]);
      if (Array.isArray(p) && p.length) return p;
    } catch {}
  }
  return null;
}

function xJSONObj(d) {
  const t = extractText(d);
  const c = t.replace(/```json?\s*/g, "").replace(/```/g, "").trim();
  const match = c.match(/\{[\s\S]*\}/);
  if (match) {
    try { return JSON.parse(match[0]); } catch {}
  }
  return null;
}

/* ── Phase 1: Traffic + company data prompts ── */
function trafficPromptClay(domain) {
  return `Get real data for "${domain}". Use the Clay MCP find-and-enrich-company tool with companyIdentifier "${domain}" and companyDataPoints including Website Traffic and Tech Stack. Also search the web for "${domain} monthly traffic similarweb". Respond with ONLY a JSON object (no markdown): {"estimatedMonthlyVisits":<num>,"confidence":"low|medium|high","source":"<where this came from>","techStack":["<tech>"],"cmpVendor":"<OneTrust|Cookiebot|TrustArc|Unknown>","tagManagers":["<GTM|etc>"],"companyName":"<name>","industry":"<industry>","employeeCount":<num|null>,"annualRevenue":"<range|null>"}`;
}

function trafficPromptWeb(domain) {
  return `Research "${domain}" to find: monthly web traffic estimates, the company name, industry, CMP vendor (OneTrust/Cookiebot/TrustArc), tag managers (GTM/Adobe), and key technologies. Search for: 1) "${domain} monthly visits traffic" 2) "${domain} OneTrust cookielaw cookie consent" 3) "${domain} Google Tag Manager". Respond with ONLY a JSON object (no markdown, no backticks): {"estimatedMonthlyVisits":<number>,"confidence":"low|medium|high","source":"<source>","techStack":["<tech>"],"cmpVendor":"<vendor>","tagManagers":["<tag managers>"],"companyName":"<name>","industry":"<industry>","employeeCount":<number|null>,"annualRevenue":"<range|null>"}`;
}

/* ── Phase 2: Evidence gathering prompt ── */
function evidencePrompt(url) {
  const h = new URL(url).hostname;
  return `Find concrete technical evidence about the consent management implementation on ${url}. Search for:
1. "${h}" - understand the site
2. "${h} OneTrust cookielaw cookie consent" - CMP details
3. "OneTrust OtAutoBlock.js auto-blocking broken scripts GTM" - known architectural issues
4. "${h} Google Tag Manager GTM dataLayer"
Identify: CMP vendor + version, GTM container ID, third-party scripts/pixels, consent mode config, auto-blocking references, OtAutoBlock.js. Also identify industry-specific compliance requirements.
Provide a DETAILED technical report with all evidence. Include specific script names, URLs, config details. This must be defensible in front of a technical buyer.`;
}

/* ── Phase 3: Findings analysis prompt ── */
function analysisPrompt(url, evidence, tData) {
  const h = new URL(url).hostname;
  const traffic  = tData?.estimatedMonthlyVisits;
  const cmp      = tData?.cmpVendor || "OneTrust";
  const tech     = (tData?.techStack || []).join(", ");
  const industry = tData?.industry || "unknown";
  return `You are a senior consent infrastructure auditor. Produce an audit for ${url} based on REAL evidence.
VERIFIED DATA:
- Domain: ${h} | Industry: ${industry} | CMP: ${cmp} | Tech: ${tech}
- Monthly Traffic: ${traffic ? traffic.toLocaleString() : "unknown"} | Company: ${tData?.companyName || h}
${tData?.annualRevenue ? `- Revenue: ${tData.annualRevenue}` : ""}
RESEARCH EVIDENCE:
---
${evidence}
---
RULES:
1. Every finding MUST be grounded in evidence above. No invented issues.
2. sourceEvidence must cite SPECIFIC things (script names, URLs, configs, known bugs).
3. estimatedTrafficImpactPct must be realistic.
4. ${traffic ? `Calculate estimatedAffectedSessions = ${traffic} * pct / 100.` : "Set estimatedAffectedSessions to null."}
5. verificationSteps must tell a technical buyer exactly how to confirm this in their browser DevTools.
6. Reference actual ${cmp} function names, configs, documented limitations.
OUTPUT ONLY a JSON array. No markdown. No backticks. Start with [ end with ].
Each object:
{"severity":"critical|high|medium|low|info","title":"Short VP-readable title","businessImpact":"revenue|ux|compliance|data|engineering|performance","whatsBroken":"Technical. Reference specific scripts, configs, behaviors.","whyItMatters":"Business impact with numbers. Reference ${traffic ? traffic.toLocaleString() + " monthly visits" : "site traffic"}.","howOneTrustCausesThis":"Specific ${cmp} architectural flaw. Actual function names, APIs, known bugs.","howTranscendIsDifferent":"Transcend solution: network-level enforcement, <50ms SDK, zero reloads, real-time consent, 360+ integrations.","estimatedTrafficImpactPct":<1-100>,"estimatedAffectedSessions":${traffic || "null"},"sourceEvidence":"SPECIFIC evidence. Script names, URLs, config details, known bug references.","verificationSteps":"Exact DevTools steps to confirm. Elements to inspect, network requests to monitor."}
Cover (where evidence supports): script blocking, GTM conflicts, race conditions, page reloads, analytics gaps, ad blocker vs OtAutoBlock.js, Consent Mode v2, pixels before consent, banner UX bounce, engineering burden, SPA issues, compliance gaps.
10-14 findings. ONLY JSON array.`;
}

/* ── Scoring ── */
function calcHealth(findings) {
  const w = { critical: 15, high: 10, medium: 5, low: 2, info: 0 };
  return Math.max(0, Math.min(100, 100 - findings.reduce((s, x) => s + (w[x.severity] || 0), 0)));
}

/* ── Number formatter ── */
const fn = n =>
  n >= 1e6 ? (n / 1e6).toFixed(1) + "M" :
  n >= 1e3 ? Math.round(n / 1e3) + "K" :
  "" + n;

/* ── HTML report builder (used for both download and print) ── */
function buildReportHTML(host, findings, traffic, healthScore, tData) {
  const today = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  const sevCounts = findings.reduce((a, f) => { a[f.severity] = (a[f.severity] || 0) + 1; return a; }, {});
  const esc = s => (s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const sb  = s => `<span style="background:${SEVS[s]?.bg || "#888"};color:${SEVS[s]?.t || "#fff"};padding:2px 6px;border-radius:3px;font-size:9px;font-weight:700;text-transform:uppercase;">${s}</span>`;
  const il  = k => ({ revenue: "Revenue Loss", ux: "User Experience", compliance: "Compliance Risk", data: "Data Quality", engineering: "Engineering Burden", performance: "Site Performance" }[k] || k);

  const fHTML = findings.map((f, i) => `
<div style="page-break-inside:avoid;margin-bottom:11px;border:1px solid #DDDDE0;border-radius:6px;overflow:hidden;">
  <div style="background:#F4F4F5;padding:6px 10px;display:flex;align-items:center;gap:6px;border-bottom:1px solid #DDDDE0;font-size:11px;">
    <span style="color:#8E8E98;font-weight:600;">${i + 1}.</span>${sb(f.severity)}
    <span style="font-weight:600;color:#1C1C1E;flex:1;">${esc(f.title)}</span>
    <span style="color:#55555B;background:#fff;padding:1px 5px;border-radius:3px;border:1px solid #DDDDE0;font-size:9px;">${il(f.businessImpact)}</span>
    ${f.estimatedTrafficImpactPct ? `<span style="color:#DC2626;font-weight:600;font-size:10px;">${f.estimatedTrafficImpactPct}%${f.estimatedAffectedSessions ? ` (~${fn(f.estimatedAffectedSessions)})` : ""}</span>` : ""}
  </div>
  <div style="padding:8px 10px;font-size:10px;line-height:1.6;">
    <div style="margin-bottom:5px;"><b style="color:#55555B;font-size:8px;text-transform:uppercase;">Impact:</b> <span style="color:#9A3412;">${esc(f.whyItMatters)}</span></div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:5px;">
      <div style="background:#FEF2F2;border-radius:4px;padding:5px 7px;">
        <div style="font-size:8px;text-transform:uppercase;color:#991B1B;margin-bottom:2px;"><span style="background:#E66C38;color:#fff;padding:0 3px;border-radius:2px;font-size:7px;font-weight:700;">ONETRUST</span> Problem</div>
        <div style="color:#991B1B;">${esc(f.howOneTrustCausesThis)}</div>
      </div>
      <div style="background:#F0FDF4;border-radius:4px;padding:5px 7px;">
        <div style="font-size:8px;text-transform:uppercase;color:#166534;margin-bottom:2px;"><span style="background:#5F5BF7;color:#fff;padding:0 3px;border-radius:2px;font-size:7px;font-weight:700;">TRANSCEND</span> Solution</div>
        <div style="color:#166534;">${esc(f.howTranscendIsDifferent)}</div>
      </div>
    </div>
    ${f.sourceEvidence ? `<div style="background:#EFF6FF;border-radius:3px;padding:4px 6px;font-size:9px;color:#1E40AF;margin-bottom:3px;"><b style="font-size:7px;text-transform:uppercase;">Evidence:</b> ${esc(f.sourceEvidence)}</div>` : ""}
    ${f.verificationSteps ? `<div style="background:#F5F3FF;border-radius:3px;padding:4px 6px;font-size:9px;color:#5B21B6;"><b style="font-size:7px;text-transform:uppercase;">Verify:</b> ${esc(f.verificationSteps)}</div>` : ""}
  </div>
</div>`).join("");

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Consent Audit – ${esc(host)}</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@300;400;500;600;700&display=swap');
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: 'Space Grotesk', Helvetica, Arial, sans-serif; color: #2B2B2E; font-size: 10px; line-height: 1.5; }
    @page { size: A4; margin: 14mm 16mm; }
    @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
  </style>
</head>
<body>
  <!-- Header -->
  <div style="display:flex;align-items:center;gap:7px;margin-bottom:18px;">
    <div style="width:22px;height:22px;border-radius:5px;background:#5F5BF7;display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:11px;">T</div>
    <span style="font-size:12px;font-weight:600;">Transcend</span>
    <span style="font-family:'Courier New',monospace;text-transform:uppercase;font-size:8px;letter-spacing:.08em;color:#8E8E98;">CONSENT INFRASTRUCTURE AUDIT</span>
  </div>

  <h1 style="font-size:20px;font-weight:700;color:#1C1C1E;border-bottom:3px solid #5F5BF7;padding-bottom:5px;margin-bottom:3px;">${esc(tData?.companyName || host)}</h1>
  <p style="font-size:10px;color:#8E8E98;margin-bottom:14px;">${today} | ${findings.length} findings | Health: ${healthScore}/100 vs benchmark: ${BENCH.healthScore}/100${traffic ? ` | Traffic: ~${fn(traffic)}/mo` : ""}</p>

  <!-- Executive summary -->
  <div style="background:#1C1C1E;border-radius:7px;padding:12px 16px;color:#fff;margin-bottom:12px;">
    <div style="font-family:'Courier New',monospace;text-transform:uppercase;font-size:8px;letter-spacing:.1em;color:#BBBBC1;margin-bottom:5px;">EXECUTIVE SUMMARY</div>
    <p style="font-size:11px;color:#DDDDE0;margin-bottom:6px;">
      This audit identified <strong style="color:#D8FB4B;">${findings.length} issues</strong> with consent infrastructure on ${esc(host)}.
      ${traffic ? ` With ~<strong style="color:#D8FB4B;">${fn(traffic)} monthly visits</strong>, these issues impact real sessions and revenue.` : ""}
      Score: <strong style="color:#FCA5A5;">${healthScore}/100</strong> vs <strong style="color:#86EFAC;">${BENCH.healthScore}/100</strong> for Transcend-managed sites.
    </p>
    <div style="display:flex;gap:4px;">${Object.entries(sevCounts).map(([s, c]) => `${sb(s)} <span style="font-size:10px;color:#ccc;">${c}</span>`).join(" ")}</div>
  </div>

  ${tData?.techStack?.length ? `<div style="margin-bottom:10px;padding:8px 12px;background:#F4F4F5;border:1px solid #DDDDE0;border-radius:5px;font-size:10px;"><b style="font-size:8px;text-transform:uppercase;color:#55555B;">Tech stack:</b> ${esc(tData.techStack.join(" · "))}</div>` : ""}

  <h2 style="font-size:12px;font-weight:600;color:#1C1C1E;border-bottom:1px solid #DDDDE0;padding-bottom:3px;margin-bottom:8px;">Detailed Findings</h2>
  ${fHTML}

  <!-- CTA footer -->
  <div style="page-break-inside:avoid;margin-top:12px;background:#F4F4F5;border:1px solid #DDDDE0;border-radius:7px;padding:12px;text-align:center;">
    <p style="font-size:12px;font-weight:600;color:#1C1C1E;margin-bottom:3px;">Legacy CMPs manage policy. Transcend manages the data.</p>
    <p style="font-size:10px;color:#55555B;max-width:440px;margin:0 auto;">Transcend enforces consent at the network and system level with 360+ integrations, real-time enforcement, and zero page reloads.</p>
  </div>
  <div style="margin-top:8px;text-align:center;font-size:8px;color:#BBBBC1;">Confidential | Prepared by Transcend | transcend.io</div>
</body>
</html>`;
}

/* ── PDF download via html2pdf.js (true PDF, no print dialog) ── */
async function downloadPDF(host, findings, traffic, healthScore, tData, setDownloading) {
  setDownloading(true);
  try {
    // Dynamically import to keep bundle split
    const html2pdf = (await import("html2pdf.js")).default;
    const html = buildReportHTML(host, findings, traffic, healthScore, tData);

    // Render into a hidden off-screen element so html2canvas can measure it
    const container = document.createElement("div");
    container.style.cssText = "position:fixed;left:-9999px;top:0;width:794px;background:#fff;";
    container.innerHTML = html;
    document.body.appendChild(container);

    const filename = `Transcend-Consent-Audit-${host.replace(/[^a-zA-Z0-9]/g, "-")}-${new Date().toISOString().slice(0, 10)}.pdf`;

    await html2pdf()
      .set({
        margin:      [12, 14, 12, 14],   // top, right, bottom, left (mm)
        filename,
        image:       { type: "jpeg", quality: 0.97 },
        html2canvas: { scale: 2, useCORS: true, logging: false },
        jsPDF:       { unit: "mm", format: "a4", orientation: "portrait" },
        pagebreak:   { mode: ["avoid-all", "css", "legacy"] }
      })
      .from(container.querySelector("body"))
      .save();

    document.body.removeChild(container);
  } catch (err) {
    console.error("PDF generation failed:", err);
    // Graceful fallback: open in new tab so user can print-to-PDF manually
    printReport(host, findings, traffic, healthScore, tData);
  } finally {
    setDownloading(false);
  }
}

/* ── Print-to-PDF fallback (opens new tab → Ctrl+P) ── */
function printReport(host, findings, traffic, healthScore, tData) {
  const html = buildReportHTML(host, findings, traffic, healthScore, tData);
  const w = window.open("", "_blank", "width=900,height=700");
  if (!w) { alert("Enable popups to print the report."); return; }
  w.document.write(html);
  w.document.close();
  setTimeout(() => w.print(), 800);
}

/* ── Charts ── */
function HealthGauge({ score, benchmark, label }) {
  const ang  = (score / 100) * 180;
  const bAng = (benchmark / 100) * 180;
  const col  = score >= 80 ? B.ap : score >= 50 ? B.go : "#DC2626";
  return (
    <div style={{ textAlign: "center" }}>
      <svg viewBox="0 0 200 120" width="180" height="108">
        <path d="M 20 100 A 80 80 0 0 1 180 100" fill="none" stroke={B.g02} strokeWidth="14" strokeLinecap="round" />
        <path d="M 20 100 A 80 80 0 0 1 180 100" fill="none" stroke={col} strokeWidth="14" strokeLinecap="round"
          strokeDasharray={`${(ang / 180) * 251.3} 251.3`} style={{ transition: "stroke-dasharray 1s" }} />
        <line
          x1={100 + 80 * Math.cos(Math.PI - (bAng * Math.PI / 180))}
          y1={100 - 80 * Math.sin(Math.PI - (bAng * Math.PI / 180))}
          x2={100 + 68 * Math.cos(Math.PI - (bAng * Math.PI / 180))}
          y2={100 - 68 * Math.sin(Math.PI - (bAng * Math.PI / 180))}
          stroke={B.ci} strokeWidth="3" strokeLinecap="round" />
        <text x="100" y="88" textAnchor="middle" fontSize="28" fontWeight="700" fill={col} fontFamily="Space Grotesk">{score}</text>
        <text x="100" y="106" textAnchor="middle" fontSize="10" fill={B.g04} fontFamily="Space Grotesk">/100</text>
      </svg>
      <div style={{ fontSize: 12, fontWeight: 600, color: B.ch, marginTop: -4 }}>{label}</div>
      <div style={{ fontSize: 11, color: B.g04, marginTop: 2 }}>Transcend benchmark: <span style={{ color: B.ci, fontWeight: 600 }}>{benchmark}</span></div>
    </div>
  );
}

function ImpactBar({ findings, traffic }) {
  const data = Object.entries(IMPS).map(([k, v]) => {
    const items  = findings.filter(f => f.businessImpact === k);
    const avgPct = items.length ? items.reduce((s, f) => s + (f.estimatedTrafficImpactPct || 0), 0) / items.length : 0;
    return { name: v.l, count: items.length, pct: Math.round(avgPct), fill: v.c, sessions: traffic ? Math.round(traffic * avgPct / 100) : null };
  }).filter(d => d.count > 0);

  return (
    <ResponsiveContainer width="100%" height={data.length * 44 + 20}>
      <BarChart data={data} layout="vertical" margin={{ left: 100, right: 60, top: 5, bottom: 5 }}>
        <XAxis type="number" hide />
        <YAxis type="category" dataKey="name" tick={{ fontSize: 12, fill: B.g05 }} axisLine={false} tickLine={false} width={95} />
        <Tooltip content={({ active, payload }) =>
          active && payload?.[0] ? (
            <div style={{ background: "#fff", border: `1px solid ${B.g02}`, borderRadius: 8, padding: "8px 12px", fontSize: 12, boxShadow: "0 2px 8px rgba(0,0,0,.1)" }}>
              <div style={{ fontWeight: 600 }}>{payload[0].payload.name}</div>
              <div>{payload[0].payload.count} issues</div>
              <div>~{payload[0].payload.pct}% sessions affected</div>
              {payload[0].payload.sessions && <div style={{ color: B.fl, fontWeight: 600 }}>~{payload[0].payload.sessions.toLocaleString()} sessions/mo</div>}
            </div>
          ) : null
        } />
        <Bar dataKey="count" radius={[0, 4, 4, 0]} barSize={20}>
          {data.map((d, i) => <Cell key={i} fill={d.fill} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

function SevPie({ findings }) {
  const data = Object.entries(
    findings.reduce((a, f) => { a[f.severity] = (a[f.severity] || 0) + 1; return a; }, {})
  )
    .map(([k, v]) => ({ name: k, value: v, fill: SEVS[k]?.bg }))
    .sort((a, b) => sevO[a.name] - sevO[b.name]);

  return (
    <ResponsiveContainer width="100%" height={180}>
      <PieChart>
        <Pie data={data} cx="50%" cy="50%" innerRadius={40} outerRadius={70} paddingAngle={3} dataKey="value"
          label={({ name, value }) => `${value} ${name}`} labelLine={false} style={{ fontSize: 10, fontFamily: "Space Grotesk" }}>
          {data.map((d, i) => <Cell key={i} fill={d.fill} />)}
        </Pie>
        <Tooltip />
      </PieChart>
    </ResponsiveContainer>
  );
}

function TrafficImpact({ findings, traffic }) {
  if (!traffic) return null;
  const totalPct = Math.min(100, findings.reduce((s, f) => s + (f.estimatedTrafficImpactPct || 0), 0));
  const affected = Math.round(traffic * totalPct / 100);
  return (
    <div style={{ background: "#FEF2F2", border: "1px solid #FCA5A566", borderRadius: 10, padding: "16px 20px" }}>
      <div style={{ fontFamily: "'Courier New',monospace", textTransform: "uppercase", fontSize: 9, letterSpacing: ".08em", color: "#991B1B", marginBottom: 10 }}>ESTIMATED TRAFFIC IMPACT</div>
      <div style={{ display: "flex", alignItems: "baseline", gap: 6, marginBottom: 4 }}>
        <span style={{ fontSize: 32, fontWeight: 700, color: "#DC2626" }}>{fn(affected)}</span>
        <span style={{ fontSize: 14, color: "#991B1B" }}>sessions/month affected</span>
      </div>
      <div style={{ fontSize: 13, color: "#991B1B" }}>
        Out of ~{fn(traffic)} monthly visits, approximately <strong>{totalPct}%</strong> impacted by consent infrastructure issues.
      </div>
    </div>
  );
}

function Box({ l, c, bg, bc, tag, tc, children }) {
  return (
    <div style={{ background: bg || "#fff", border: `1px solid ${bc || B.g02}`, borderRadius: 8, padding: "12px 16px" }}>
      <div style={{ fontFamily: "'Courier New',monospace", textTransform: "uppercase", fontSize: 9, letterSpacing: ".08em", color: B.g05, marginBottom: 6, display: "flex", alignItems: "center", gap: 5 }}>
        {tag && <span style={{ background: tc || B.fl, color: "#fff", padding: "1px 5px", borderRadius: 3, fontSize: 8, fontWeight: 700 }}>{tag}</span>}
        {l}
      </div>
      <div style={{ fontSize: 13, color: c || B.bd, lineHeight: 1.6 }}>{children}</div>
    </div>
  );
}

/* ──────────────────────── MAIN APP ──────────────────────── */
export default function App() {
  const [url,         setUrl]         = useState("https://www.homedepot.com/");
  const [useClay,     setUseClay]     = useState(false);
  const [status,      setStatus]      = useState("idle");
  const [progress,    setProgress]    = useState("");
  const [findings,    setFindings]    = useState([]);
  const [tData,       setTData]       = useState(null);
  const [expandedIdx, setExpandedIdx] = useState(null);
  const [error,       setError]       = useState("");
  const [host,        setHost]        = useState("");
  const [filter,      setFilter]      = useState("all");
  const [view,        setView]        = useState("broken");
  const [tab,         setTab]         = useState("dashboard");
  const [rawEvidence, setRawEvidence] = useState("");
  const [rawTraffic,  setRawTraffic]  = useState("");
  const [downloading, setDownloading] = useState(false);

  const run = useCallback(async () => {
    if (!url) return;
    setStatus("analyzing");
    setFindings([]); setError(""); setExpandedIdx(null);
    setFilter("all"); setTab("dashboard"); setTData(null);
    setRawEvidence(""); setRawTraffic("");

    try {
      const normalized = url.startsWith("http") ? url : `https://${url}`;
      const h = new URL(normalized).hostname.replace("www.", "");
      setHost(h);

      /* ── Phase 1: Company + traffic data ── */
      setProgress("Phase 1/3: Getting company & traffic data...");
      let td = null;
      try {
        const tArgs = useClay ? {
          system: "Use Clay MCP AND web search for real company data. Output ONLY raw JSON object.",
          messages: [{ role: "user", content: trafficPromptClay(h) }],
          tools: [{ type: "web_search_20250305", name: "web_search" }],
          mcp_servers: [{ type: "url", url: "https://api.clay.com/v3/mcp", name: "clay" }],
          maxLoops: 12,
          onP: i => setProgress(`Phase 1/3: Clay enrichment + web search... (step ${i + 1})`)
        } : {
          system: "Output ONLY raw JSON object. No markdown. No backticks.",
          messages: [{ role: "user", content: trafficPromptWeb(h) }],
          tools: [{ type: "web_search_20250305", name: "web_search" }],
          maxLoops: 8,
          onP: i => setProgress(`Phase 1/3: Researching company data... (search ${i + 1})`)
        };
        const tRes = await callClaude(tArgs);
        setRawTraffic(extractText(tRes));
        td = xJSONObj(tRes);
        if (td) setTData(td);
      } catch (e) {
        console.warn("Traffic phase failed:", e);
        setRawTraffic("Failed: " + e.message);
      }

      /* ── Phase 2: Technical evidence ── */
      setProgress("Phase 2/3: Collecting technical evidence...");
      const evRes = await callClaude({
        messages: [{ role: "user", content: evidencePrompt(normalized) }],
        tools: [{ type: "web_search_20250305", name: "web_search" }],
        maxLoops: 10,
        onP: i => setProgress(`Phase 2/3: Collecting evidence... (search ${i + 1})`)
      });
      const evidence = extractText(evRes);
      setRawEvidence(evidence);

      /* ── Phase 3: Findings generation ── */
      setProgress("Phase 3/3: Generating audit findings...");
      const aRes = await callClaude({
        system: "You ONLY output raw JSON arrays. Never markdown. Never backticks. Start with [ end with ].",
        messages: [{ role: "user", content: analysisPrompt(normalized, evidence, td) }],
        tools: [{ type: "web_search_20250305", name: "web_search" }],
        maxLoops: 4,
        onP: i => setProgress(`Phase 3/3: Generating findings... (step ${i + 1})`)
      });

      let parsed = xJSON(aRes);

      // Retry with simplified prompt if parsing failed
      if (!parsed) {
        setProgress("Retrying findings generation...");
        const retry = await callClaude({
          system: "Output ONLY raw JSON array.",
          messages: [{
            role: "user",
            content: `Generate 12 consent audit findings for ${normalized} as JSON array. Each: {"severity":"critical|high|medium|low|info","title":"string","businessImpact":"revenue|ux|compliance|data|engineering|performance","whatsBroken":"string","whyItMatters":"string","howOneTrustCausesThis":"string","howTranscendIsDifferent":"string","estimatedTrafficImpactPct":5,"estimatedAffectedSessions":null,"sourceEvidence":"string","verificationSteps":"string"}. RAW JSON ONLY.`
          }],
          maxLoops: 2,
          onP: () => {}
        });
        parsed = xJSON(retry);
      }

      if (!parsed?.length) throw new Error("Unable to generate findings. Please try again.");

      // Backfill affected sessions using traffic data
      if (td?.estimatedMonthlyVisits) {
        parsed.forEach(f => {
          if (f.estimatedTrafficImpactPct && !f.estimatedAffectedSessions) {
            f.estimatedAffectedSessions = Math.round(td.estimatedMonthlyVisits * f.estimatedTrafficImpactPct / 100);
          }
        });
      }

      parsed.sort((a, b) => (sevO[a.severity] || 4) - (sevO[b.severity] || 4));
      setFindings(parsed);
      setStatus("done");
      setProgress("");
    } catch (e) {
      console.error(e);
      setError(e.message);
      setStatus("error");
      setProgress("");
    }
  }, [url, useClay]);

  const traffic    = tData?.estimatedMonthlyVisits;
  const impCounts  = findings.reduce((a, f) => { a[f.businessImpact] = (a[f.businessImpact] || 0) + 1; return a; }, {});
  const sevCounts  = findings.reduce((a, f) => { a[f.severity]       = (a[f.severity]       || 0) + 1; return a; }, {});
  const filtered   = filter === "all" ? findings : findings.filter(f => f.businessImpact === filter);
  const healthScore = calcHealth(findings);

  return (
    <div style={{ minHeight: "100vh", background: "#fff", color: B.bd, fontFamily: "'Space Grotesk',-apple-system,Helvetica,Arial,sans-serif" }}>
      <link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@300;400;500;600;700&display=swap" rel="stylesheet" />
      <style>{`
        @keyframes spin    { to { transform: rotate(360deg); } }
        @keyframes fadeUp  { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
        .fc:hover { border-color: ${B.ci}44 !important; box-shadow: 0 2px 12px rgba(95,91,247,.08) !important; }
        .tb { transition: all .15s; cursor: pointer; border: none; background: none; padding: 7px 14px; font-family: inherit; font-size: 13px; font-weight: 500; border-radius: 6px; }
        .tb.a  { background: ${B.ci}; color: #fff; }
        .tb:not(.a) { color: ${B.g05}; }
        .tb:not(.a):hover { background: ${B.g01}; }
        .dl { cursor: pointer; border: 1px solid ${B.ci}; background: #fff; color: ${B.ci}; padding: 7px 14px; font-family: inherit; font-size: 12px; font-weight: 600; border-radius: 6px; display: inline-flex; align-items: center; gap: 5px; transition: all .15s; }
        .dl:hover { background: ${B.ci}; color: #fff; }
        .dl:disabled { opacity: .55; cursor: not-allowed; }
        .toggle { width: 36px; height: 20px; border-radius: 10px; border: none; cursor: pointer; position: relative; transition: background .2s; }
        .toggle::after { content: ''; position: absolute; width: 16px; height: 16px; border-radius: 50%; background: #fff; top: 2px; transition: left .2s; }
        .toggle.on  { background: ${B.ci}; } .toggle.on::after  { left: 18px; }
        .toggle.off { background: ${B.g03}; } .toggle.off::after { left: 2px; }
      `}</style>

      {/* ── Header ── */}
      <div style={{ borderBottom: `1px solid ${B.g02}`, padding: "12px 24px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ width: 28, height: 28, borderRadius: 6, background: B.ci, display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontWeight: 700, fontSize: 14 }}>T</div>
          <span style={{ fontSize: 15, fontWeight: 600, color: B.ch }}>Consent Infrastructure Audit</span>
          <span style={{ fontFamily: "'Courier New',monospace", textTransform: "uppercase", fontSize: 9, letterSpacing: ".08em", color: B.g05 }}>by Transcend</span>
        </div>

        {/* Export buttons — only shown when audit is complete */}
        {status === "done" && (
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <button
              className="dl"
              disabled={downloading}
              onClick={() => downloadPDF(host, findings, traffic, healthScore, tData, setDownloading)}
              title="Download as PDF file"
            >
              {downloading
                ? <><div style={{ width: 12, height: 12, border: `2px solid ${B.ci}`, borderTopColor: "transparent", borderRadius: "50%", animation: "spin .8s linear infinite" }} /> Generating…</>
                : <><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg> Download PDF</>
              }
            </button>
            <button
              className="dl"
              onClick={() => printReport(host, findings, traffic, healthScore, tData)}
              title="Open print preview (Ctrl+P to save as PDF)"
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
              Print PDF
            </button>
          </div>
        )}
      </div>

      {/* ── URL bar + Clay toggle ── */}
      <div style={{ padding: "14px 24px", borderBottom: `1px solid ${B.g02}` }}>
        <div style={{ display: "flex", gap: 10, maxWidth: 720, alignItems: "center" }}>
          <div style={{ flex: 1, position: "relative" }}>
            <span style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", fontFamily: "'Courier New',monospace", textTransform: "uppercase", fontSize: 9, letterSpacing: ".06em", color: B.g04 }}>URL</span>
            <input
              type="text" value={url}
              onChange={e => setUrl(e.target.value)}
              onKeyDown={e => e.key === "Enter" && run()}
              style={{ width: "100%", padding: "10px 12px 10px 42px", background: B.g01, border: `1px solid ${B.g02}`, borderRadius: 7, color: B.ch, fontSize: 14, fontFamily: "inherit", outline: "none", boxSizing: "border-box" }}
              onFocus={e => e.target.style.borderColor = B.ci}
              onBlur={e => e.target.style.borderColor = B.g02}
            />
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
            <button className={`toggle ${useClay ? "on" : "off"}`} onClick={() => setUseClay(!useClay)} aria-label="Toggle Clay enrichment" />
            <span style={{ fontSize: 11, color: useClay ? B.ci : B.g04, fontWeight: useClay ? 600 : 400 }}>Clay</span>
          </div>

          <button
            onClick={run}
            disabled={status === "analyzing"}
            style={{ padding: "10px 24px", background: status === "analyzing" ? B.g02 : B.ci, color: status === "analyzing" ? B.g04 : "#fff", border: "none", borderRadius: 7, fontSize: 14, fontWeight: 600, cursor: status === "analyzing" ? "not-allowed" : "pointer", fontFamily: "inherit", flexShrink: 0 }}
          >
            {status === "analyzing" ? "Auditing…" : "Run Audit"}
          </button>
        </div>

        {progress && (
          <div style={{ marginTop: 8, display: "flex", alignItems: "center", gap: 7, color: B.ci, fontSize: 13 }}>
            <div style={{ width: 13, height: 13, border: `2px solid ${B.ci}`, borderTopColor: "transparent", borderRadius: "50%", animation: "spin .8s linear infinite" }} />
            {progress}
          </div>
        )}
        {error && (
          <div style={{ marginTop: 8, padding: "8px 12px", background: "#FEF2F2", border: "1px solid #FCA5A5", borderRadius: 7, color: "#991B1B", fontSize: 13 }}>
            {error}
          </div>
        )}
      </div>

      {/* ── Idle state ── */}
      {status === "idle" && (
        <div style={{ padding: "55px 24px", textAlign: "center" }}>
          <div style={{ fontSize: 44, marginBottom: 12 }}>🔍</div>
          <h2 style={{ fontSize: 21, fontWeight: 600, color: B.ch, marginBottom: 6 }}>Show prospects where their CMP is costing them money</h2>
          <p style={{ color: B.g05, fontSize: 14, maxWidth: 520, margin: "0 auto", lineHeight: 1.6 }}>
            Audit any website's consent infrastructure. Get evidence-backed findings with verification steps, traffic impact analysis, and a downloadable PDF report.
          </p>
          <div style={{ display: "flex", gap: 8, justifyContent: "center", marginTop: 16, fontSize: 11, color: B.g04, flexWrap: "wrap" }}>
            {["Evidence-backed findings", "DevTools verification steps", "Traffic impact analysis", "Benchmark vs Transcend customers", "True PDF download"].map(t => (
              <span key={t} style={{ background: B.g01, border: `1px solid ${B.g02}`, borderRadius: 5, padding: "4px 10px" }}>{t}</span>
            ))}
            <span style={{ background: useClay ? `${B.ci}15` : B.g01, border: `1px solid ${useClay ? B.ci + "33" : B.g02}`, borderRadius: 5, padding: "4px 10px", color: useClay ? B.ci : B.g04 }}>
              Clay: {useClay ? "ON" : "OFF"} (toggle above)
            </span>
          </div>
        </div>
      )}

      {/* ══════════════ RESULTS ══════════════ */}
      {status === "done" && (
        <div style={{ maxWidth: 1000, margin: "0 auto", padding: "20px 24px 50px" }}>

          {/* Data source ribbon */}
          {tData && (
            <div style={{ background: `${B.ci}06`, border: `1px solid ${B.ci}18`, borderRadius: 8, padding: "8px 14px", marginBottom: 14, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", fontSize: 12 }}>
              <span style={{ fontFamily: "'Courier New',monospace", textTransform: "uppercase", fontSize: 9, letterSpacing: ".08em", color: B.ci, fontWeight: 600 }}>DATA</span>
              {tData.source       && <span style={{ color: B.g05 }}>Traffic: <strong style={{ color: B.ch }}>{tData.source}</strong></span>}
              {tData.cmpVendor && tData.cmpVendor !== "Unknown" && <span style={{ color: B.g05 }}>CMP: <strong style={{ color: B.fl }}>{tData.cmpVendor}</strong></span>}
              {tData.tagManagers?.length > 0 && <span style={{ color: B.g05 }}>Tags: <strong style={{ color: B.ch }}>{tData.tagManagers.join(", ")}</strong></span>}
            </div>
          )}

          {/* Tab bar */}
          <div style={{ display: "flex", gap: 4, background: B.g01, borderRadius: 8, padding: 3, marginBottom: 20, width: "fit-content" }}>
            {[["dashboard", "Dashboard"], ["findings", `Findings (${findings.length})`], ["sources", "Audit Trail"]].map(([k, l]) => (
              <button key={k} className={`tb ${tab === k ? "a" : ""}`} onClick={() => setTab(k)}>{l}</button>
            ))}
          </div>

          {/* ═══ DASHBOARD TAB ═══ */}
          {tab === "dashboard" && (
            <div style={{ animation: "fadeUp .3s ease" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 14, marginBottom: 18 }}>
                <div style={{ background: "#fff", border: `1px solid ${B.g02}`, borderRadius: 12, padding: "18px", textAlign: "center" }}>
                  <HealthGauge score={healthScore} benchmark={BENCH.healthScore} label="Consent Health Score" />
                </div>
                <div style={{ background: "#fff", border: `1px solid ${B.g02}`, borderRadius: 12, padding: "14px" }}>
                  <div style={{ fontFamily: "'Courier New',monospace", textTransform: "uppercase", fontSize: 9, letterSpacing: ".08em", color: B.g05, marginBottom: 8 }}>SEVERITY BREAKDOWN</div>
                  <SevPie findings={findings} />
                </div>
                <div style={{ display: "grid", gap: 8 }}>
                  <div style={{ background: "#fff", border: `1px solid ${B.g02}`, borderRadius: 12, padding: "14px 18px" }}>
                    <div style={{ fontSize: 26, fontWeight: 700, color: B.ci }}>{findings.length}</div>
                    <div style={{ fontSize: 12, color: B.g05 }}>Total Issues</div>
                  </div>
                  <div style={{ background: "#fff", border: `1px solid ${B.g02}`, borderRadius: 12, padding: "14px 18px" }}>
                    <div style={{ fontSize: 26, fontWeight: 700, color: "#DC2626" }}>{(sevCounts.critical || 0) + (sevCounts.high || 0)}</div>
                    <div style={{ fontSize: 12, color: B.g05 }}>Critical + High</div>
                  </div>
                  {traffic && (
                    <div style={{ background: "#fff", border: `1px solid ${B.g02}`, borderRadius: 12, padding: "14px 18px" }}>
                      <div style={{ fontSize: 26, fontWeight: 700, color: B.fl }}>{fn(traffic)}</div>
                      <div style={{ fontSize: 11, color: B.g05 }}>Monthly Visits <span style={{ fontSize: 10, color: B.g04 }}>({tData?.confidence || "est."})</span></div>
                    </div>
                  )}
                </div>
              </div>

              <TrafficImpact findings={findings} traffic={traffic} />

              <div style={{ background: "#fff", border: `1px solid ${B.g02}`, borderRadius: 12, padding: "18px", marginTop: 14 }}>
                <div style={{ fontFamily: "'Courier New',monospace", textTransform: "uppercase", fontSize: 9, letterSpacing: ".08em", color: B.g05, marginBottom: 10 }}>ISSUES BY BUSINESS IMPACT</div>
                <ImpactBar findings={findings} traffic={traffic} />
              </div>

              <div style={{ background: B.g01, border: `1px solid ${B.g02}`, borderRadius: 12, padding: "18px", marginTop: 14 }}>
                <div style={{ fontFamily: "'Courier New',monospace", textTransform: "uppercase", fontSize: 9, letterSpacing: ".08em", color: B.g05, marginBottom: 10 }}>YOUR SITE vs TRANSCEND CUSTOMERS</div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(5,1fr)", gap: 10 }}>
                  {["critical", "high", "medium", "low", "info"].map(s => (
                    <div key={s} style={{ textAlign: "center" }}>
                      <div style={{ fontSize: 10, textTransform: "uppercase", fontWeight: 600, color: B.g04, marginBottom: 6 }}>{s}</div>
                      <div style={{ display: "flex", gap: 8, justifyContent: "center", alignItems: "flex-end", height: 56 }}>
                        <div style={{ width: 26, background: SEVS[s]?.bg, borderRadius: "4px 4px 0 0", height: Math.max(8, (sevCounts[s] || 0) * 16), transition: "height .5s", display: "flex", alignItems: "flex-start", justifyContent: "center", paddingTop: 3 }}>
                          <span style={{ fontSize: 10, fontWeight: 700, color: SEVS[s]?.t }}>{sevCounts[s] || 0}</span>
                        </div>
                        <div style={{ width: 26, background: B.ci + "33", borderRadius: "4px 4px 0 0", height: Math.max(8, (BENCH[s] || 0) * 16), display: "flex", alignItems: "flex-start", justifyContent: "center", paddingTop: 3 }}>
                          <span style={{ fontSize: 10, fontWeight: 700, color: B.ci }}>{BENCH[s] || 0}</span>
                        </div>
                      </div>
                      <div style={{ display: "flex", gap: 8, justifyContent: "center", marginTop: 4, fontSize: 9 }}>
                        <span style={{ color: B.g05 }}>You</span><span style={{ color: B.ci }}>Bench</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ═══ FINDINGS TAB ═══ */}
          {tab === "findings" && (
            <div style={{ animation: "fadeUp .3s ease" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14, flexWrap: "wrap", gap: 8 }}>
                <div style={{ display: "flex", gap: 4, background: B.g01, borderRadius: 8, padding: 3 }}>
                  <button className={`tb ${view === "broken"  ? "a" : ""}`} onClick={() => setView("broken")}>What's Broken</button>
                  <button className={`tb ${view === "compare" ? "a" : ""}`} onClick={() => setView("compare")}>OneTrust vs Transcend</button>
                </div>
                <div style={{ display: "flex", gap: 3, flexWrap: "wrap" }}>
                  <button className={`tb ${filter === "all" ? "a" : ""}`} onClick={() => setFilter("all")}>All</button>
                  {Object.entries(IMPS).map(([k, v]) =>
                    impCounts[k]
                      ? <button key={k} className={`tb ${filter === k ? "a" : ""}`} onClick={() => setFilter(k)}>{v.i} {v.l} ({impCounts[k]})</button>
                      : null
                  )}
                </div>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {filtered.map((f, idx) => {
                  const s    = SEVS[f.severity] || SEVS.info;
                  const im   = IMPS[f.businessImpact];
                  const gi   = findings.indexOf(f);
                  const open = expandedIdx === gi;

                  return (
                    <div key={gi} className="fc"
                      onClick={() => setExpandedIdx(open ? null : gi)}
                      style={{ background: "#fff", border: `1px solid ${open ? B.ci + "44" : B.g02}`, borderRadius: 10, cursor: "pointer", transition: "all .2s", animation: `fadeUp .3s ease ${idx * .03}s both`, boxShadow: open ? "0 4px 16px rgba(95,91,247,.1)" : "0 1px 3px rgba(0,0,0,.04)" }}>

                      <div style={{ padding: "13px 16px", display: "flex", alignItems: "center", gap: 9 }}>
                        <span style={{ background: s.bg, color: s.t, padding: "2px 8px", borderRadius: 4, fontSize: 10, fontWeight: 700, textTransform: "uppercase", flexShrink: 0 }}>{f.severity}</span>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 14, fontWeight: 600, color: B.ch, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: open ? "normal" : "nowrap" }}>{f.title}</div>
                          {!open && <div style={{ fontSize: 12, color: B.g04, marginTop: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{(f.whyItMatters || "").substring(0, 110)}…</div>}
                        </div>
                        {f.estimatedTrafficImpactPct > 0 && (
                          <span style={{ fontSize: 11, fontWeight: 600, color: "#DC2626", flexShrink: 0 }}>
                            {f.estimatedTrafficImpactPct}%
                            {f.estimatedAffectedSessions
                              ? ` (~${fn(f.estimatedAffectedSessions)})`
                              : traffic ? ` (~${fn(Math.round(traffic * f.estimatedTrafficImpactPct / 100))})` : ""}
                          </span>
                        )}
                        {im && <span style={{ display: "flex", alignItems: "center", gap: 3, background: B.g01, border: `1px solid ${B.g02}`, borderRadius: 5, padding: "3px 8px", fontSize: 10, color: B.g05, flexShrink: 0 }}>{im.i} {im.l}</span>}
                        <span style={{ color: B.g03, fontSize: 13, flexShrink: 0, transform: open ? "rotate(180deg)" : "none", transition: "transform .2s" }}>▾</span>
                      </div>

                      {open && (
                        <div style={{ borderTop: `1px solid ${B.g02}`, padding: "0 16px 14px" }} onClick={e => e.stopPropagation()}>
                          {view === "broken" ? (
                            <div style={{ display: "grid", gap: 10, paddingTop: 12 }}>
                              <Box l="What's happening"           c={B.ch}>{f.whatsBroken}</Box>
                              <Box l="Why this costs you money"   c={B.fl}    bg="#FFF7ED" bc="#FDBA7466">{f.whyItMatters}</Box>
                              <Box l="Root cause"                 c="#991B1B" bg="#FEF2F2" bc="#FCA5A566" tag="ONETRUST" tc={B.fl}>{f.howOneTrustCausesThis}</Box>
                              {f.sourceEvidence   && <Box l="Evidence"                  c="#1E40AF" bg="#EFF6FF" bc="#93C5FD66" tag="SOURCE" tc={B.sk}>{f.sourceEvidence}</Box>}
                              {f.verificationSteps && <Box l="How to verify this yourself" c="#5B21B6" bg="#F5F3FF" bc="#C4B5FD66" tag="VERIFY" tc="#7C3AED">{f.verificationSteps}</Box>}
                            </div>
                          ) : (
                            <div style={{ display: "grid", gap: 10, paddingTop: 12 }}>
                              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                                <div style={{ background: "#FEF2F2", border: "1px solid #FCA5A566", borderRadius: 8, padding: "14px 16px" }}>
                                  <div style={{ fontFamily: "'Courier New',monospace", textTransform: "uppercase", fontSize: 9, letterSpacing: ".08em", marginBottom: 6, display: "flex", alignItems: "center", gap: 5 }}>
                                    <span style={{ background: B.fl, color: "#fff", padding: "1px 5px", borderRadius: 3, fontSize: 8, fontWeight: 700 }}>ONETRUST</span>
                                    <span style={{ color: "#991B1B" }}>THE PROBLEM</span>
                                  </div>
                                  <div style={{ fontSize: 13, color: "#991B1B", lineHeight: 1.6 }}>{f.howOneTrustCausesThis}</div>
                                </div>
                                <div style={{ background: "#F0FDF4", border: `1px solid ${B.ap}44`, borderRadius: 8, padding: "14px 16px" }}>
                                  <div style={{ fontFamily: "'Courier New',monospace", textTransform: "uppercase", fontSize: 9, letterSpacing: ".08em", marginBottom: 6, display: "flex", alignItems: "center", gap: 5 }}>
                                    <span style={{ background: B.ci, color: "#fff", padding: "1px 5px", borderRadius: 3, fontSize: 8, fontWeight: 700 }}>TRANSCEND</span>
                                    <span style={{ color: "#166534" }}>THE SOLUTION</span>
                                  </div>
                                  <div style={{ fontSize: 13, color: "#166534", lineHeight: 1.6 }}>{f.howTranscendIsDifferent}</div>
                                </div>
                              </div>
                              {f.sourceEvidence    && <Box l="Evidence" c="#1E40AF" bg="#EFF6FF" bc="#93C5FD66">{f.sourceEvidence}</Box>}
                              {f.verificationSteps && <Box l="Verify"   c="#5B21B6" bg="#F5F3FF" bc="#C4B5FD66">{f.verificationSteps}</Box>}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ═══ AUDIT TRAIL TAB ═══ */}
          {tab === "sources" && (
            <div style={{ animation: "fadeUp .3s ease" }}>
              <div style={{ background: "#fff", border: `1px solid ${B.g02}`, borderRadius: 10, padding: "18px", marginBottom: 14 }}>
                <div style={{ fontFamily: "'Courier New',monospace", textTransform: "uppercase", fontSize: 9, letterSpacing: ".08em", color: B.g05, marginBottom: 8 }}>METHODOLOGY</div>
                <div style={{ fontSize: 13, color: B.bd, lineHeight: 1.7, marginBottom: 14 }}>
                  Three-phase audit: <strong style={{ color: B.ci }}>(1)</strong> Company enrichment{useClay ? " via Clay (SimilarWeb traffic, tech stack)" : ""} + web search for traffic and tech data.
                  <strong style={{ color: B.ci }}> (2)</strong> Web research for CMP vendor, tag managers, scripts, and known architectural issues.
                  <strong style={{ color: B.ci }}> (3)</strong> Structured analysis mapping evidence to consent platform failure modes with traffic impact calculations.
                </div>

                {tData && (
                  <div style={{ background: B.g01, border: `1px solid ${B.g02}`, borderRadius: 8, padding: "12px 14px", marginBottom: 14 }}>
                    <div style={{ fontFamily: "'Courier New',monospace", textTransform: "uppercase", fontSize: 9, letterSpacing: ".08em", color: B.g05, marginBottom: 6 }}>COMPANY DATA{useClay ? " (CLAY + WEB)" : ""}</div>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, fontSize: 12 }}>
                      {tData.companyName            && <div><span style={{ color: B.g04 }}>Company:</span> <strong>{tData.companyName}</strong></div>}
                      {tData.industry               && <div><span style={{ color: B.g04 }}>Industry:</span> <strong>{tData.industry}</strong></div>}
                      {tData.estimatedMonthlyVisits && <div><span style={{ color: B.g04 }}>Traffic:</span> <strong style={{ color: B.ci }}>{fn(tData.estimatedMonthlyVisits)}/mo</strong></div>}
                      {tData.source                 && <div><span style={{ color: B.g04 }}>Source:</span> <strong>{tData.source}</strong></div>}
                      {tData.cmpVendor              && <div><span style={{ color: B.g04 }}>CMP:</span> <strong style={{ color: B.fl }}>{tData.cmpVendor}</strong></div>}
                      {tData.annualRevenue          && <div><span style={{ color: B.g04 }}>Revenue:</span> <strong>{tData.annualRevenue}</strong></div>}
                    </div>
                    {tData.techStack?.length > 0 && (
                      <div style={{ marginTop: 6, display: "flex", gap: 4, flexWrap: "wrap" }}>
                        {tData.techStack.map((t, i) => <span key={i} style={{ background: "#fff", border: `1px solid ${B.g02}`, borderRadius: 4, padding: "2px 7px", fontSize: 11, color: B.g05 }}>{t}</span>)}
                      </div>
                    )}
                  </div>
                )}

                <div style={{ fontFamily: "'Courier New',monospace", textTransform: "uppercase", fontSize: 9, letterSpacing: ".08em", color: B.g05, marginBottom: 6 }}>RESEARCH EVIDENCE</div>
                <div style={{ background: B.g01, border: `1px solid ${B.g02}`, borderRadius: 8, padding: "12px 14px", fontSize: 12, color: B.bd, lineHeight: 1.7, whiteSpace: "pre-wrap", maxHeight: 280, overflowY: "auto" }}>
                  {rawEvidence || "No data."}
                </div>
              </div>

              <div style={{ background: "#fff", border: `1px solid ${B.g02}`, borderRadius: 10, padding: "18px" }}>
                <div style={{ fontFamily: "'Courier New',monospace", textTransform: "uppercase", fontSize: 9, letterSpacing: ".08em", color: B.g05, marginBottom: 10 }}>PER-FINDING EVIDENCE & VERIFICATION</div>
                {findings.map((f, i) => (
                  <div key={i} style={{ padding: "8px 0", borderBottom: i < findings.length - 1 ? `1px solid ${B.g02}` : "none" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 3 }}>
                      <span style={{ background: SEVS[f.severity]?.bg, color: SEVS[f.severity]?.t, padding: "1px 6px", borderRadius: 3, fontSize: 9, fontWeight: 700, textTransform: "uppercase" }}>{f.severity}</span>
                      <span style={{ fontSize: 13, fontWeight: 600, color: B.ch }}>{f.title}</span>
                      {f.estimatedAffectedSessions && <span style={{ fontSize: 11, color: "#DC2626", fontWeight: 600, marginLeft: "auto" }}>~{fn(f.estimatedAffectedSessions)}</span>}
                    </div>
                    <div style={{ fontSize: 12, color: B.g05, lineHeight: 1.6, paddingLeft: 2 }}>{f.sourceEvidence || "General pattern."}</div>
                    {f.verificationSteps && <div style={{ fontSize: 11, color: "#5B21B6", lineHeight: 1.5, background: "#F5F3FF", borderRadius: 4, padding: "3px 7px", marginTop: 3 }}>🔍 {f.verificationSteps}</div>}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
