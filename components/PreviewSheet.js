"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { decodeFit } from "@/lib/fit";
import { FitCriteria } from "./Fit";
import { SIGNALS } from "@/lib/constants";
import { useBusiness, bizName } from "./Business";
import AnalysisBlock from "./AnalysisBlock";

/* Side panel answering "Why might this organization need your company?" before saving */
export default function PreviewSheet({ preview, savedId, onSave, onClose, onLeave }) {
  const primary = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (primary.current) primary.current.focus({ preventScroll: true });
    const onKey = (e) => { if (e.key === "Escape") closeRef.current(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const { org, analysis, by } = preview;
  const pseudo = {
    fit: org.fit ? decodeFit(org.fit) : Object.assign(decodeFit(""), analysis.fit || {}),
    fitWhy: analysis.fitWhy || {},
    contacts: [],
  };

  const { business } = useBusiness();
  return (
    <>
      <div className="scrim" onClick={onClose}></div>
      <aside className="sheet" role="dialog" aria-modal="true" aria-label={org.name}>
        <div className="sheet-head">
          <div>
            <p className="eyebrow">{by === "sample" ? "Sample organization (fictional) · " : by === "agent" ? "Real organization · " : ""}Why might it need {bizName(business)}?</p>
            <h2 style={{ marginTop: 4 }}>{org.name}</h2>
            <p className="note" style={{ marginTop: 4 }}>{[org.sector, org.size, org.region].filter(Boolean).join(" · ")}</p>
            {org.agent && /^https?:\/\//.test(org.website || "") ? (
              <p className="note" style={{ marginTop: 2 }}><a href={org.website} target="_blank" rel="noopener noreferrer">{org.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}</a></p>
            ) : null}
          </div>
          <button className="btn ghost" onClick={onClose} aria-label="Close">Close</button>
        </div>
        {org.summary && by !== "ai" && by !== "agent" ? <p>{org.summary}</p> : null}
        {(org.signals || []).length || org.hiring ? (
          <div className="sheet-facts">
            {(org.signals || []).length ? <div className="tags">{org.signals.map((s) => <span key={s} className="tag">{SIGNALS[s] || s}</span>)}</div> : null}
            {org.hiring ? <p className="hire">Hiring: {org.hiring}</p> : null}
          </div>
        ) : null}
        {org.outside ? (
          <p className="flag">Outside your current focus: {(org.sector || "").startsWith("K") ? "it serves children, and the app is set up for programs that serve adults." : "career coaches offer similar services, so they're more likely competitors than customers."}</p>
        ) : null}
        <div>
          <h4 style={{ marginBottom: 4 }}>How well it fits</h4>
          <p className="note" style={{ marginBottom: 8 }}>Eight questions that describe an organization likely to buy a career-exploration program. ✓ yes, ✕ no, ? not known yet.</p>
          <FitCriteria prospect={pseudo} />
        </div>
        <AnalysisBlock analysis={analysis} by={by} />
        <div className="sheet-actions">
          {savedId ? (
            <Link ref={primary} className="btn primary" href={`/prospects/${savedId}`} onClick={() => onLeave && onLeave()}>Open saved prospect</Link>
          ) : (
            <button ref={primary} className="btn primary" onClick={onSave}>Save as prospect</button>
          )}
          <button className="btn" onClick={onClose}>Not now</button>
        </div>
      </aside>
    </>
  );
}
