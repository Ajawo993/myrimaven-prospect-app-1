"use client";

/* /prospects — follow-ups, status, and the prospect list sorted by fit */

import { useEffect, useState } from "react";
import Link from "next/link";
import { useProspects } from "./ProspectsProvider";
import { FitPill, HowRate } from "./Fit";
import { CRIT, fitOf, fitSort } from "@/lib/fit";
import { cls, fmtDate, whenClass, whenText } from "@/lib/format";
import { prospectsCsv, outreachCsv, downloadCsv } from "@/lib/csv";
import { browserProspects, copyDismissed, dismissCopy } from "@/lib/storage";
import { upgrade } from "@/lib/prospect";
import { PipelineSteps, nextHint } from "./Workflow";

const SORTERS = {
  fit: fitSort,
  followup: (a, b) => (a.followUpDate || "9999").localeCompare(b.followUpDate || "9999"),
  updated: (a, b) => (b.updatedAt || 0) - (a.updatedAt || 0),
};

export function ModeBanner({ mode }) {
  if (mode !== "memory") return null;
  return <p className="banner">Prospects aren&apos;t being saved right now, so changes last until you close the page.</p>;
}

/* After sign-in is turned on, offer to move prospects saved in this browser into the account */
function CopyFromBrowser({ list, save, toast }) {
  const [local, setLocal] = useState([]);
  const [hidden, setHidden] = useState(true);
  useEffect(() => {
    setLocal(browserProspects());
    setHidden(copyDismissed());
  }, []);
  const have = new Set(list.map((p) => p.id));
  const toCopy = local.filter((p) => p && p.id && !have.has(p.id));
  if (hidden || !toCopy.length) return null;
  return (
    <div className="banner" style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", justifyContent: "space-between" }}>
      <span>{toCopy.length} prospect{toCopy.length === 1 ? " is" : "s are"} saved only in this browser.</span>
      <span style={{ display: "flex", gap: 6 }}>
        <button className="btn small primary" onClick={() => { toCopy.forEach((p) => save(upgrade(JSON.parse(JSON.stringify(p))))); toast(`Copied ${toCopy.length} to your account.`); }}>
          Copy to my account
        </button>
        <button className="btn small ghost" onClick={() => { dismissCopy(); setHidden(true); }}>Not now</button>
      </span>
    </div>
  );
}

export default function ProspectListView() {
  const { list, mode, save, clearAll, loadExamples, addSample, removeSample, toast } = useProspects();
  const [loadingSample, setLoadingSample] = useState(false);
  const [confirmFresh, setConfirmFresh] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [statusFilter, setStatusFilter] = useState("all");
  const [sort, setSort] = useState("fit");
  const [confirmClear, setConfirmClear] = useState(false);

  if (mode === "loading") return <p className="muted">Loading your prospects…</p>;

  const isSample = (p) => (mode === "cloud" ? p.id.startsWith("sp-") : !!p.example);
  const sampleCount = list.filter(isSample).length;
  const hasSample = sampleCount > 0;
  const ownCount = list.length - sampleCount;
  const onLoadSample = async () => {
    if (mode !== "cloud") { loadExamples(); return; }
    setLoadingSample(true);
    await addSample();
    setLoadingSample(false);
  };

  const head = (
    <>
      <section className="head-row">
        <div>
          <p className="eyebrow">Prospects</p>
          <h1>Your prospects</h1>
          <p className="lede muted" style={{ marginTop: 8, maxWidth: "60ch" }}>
            Organizations you saved from Discover. Each one moves through four stages, left to right below: check it&apos;s a real fit,
            find who to talk to, reach out, and follow up. Open a prospect and it tells you what to do next.
          </p>
        </div>
        <div className="row" style={{ flex: "0 0 auto" }}>
          {list.length && !hasSample ? (
            <button className="btn" disabled={loadingSample} onClick={onLoadSample}
              title={mode === "cloud" ? "Adds 40 fictional prospects. Your own prospects stay." : "Adds three worked examples."}>
              {loadingSample ? <span className="dots">Loading</span> : mode === "cloud" ? "Load sample prospects" : "Load 3 examples"}
            </button>
          ) : null}
          {hasSample ? (confirmFresh ? (
            <span className="confirm">
              Remove the {sampleCount} sample prospects?{ownCount ? ` The ${ownCount} you added stay.` : ""}
              <button className="btn small danger" disabled={clearing} onClick={async () => { setClearing(true); await removeSample(); setClearing(false); setConfirmFresh(false); }}>
                {clearing ? <span className="dots">Removing</span> : "Remove samples"}
              </button>
              <button className="btn small" onClick={() => setConfirmFresh(false)}>Keep</button>
            </span>
          ) : (
            <button className="btn ghost small" onClick={() => setConfirmFresh(true)}
              title="Removes the fictional sample prospects. Your own prospects stay. You can load them again any time.">Remove samples</button>
          )) : null}
          {list.length && mode !== "cloud" && !hasSample ? (confirmClear ? (
            <span className="confirm">
              Remove all prospects?
              <button className="btn small danger" onClick={() => { clearAll(); setConfirmClear(false); toast("All prospects removed."); }}>Remove all</button>
              <button className="btn small" onClick={() => setConfirmClear(false)}>Keep</button>
            </span>
          ) : (
            <button className="btn ghost small danger" onClick={() => setConfirmClear(true)}>Clear all</button>
          )) : null}
          <Link className="btn" href="/discover">Find more organizations</Link>
        </div>
      </section>
      <ModeBanner mode={mode} />
      {mode === "cloud" ? <CopyFromBrowser list={list} save={save} toast={toast} /> : null}
    </>
  );

  if (!list.length) {
    return (
      <>
        {head}
        <div className="panel empty">
          <h2>A fresh start</h2>
          <p>{mode === "cloud"
            ? "Save an organization from Discover when it looks worth investigating. Or, to see how the app looks after a few weeks of outreach, load the 40 sample prospects. You can remove them again with Remove samples."
            : "Save an organization from Discover when it looks worth investigating. To see how a qualified prospect looks, load three worked examples."}</p>
          <div className="row" style={{ justifyContent: "center" }}>
            <button className="btn primary" disabled={loadingSample} onClick={onLoadSample}>
              {loadingSample ? <span className="dots">Loading</span> : mode === "cloud" ? "Load sample prospects" : "Load 3 examples"}
            </button>
            <Link className="btn" href="/discover">Go to Discover</Link>
          </div>
        </div>
      </>
    );
  }

  const followUps = list
    .filter((p) => p.followUpDate && p.status !== "Not a Fit")
    .sort((a, b) => a.followUpDate.localeCompare(b.followUpDate));
  const rows = list.filter((p) => statusFilter === "all" || p.status === statusFilter).sort(SORTERS[sort]);

  return (
    <>
      {head}

      <section className="panel" data-tour="comingup">
        <div className="panel-head">
          <h2>Coming up</h2>
          <span className="note">{followUps.length ? `${followUps.length} scheduled, soonest first` : "Give a prospect a follow-up date and it shows up here"}</span>
        </div>
        {followUps.length ? (
          <div className="fu">
            {followUps.map((p) => (
              <Link key={p.id} className="fu-item" href={`/prospects/${p.id}`}>
                <span className={`when ${whenClass(p.followUpDate)}`}>{whenText(p.followUpDate)}</span>
                <b>{p.name}</b>
                <span className="note">{p.nextAction || "No action written yet"}</span>
              </Link>
            ))}
          </div>
        ) : null}
      </section>

      <PipelineSteps list={list} value={statusFilter} onChange={setStatusFilter} />

      <div className="toolbar">
        <span className="note">
          {statusFilter === "all" ? `All ${list.length} prospects` : `${rows.length} in ${statusFilter}`}. Click a row to open it.
        </span>
        <div className="row" style={{ flex: "0 0 auto" }}>
          <label className="f" style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>Sort
            <select id="sort" value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="fit">Best fit first</option>
              <option value="followup">Follow-up date</option>
              <option value="updated">Recently updated</option>
            </select>
          </label>
          <button className="btn small" onClick={() => downloadCsv("myrimaven-prospects.csv", prospectsCsv(list))}>Export prospects (CSV)</button>
          <button className="btn small" onClick={() => downloadCsv("myrimaven-outreach.csv", outreachCsv(list))}>Export outreach (CSV)</button>
        </div>
      </div>

      <div className="plist">
        <div className="prow hdr"><span>Organization</span><span>Fit</span><span>Status</span><span>Main concern</span><span>Next step</span><span>Follow-up</span></div>
        {rows.length ? rows.map((p) => {
          const f = fitOf(p);
          return (
            <Link key={p.id} className="prow" href={`/prospects/${p.id}`}>
              <span className="nm">
                <b>{p.name}{isSample(p) ? <span className="ex" title="A fictional prospect, for practice">Sample</span> : null}</b>
                <span>
                  {p.sector || "Sector not set"} · {p.contacts.length} contact{p.contacts.length === 1 ? "" : "s"}
                  {p.contacts.some((c) => c.authority === "Decision-maker") ? " · decision-maker found" : ""}
                </span>
              </span>
              <span className="c-fit"><FitPill f={f} /> <span className="note mono">{f.yes.length}/{CRIT.length}</span></span>
              <span className="c-status"><span className={`pill st-${cls(p.status)}`}>{p.status}</span></span>
              <span className="cell c-problem">{p.analysis.problems[0] ? p.analysis.problems[0].title : "Not identified"}</span>
              <span className="cell c-next muted">{(() => { const h = nextHint(p); return h.mine ? h.text : h.text ? <i className="hint">To do: {h.text}</i> : "—"; })()}</span>
              <span className="cell c-fu">{p.followUpDate ? <span className={`when mono ${whenClass(p.followUpDate)}`}>{fmtDate(p.followUpDate)}</span> : null}</span>
            </Link>
          );
        }) : <p className="note" style={{ padding: 16 }}>No prospects with this status.</p>}
      </div>
      <HowRate />
    </>
  );
}
