import { useState, useEffect } from "react";

const B = {
  ci:"#5F5BF7",el:"#D8FB4B",ch:"#1C1C1E",bd:"#2B2B2E",
  g01:"#F4F4F5",g02:"#DDDDE0",g03:"#BBBBC1",g04:"#8E8E98",g05:"#55555B",
  fl:"#E66C38",ap:"#48B960",go:"#F3C215",lu:"#21AAA3",sk:"#34A6E7"
};

/* ── Pipeline step definitions ── */
const STEPS = [
  {
    id:"scan",
    icon:"🔍",
    title:"Live Site Scan",
    owner:"Taylor's Chrome Extension",
    ownerColor:B.sk,
    time:"~30 seconds",
    description:"Crawl the prospect's site in real-time. Detect every tracker, cookie, and script firing before and after consent.",
    outputs:[
      "Pre-consent network requests captured",
      "Cookies set before user interaction",
      "CMP vendor + version identified",
      "GTM container ID + dataLayer events",
      "Third-party pixels firing without consent",
      "Auto-blocked scripts (type='text/plain')",
      "Page reload behavior on consent change"
    ],
    detail:"The Chrome extension runs a live audit directly in the browser. It monitors every network request, cookie write, and DOM mutation as the page loads — capturing what happens BEFORE consent is given. This is the smoking gun evidence that legacy CMPs can't block trackers at the network level."
  },
  {
    id:"enrich",
    icon:"📊",
    title:"Data Enrichment",
    owner:"Claude + Clay + SimilarWeb",
    ownerColor:B.ci,
    time:"~45 seconds",
    description:"Layer real business data on top of scan results. Traffic volumes, tech stack, company profile, industry benchmarks.",
    outputs:[
      "Monthly traffic from SimilarWeb",
      "Full tech stack detection",
      "Company profile (revenue, headcount)",
      "Industry-specific compliance requirements",
      "Competitive CMP intelligence",
      "Known vendor-specific failure patterns"
    ],
    detail:"AI enrichment pulls real data from Clay (SimilarWeb traffic, tech stack, company intel) and cross-references with web research on the specific CMP vendor's known architectural issues. This transforms raw scan data into business-grade intelligence with real session counts and dollar impact."
  },
  {
    id:"report",
    icon:"📋",
    title:"Executive Report",
    owner:"Tyler's Audit Tool",
    ownerColor:B.ap,
    time:"Auto-generated",
    description:"Turn raw evidence into a branded, visual report with health scores, severity breakdown, traffic impact, and verification steps.",
    outputs:[
      "Consent Health Score (0-100) with benchmark",
      "Severity breakdown with session impact",
      "Per-finding evidence + verification steps",
      "OneTrust vs Transcend comparison",
      "Traffic impact visualization",
      "Downloadable branded PDF"
    ],
    detail:"The audit report takes scan evidence and enrichment data and produces an executive-ready deliverable. Every finding includes the specific evidence that supports it and DevTools steps the prospect can use to verify it themselves. The OneTrust vs Transcend comparison frames each issue as solvable."
  },
  {
    id:"demo",
    icon:"⚡",
    title:"Live Fix Demo",
    owner:"Mike's Cursor + Airgap",
    ownerColor:B.go,
    time:"~2 minutes",
    description:"Show the prospect what their site looks like WITH Transcend. Spin up an airgap instance, inject it, and prove trackers stop firing.",
    outputs:[
      "Transcend instance auto-provisioned",
      "Airgap CDN generated for their domain",
      "Extension injects airgap.js into page",
      "Before/after tracker comparison",
      "Visual proof: trackers blocked at network level",
      "\"This is what your site looks like with us\""
    ],
    detail:"The ultimate closer. Mike's Cursor integration takes the scan report, auto-provisions a Transcend instance, generates the airgap.js CDN bundle, and injects it into the prospect's live site via the extension. The prospect watches their own site go from leaking data to fully compliant in real-time. No slides needed."
  }
];

/* ── Sales motion definitions ── */
const PERSONA_FLOWS = [
  {
    name:"Cold Outreach",
    icon:"📨",
    steps:["scan","enrich","report"],
    description:"Run audit before first contact. Attach PDF to outreach email. Lead with \"we found 12 issues costing you ~340K sessions/month.\""
  },
  {
    name:"Discovery Call",
    icon:"📞",
    steps:["scan","enrich","report","demo"],
    description:"Full pipeline. Walk through the report on the call, then show the live fix. End with \"want us to set this up for real?\""
  },
  {
    name:"Technical Eval",
    icon:"🔬",
    steps:["scan","demo"],
    description:"For technical buyers who want proof. Skip the report, go straight to scan + live demo. Let the evidence speak."
  },
  {
    name:"Executive Briefing",
    icon:"🏢",
    steps:["enrich","report"],
    description:"For VPs/CISOs. Skip technical details. Lead with traffic impact, revenue risk, and the branded executive report."
  }
];

export default function Pipeline() {
  const [activeStep, setActiveStep] = useState(null);
  const [activeFlow, setActiveFlow] = useState(null);
  const [animPhase,  setAnimPhase]  = useState(0);

  /* Animate through steps when a sales motion is selected */
  useEffect(() => {
    if (activeFlow === null) return;
    setAnimPhase(0);
    const flow = PERSONA_FLOWS[activeFlow];
    let step = 0;
    const timer = setInterval(() => {
      step++;
      if (step <= flow.steps.length) {
        setAnimPhase(step);
        setActiveStep(STEPS.findIndex(s => s.id === flow.steps[step - 1]));
      } else {
        clearInterval(timer);
      }
    }, 600);
    return () => clearInterval(timer);
  }, [activeFlow]);

  return (
    <div style={{
      minHeight:"100vh", background:B.ch, color:"#fff",
      fontFamily:"'Space Grotesk',-apple-system,Helvetica,Arial,sans-serif",
      overflow:"hidden"
    }}>
      <style>{`
        @keyframes fadeUp  { from{opacity:0;transform:translateY(16px)} to{opacity:1;transform:translateY(0)} }
        @keyframes slideIn { from{opacity:0;transform:translateX(-20px)} to{opacity:1;transform:translateX(0)} }
        @keyframes glow    { 0%,100%{box-shadow:0 0 8px rgba(95,91,247,.3)} 50%{box-shadow:0 0 24px rgba(95,91,247,.6)} }
        @keyframes flow    { 0%{background-position:0% 50%} 100%{background-position:200% 50%} }
        .step-card { cursor:pointer;transition:all .25s;border:1px solid #333;border-radius:12px;padding:20px;position:relative;overflow:hidden; }
        .step-card:hover  { border-color:${B.ci}66;transform:translateY(-2px); }
        .step-card.active { border-color:${B.ci};box-shadow:0 0 20px rgba(95,91,247,.2); }
        .step-card.in-flow{ border-color:${B.el}88;box-shadow:0 0 16px rgba(216,251,75,.15); }
        .flow-btn { cursor:pointer;transition:all .2s;border:1px solid #444;background:transparent;color:#fff;padding:10px 16px;border-radius:8px;font-family:inherit;font-size:13px;display:flex;align-items:center;gap:8px;text-align:left;width:100%; }
        .flow-btn:hover  { border-color:${B.ci};background:${B.ci}11; }
        .flow-btn.active { border-color:${B.el};background:${B.el}11;color:${B.el}; }
      `}</style>

      {/* Sidebar: Sales Motions + Metrics */}
      <div style={{display:"grid",gridTemplateColumns:"1fr 340px",minHeight:"100vh"}}>

        {/* ── Main pipeline area ── */}
        <div style={{padding:"28px 32px",overflowY:"auto"}}>

          {/* Pipeline steps */}
          <div style={{display:"flex",alignItems:"stretch",gap:0,marginBottom:32}}>
            {STEPS.map((step, i) => {
              const isInFlow  = activeFlow !== null && PERSONA_FLOWS[activeFlow].steps.includes(step.id);
              const flowIdx   = activeFlow !== null ? PERSONA_FLOWS[activeFlow].steps.indexOf(step.id) : -1;
              const isAnimated = isInFlow && animPhase > flowIdx;
              const isActive  = activeStep === i;

              return (
                <div key={step.id} style={{display:"flex",alignItems:"stretch",flex:1,minWidth:0}}>
                  <div
                    className={`step-card ${isActive?"active":""} ${isAnimated?"in-flow":""}`}
                    onClick={() => setActiveStep(isActive ? null : i)}
                    style={{
                      flex:1,
                      animation: isAnimated ? `fadeUp .4s ease ${flowIdx * 0.15}s both` : undefined,
                      background: isAnimated ? `${B.el}08` : isActive ? `${B.ci}0A` : "transparent"
                    }}
                  >
                    {/* Color accent bar */}
                    <div style={{
                      position:"absolute",top:0,left:0,right:0,height:3,
                      background: isAnimated ? B.el : isActive ? B.ci : step.ownerColor+"44",
                      transition:"background .3s"
                    }}/>

                    <div style={{fontSize:28,marginBottom:8}}>{step.icon}</div>
                    <div style={{fontFamily:"'Courier New',monospace",textTransform:"uppercase",fontSize:8,letterSpacing:".1em",color:step.ownerColor,marginBottom:4,fontWeight:600}}>
                      Step {i+1}
                    </div>
                    <div style={{fontSize:14,fontWeight:600,color:"#fff",marginBottom:4,lineHeight:1.3}}>{step.title}</div>
                    <div style={{fontSize:11,color:B.g04,marginBottom:8}}>{step.owner} · {step.time}</div>
                    <div style={{fontSize:12,color:B.g03,lineHeight:1.5}}>{step.description}</div>

                    {/* Animated flow bar at bottom */}
                    {isAnimated && (
                      <div style={{
                        position:"absolute",bottom:0,left:0,right:0,height:2,
                        background:`linear-gradient(90deg,${B.el},${B.ci},${B.el})`,
                        backgroundSize:"200% 100%",
                        animation:"flow 2s linear infinite"
                      }}/>
                    )}
                  </div>

                  {/* Arrow connector */}
                  {i < STEPS.length - 1 && (
                    <div style={{display:"flex",alignItems:"center",padding:"0 2px",flexShrink:0}}>
                      <div style={{width:20,height:2,borderRadius:1,background:isAnimated&&animPhase>flowIdx+1?B.el:"#333",transition:"background .4s"}}/>
                      <div style={{width:0,height:0,borderTop:"5px solid transparent",borderBottom:"5px solid transparent",borderLeft:`6px solid ${isAnimated&&animPhase>flowIdx+1?B.el:"#333"}`,transition:"border-color .4s"}}/>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Step detail panel */}
          {activeStep !== null && (
            <div style={{background:"#1a1a1e",border:"1px solid #333",borderRadius:12,padding:"24px",animation:"fadeUp .3s ease"}}>
              <div style={{display:"flex",alignItems:"center",gap:12,marginBottom:16}}>
                <span style={{fontSize:36}}>{STEPS[activeStep].icon}</span>
                <div>
                  <div style={{fontSize:18,fontWeight:600}}>{STEPS[activeStep].title}</div>
                  <div style={{fontSize:13,color:STEPS[activeStep].ownerColor,fontWeight:500}}>{STEPS[activeStep].owner}</div>
                </div>
              </div>
              <div style={{fontSize:14,color:B.g03,lineHeight:1.7,marginBottom:20}}>{STEPS[activeStep].detail}</div>
              <div style={{fontFamily:"'Courier New',monospace",textTransform:"uppercase",fontSize:9,letterSpacing:".1em",color:B.g05,marginBottom:10}}>OUTPUTS</div>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
                {STEPS[activeStep].outputs.map((o, i) => (
                  <div key={i} style={{display:"flex",alignItems:"center",gap:8,background:"#222",border:"1px solid #333",borderRadius:6,padding:"8px 12px",animation:`slideIn .3s ease ${i*.05}s both`}}>
                    <div style={{width:5,height:5,borderRadius:"50%",background:STEPS[activeStep].ownerColor,flexShrink:0}}/>
                    <span style={{fontSize:12,color:B.g03}}>{o}</span>
                  </div>
                ))}
              </div>

              {/* "Feeds into" link */}
              {activeStep < STEPS.length - 1 && (
                <div style={{marginTop:20,display:"flex",alignItems:"center",gap:8}}>
                  <div style={{fontFamily:"'Courier New',monospace",textTransform:"uppercase",fontSize:9,letterSpacing:".08em",color:B.g05}}>Feeds into</div>
                  <div style={{flex:1,height:1,background:"#333"}}/>
                  <div
                    style={{display:"flex",alignItems:"center",gap:6,background:`${STEPS[activeStep+1].ownerColor}15`,border:`1px solid ${STEPS[activeStep+1].ownerColor}33`,borderRadius:6,padding:"6px 12px",cursor:"pointer"}}
                    onClick={() => setActiveStep(activeStep + 1)}
                  >
                    <span style={{fontSize:16}}>{STEPS[activeStep+1].icon}</span>
                    <span style={{fontSize:12,color:STEPS[activeStep+1].ownerColor,fontWeight:500}}>{STEPS[activeStep+1].title}</span>
                    <span style={{color:B.g04,fontSize:12}}>→</span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Before / After prospect experience */}
          <div style={{marginTop:28,background:"#1a1a1e",border:"1px solid #333",borderRadius:12,padding:"24px",animation:"fadeUp .4s ease .2s both"}}>
            <div style={{fontFamily:"'Courier New',monospace",textTransform:"uppercase",fontSize:9,letterSpacing:".1em",color:B.g05,marginBottom:16}}>THE PROSPECT EXPERIENCE</div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 40px 1fr",gap:0,alignItems:"stretch"}}>

              {/* Before */}
              <div style={{background:"#DC262615",border:"1px solid #DC262633",borderRadius:10,padding:"18px"}}>
                <div style={{fontFamily:"'Courier New',monospace",textTransform:"uppercase",fontSize:9,letterSpacing:".08em",color:"#DC2626",marginBottom:12,fontWeight:600}}>TODAY (OneTrust)</div>
                {["❌ 14 trackers fire before consent","❌ Forced page reload on opt-out","❌ Google Consent Mode misconfigured","❌ GTM race condition loses 3s of data","❌ Ad blockers break OtAutoBlock.js","❌ 340K sessions/mo affected"].map((t,i)=>(
                  <div key={i} style={{fontSize:12,color:"#FCA5A5",lineHeight:1.5,marginBottom:4}}>{t}</div>
                ))}
                <div style={{marginTop:14,background:"#DC262622",borderRadius:6,padding:"10px 14px",textAlign:"center"}}>
                  <div style={{fontSize:28,fontWeight:700,color:"#DC2626"}}>34</div>
                  <div style={{fontSize:11,color:"#FCA5A5"}}>Health Score</div>
                </div>
              </div>

              {/* Arrow */}
              <div style={{display:"flex",alignItems:"center",justifyContent:"center",flexDirection:"column",gap:4}}>
                <div style={{width:32,height:32,borderRadius:"50%",background:`linear-gradient(135deg,${B.ci},${B.el})`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:14,fontWeight:700,color:B.ch,animation:"glow 2s ease infinite"}}>→</div>
                <div style={{fontSize:8,color:B.g04,textAlign:"center",fontFamily:"'Courier New',monospace"}}>2 MIN</div>
              </div>

              {/* After */}
              <div style={{background:`${B.ap}10`,border:`1px solid ${B.ap}33`,borderRadius:10,padding:"18px"}}>
                <div style={{fontFamily:"'Courier New',monospace",textTransform:"uppercase",fontSize:9,letterSpacing:".08em",color:B.ap,marginBottom:12,fontWeight:600}}>WITH TRANSCEND (Live demo)</div>
                {["✅ Zero trackers fire before consent","✅ No page reloads ever","✅ Consent Mode v2 auto-configured","✅ <50ms SDK, no race conditions","✅ Network-level enforcement (no DOM hacks)","✅ 360+ system integrations enforcing"].map((t,i)=>(
                  <div key={i} style={{fontSize:12,color:"#86EFAC",lineHeight:1.5,marginBottom:4}}>{t}</div>
                ))}
                <div style={{marginTop:14,background:`${B.ap}15`,borderRadius:6,padding:"10px 14px",textAlign:"center"}}>
                  <div style={{fontSize:28,fontWeight:700,color:B.ap}}>96</div>
                  <div style={{fontSize:11,color:"#86EFAC"}}>Health Score</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ── Right sidebar ── */}
        <div style={{borderLeft:"1px solid #333",padding:"24px",overflowY:"auto",background:"#17171a"}}>
          <div style={{fontFamily:"'Courier New',monospace",textTransform:"uppercase",fontSize:9,letterSpacing:".1em",color:B.g05,marginBottom:16}}>SALES MOTIONS</div>
          <div style={{fontSize:13,color:B.g03,lineHeight:1.6,marginBottom:20}}>
            Click a motion to see which pipeline steps it uses. Different combinations for different buyer stages.
          </div>

          <div style={{display:"flex",flexDirection:"column",gap:8,marginBottom:28}}>
            {PERSONA_FLOWS.map((flow, i) => (
              <button
                key={i}
                className={`flow-btn ${activeFlow===i?"active":""}`}
                onClick={() => { setActiveFlow(activeFlow===i?null:i); setActiveStep(null); }}
              >
                <span style={{fontSize:20}}>{flow.icon}</span>
                <div style={{flex:1}}>
                  <div style={{fontWeight:600,fontSize:13}}>{flow.name}</div>
                  <div style={{fontSize:11,color:activeFlow===i?`${B.el}AA`:B.g04,marginTop:2,lineHeight:1.5}}>{flow.description}</div>
                  <div style={{display:"flex",gap:4,marginTop:6}}>
                    {flow.steps.map(s => {
                      const step = STEPS.find(x => x.id===s);
                      return (
                        <span key={s} style={{fontSize:9,padding:"2px 6px",borderRadius:3,background:activeFlow===i?`${step.ownerColor}22`:step.ownerColor+"11",color:step.ownerColor,fontWeight:600,border:`1px solid ${step.ownerColor}33`}}>
                          {step.title}
                        </span>
                      );
                    })}
                  </div>
                </div>
              </button>
            ))}
          </div>

          {/* Impact metrics */}
          <div style={{fontFamily:"'Courier New',monospace",textTransform:"uppercase",fontSize:9,letterSpacing:".1em",color:B.g05,marginBottom:12}}>WHY THIS MATTERS</div>
          <div style={{display:"grid",gap:8,marginBottom:24}}>
            {[
              {n:"Time to audit",v:"< 2 min",c:B.ci,d:"vs. hours of manual review"},
              {n:"Evidence quality",v:"Verifiable",c:B.ap,d:"DevTools steps in every finding"},
              {n:"Prospect experience",v:"\"Wow\"",c:B.el,d:"Watch their own site get fixed live"},
              {n:"Pipeline coverage",v:"100%",c:B.go,d:"Works at every deal stage"}
            ].map((m,i) => (
              <div key={i} style={{background:"#1a1a1e",border:"1px solid #333",borderRadius:8,padding:"12px 14px"}}>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline"}}>
                  <span style={{fontSize:11,color:B.g04}}>{m.n}</span>
                  <span style={{fontSize:16,fontWeight:700,color:m.c}}>{m.v}</span>
                </div>
                <div style={{fontSize:10,color:B.g05,marginTop:2}}>{m.d}</div>
              </div>
            ))}
          </div>

          {/* Build status */}
          <div style={{background:`${B.ci}11`,border:`1px solid ${B.ci}33`,borderRadius:8,padding:"14px"}}>
            <div style={{fontFamily:"'Courier New',monospace",textTransform:"uppercase",fontSize:9,letterSpacing:".1em",color:B.ci,marginBottom:8}}>BUILD STATUS</div>
            <div style={{display:"flex",flexDirection:"column",gap:6}}>
              {[
                {s:"Live Site Scan",     st:"Chrome extension built",      c:B.ap, who:"Taylor"},
                {s:"Data Enrichment",   st:"Clay + web search working",    c:B.ap, who:"Claude"},
                {s:"Executive Report",  st:"V4 with PDF export",           c:B.ap, who:"Tyler"},
                {s:"Airgap Demo",       st:"Cursor integration built",     c:B.ap, who:"Mike"}
              ].map((item,i) => (
                <div key={i} style={{display:"flex",alignItems:"center",gap:8,fontSize:12}}>
                  <div style={{width:8,height:8,borderRadius:"50%",background:item.c,flexShrink:0}}/>
                  <span style={{color:"#fff",fontWeight:500,flex:1}}>{item.s}</span>
                  <span style={{color:B.g04,fontSize:10}}>{item.who}</span>
                </div>
              ))}
            </div>
            <div style={{marginTop:10,fontSize:11,color:B.g04,lineHeight:1.6}}>
              Next: Connect Taylor's scan output → Tyler's report input. Feed real browser evidence into the findings generator.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
