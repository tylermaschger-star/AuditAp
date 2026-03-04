import { useState } from "react";
import AuditTool from "./AuditTool.jsx";
import Pipeline  from "./Pipeline.jsx";

const B = { ci: "#5F5BF7", ch: "#1C1C1E", g02: "#DDDDE0", g04: "#8E8E98", g05: "#55555B", g01: "#F4F4F5" };

export default function App() {
  const [view, setView] = useState("audit"); // "audit" | "pipeline"

  return (
    <>
      {/* ── Global nav (only shown on audit tool; pipeline has its own dark header) ── */}
      {view === "audit" && (
        <div style={{
          position: "fixed", top: 0, right: 0, zIndex: 999,
          padding: "6px 12px",
          display: "flex", alignItems: "center", gap: 4,
          background: "#fff", borderBottom: `1px solid ${B.g02}`,
          borderLeft: `1px solid ${B.g02}`, borderBottomLeftRadius: 8
        }}>
          <NavBtn active={view === "audit"}     onClick={() => setView("audit")}    label="Audit Tool" />
          <NavBtn active={view === "pipeline"}  onClick={() => setView("pipeline")} label="Pipeline" />
        </div>
      )}

      {/* Floating nav for the dark pipeline view */}
      {view === "pipeline" && (
        <div style={{
          position: "fixed", top: 12, right: 16, zIndex: 999,
          display: "flex", gap: 4,
          background: "#1a1a1e", border: "1px solid #333", borderRadius: 8, padding: 4
        }}>
          <NavBtnDark active={view === "audit"}    onClick={() => setView("audit")}    label="Audit Tool" />
          <NavBtnDark active={view === "pipeline"} onClick={() => setView("pipeline")} label="Pipeline" />
        </div>
      )}

      {view === "audit"    && <div style={{ paddingTop: 0 }}><AuditTool /></div>}
      {view === "pipeline" && <Pipeline />}
    </>
  );
}

function NavBtn({ active, onClick, label }) {
  return (
    <button onClick={onClick} style={{
      border: "none", cursor: "pointer", padding: "5px 12px", borderRadius: 6,
      fontFamily: "inherit", fontSize: 12, fontWeight: 600,
      background: active ? B.ci : "transparent",
      color: active ? "#fff" : B.g05,
      transition: "all .15s"
    }}>
      {label}
    </button>
  );
}

function NavBtnDark({ active, onClick, label }) {
  return (
    <button onClick={onClick} style={{
      border: "none", cursor: "pointer", padding: "5px 12px", borderRadius: 5,
      fontFamily: "inherit", fontSize: 12, fontWeight: 600,
      background: active ? B.ci : "transparent",
      color: active ? "#fff" : "#888",
      transition: "all .15s"
    }}>
      {label}
    </button>
  );
}
