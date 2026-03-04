# CLAUDE.md — AuditAp

Transcend Consent Infrastructure Audit Tool. AI-powered, browser-side React app that audits any website's consent management platform (CMP) and generates an evidence-backed report for sales teams.

---

## Project overview

The app has **two views**, toggled via the top-right nav:

| View | File | Description |
|------|------|-------------|
| **Audit Tool** | `src/AuditTool.jsx` | Main product. Enter a URL, run a 3-phase AI audit, download a PDF report. |
| **Pipeline** | `src/Pipeline.jsx` | Internal sales enablement viz showing the 4-step audit pipeline (Scan → Enrich → Report → Demo). |

`src/App.jsx` is a thin wrapper that renders either view and provides the nav switcher.

---

## Tech stack

| Layer | Choice |
|-------|--------|
| Framework | React 18 (Vite) |
| Charts | Recharts |
| PDF generation | `html2pdf.js` (wraps `html2canvas` + `jsPDF`) |
| API | Anthropic Messages API (`claude-sonnet-4-20250514`) directly from the browser |
| Enrichment (optional) | Clay MCP server via `mcp_servers` |
| Fonts | Space Grotesk (Google Fonts CDN) |
| Build | Vite 6 |

No backend. All API calls go directly from the browser.

---

## Directory structure

```
AuditAp/
├── index.html            # Vite entry point
├── vite.config.js        # Vite config (port 5173)
├── package.json          # Dependencies + scripts
├── src/
│   ├── main.jsx          # React root mount
│   ├── App.jsx           # Nav wrapper (routes between AuditTool / Pipeline)
│   ├── AuditTool.jsx     # Main audit UI + API logic + PDF download
│   └── Pipeline.jsx      # Pipeline visualization (sales enablement)
└── CLAUDE.md             # This file
```

---

## Development

```bash
npm install
npm run dev        # starts on http://localhost:5173
npm run build      # outputs to dist/
npm run preview    # preview production build
```

### API key
The Anthropic API key must be passed via the request. Currently the app calls the Anthropic API directly from the browser — **this requires CORS to be enabled or a proxy**. In production, wrap the API calls in a backend or use a proxy server. Never commit API keys.

---

## AuditTool.jsx — key architecture

### 3-phase audit loop (`run()`)

```
Phase 1 → callClaude() → company + traffic data (Clay or web search)
Phase 2 → callClaude() → technical evidence gathering (web search)
Phase 3 → callClaude() → structured findings as JSON array
```

Each phase uses the `callClaude()` helper which implements an **agentic tool loop** — it keeps calling the API until `stop_reason !== "tool_use"`, handling tool result injection automatically (max 10 iterations by default).

### Finding schema

Each finding returned by Phase 3:

```ts
{
  severity: "critical" | "high" | "medium" | "low" | "info"
  title: string                      // VP-readable, short
  businessImpact: "revenue" | "ux" | "compliance" | "data" | "engineering" | "performance"
  whatsBroken: string                // Technical detail
  whyItMatters: string               // Business impact with numbers
  howOneTrustCausesThis: string      // Specific CMP flaw
  howTranscendIsDifferent: string    // Transcend solution
  estimatedTrafficImpactPct: number  // 1-100
  estimatedAffectedSessions: number | null
  sourceEvidence: string             // Specific scripts, URLs, configs
  verificationSteps: string          // Exact DevTools steps
}
```

### Health score

```js
// Weights per severity
{ critical: 15, high: 10, medium: 5, low: 2, info: 0 }
// healthScore = clamp(0, 100 - sum(weights), 100)
```

Benchmark for Transcend-managed sites: **96/100**.

### PDF generation

`downloadPDF()` in `AuditTool.jsx`:
1. Dynamically imports `html2pdf.js` (keeps bundle split)
2. Renders `buildReportHTML()` output into a hidden off-screen `<div>` at `width: 794px`
3. Calls `html2pdf().set(opts).from(container).save()`
4. Cleans up the DOM node after saving
5. Falls back to `printReport()` (opens new tab → print dialog) if `html2pdf` fails

`buildReportHTML()` produces a self-contained HTML document with inline styles — suitable for both PDF rendering and standalone HTML download.

### Clay enrichment toggle

When `useClay` is `true`, Phase 1 uses:
- `mcp_servers: [{ type: "url", url: "https://api.clay.com/v3/mcp", name: "clay" }]`
- The Clay `find-and-enrich-company` tool for SimilarWeb traffic + tech stack data

When `false`, Phase 1 uses only `web_search`.

---

## Design tokens (`B` object)

All colors are defined in the `B` constant at the top of each component:

```js
B.ci  = "#5F5BF7"  // Transcend indigo (primary brand)
B.el  = "#D8FB4B"  // Electric lime (accent)
B.ch  = "#1C1C1E"  // Near-black (dark backgrounds)
B.fl  = "#E66C38"  // Flame orange (OneTrust / warnings)
B.ap  = "#48B960"  // Apple green (Transcend / success)
B.go  = "#F3C215"  // Gold (medium severity / Mike's demo)
B.sk  = "#34A6E7"  // Sky blue (Taylor's scan)
B.g01–g05          // Gray scale (light → dark)
```

All inline styles reference `B.*` — no CSS modules or Tailwind.

---

## Pipeline.jsx — key architecture

Static data-driven visualization. No API calls.

- `STEPS[]` — 4 pipeline steps with metadata (owner, outputs, detail copy)
- `PERSONA_FLOWS[]` — 4 sales motions, each referencing a subset of step IDs
- Selecting a sales motion triggers a `useEffect` that animates through steps at 600ms intervals via `setAnimPhase`

---

## Conventions

### Code style
- Functional components only, no class components
- Inline styles everywhere (no CSS files except the `<style>` JSX tag for animations/hover states)
- Design tokens via the `B` object — never hard-code hex colors
- `useCallback` on async handlers that depend on state (`run` in AuditTool)
- Dynamic imports for heavy dependencies (`html2pdf.js`) to keep initial bundle lean

### Naming
- `callClaude()` — single Anthropic API helper; reused for all 3 phases
- `extractText(d)` — pulls text blocks from a Messages API response
- `xJSON(d)` — extracts a JSON **array** from a response (with fallback regex parsing)
- `xJSONObj(d)` — extracts a JSON **object** from a response
- `buildReportHTML()` — pure function; returns full HTML string for the PDF report
- `downloadPDF()` — html2pdf.js path (true PDF file)
- `printReport()` — browser print dialog fallback

### Adding a new phase
1. Add a prompt builder function (e.g. `phase4Prompt(url, prevData)`)
2. Add a `callClaude()` call inside `run()` after Phase 3
3. Update `setProgress()` messages accordingly
4. Update `buildReportHTML()` if the new data should appear in the PDF

### Adding a new finding field
1. Update `analysisPrompt()` — add the field to the JSON schema in the prompt
2. Update `buildReportHTML()` to render it in the PDF
3. Update the expanded card in the Findings tab (`AuditTool.jsx`)

---

## Known limitations / future work

- **No API key management UI** — users must handle auth (proxy or direct key). Needs a settings modal or env-based proxy.
- **html2pdf.js CSS fidelity** — complex CSS (gradients, grid) may not render perfectly in PDF. The fallback print path is more reliable for complex layouts.
- **Phase 3 JSON parsing** — uses regex fallback if the model wraps JSON in markdown. The retry path generates a simpler prompt if parsing fails twice.
- **Clay MCP** — requires Clay API credentials to be available to the MCP server endpoint.
- **No state persistence** — audit results are in-memory only; page refresh loses everything. Consider localStorage or URL-based sharing.
- **Traffic estimates** — Phase 1 estimates are from web search / SimilarWeb and may be inaccurate. Displayed with confidence level.
- **Browser CORS** — direct Anthropic API calls from the browser require the Anthropic API to allow the origin, or a proxy.

---

## Git

- Primary branch: `claude/claude-md-mmce6slyxacusg0k-MiY6K`
- Remote: `http://local_proxy@127.0.0.1:31547/git/tylermaschger-star/AuditAp`
- Commits are GPG-signed via SSH key at `/home/claude/.ssh/commit_signing_key.pub`
