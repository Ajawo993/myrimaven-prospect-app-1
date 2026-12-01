"use client";

/* /discover — Workflow 1: find and investigate a prospect */

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useProspects } from "./ProspectsProvider";
import { FitPill, HowRate } from "./Fit";
import PreviewSheet from "./PreviewSheet";
import { SIGNALS } from "@/lib/constants";
import Link from "next/link";
import { useBusiness, bizName } from "./Business";
import { CRIT, RANK, decodeFit, fitOf } from "@/lib/fit";
import { newProspect, jobsText, jobsEvidence, guessSignals } from "@/lib/prospect";
import { aiAnalysis, aiSuggest, aiFind, fetchJobs, aiErr } from "@/lib/api";
import { Source } from "./AnalysisBlock";

const RATINGS = [["all", "All fits"], ["Strong", "Strong fit"], ["Moderate", "Moderate fit"], ["Weak", "Weak fit"]];

/* The open preview is mirrored in the address bar (?org=<key>), so the browser's
   Back button closes it and returns to the list instead of leaving Discover. */
const orgInUrl = () => new URLSearchParams(window.location.search).get("org");

export default function DiscoverView() {
  const router = useRouter();
  const { list, catalog, discovery, server, aiOn, setAiOff, save, toast } = useProspects();

  const [q, setQ] = useState("");
  const [signal, setSignal] = useState("all");
  const [rating, setRating] = useState("all");
  const [showOutside, setShowOutside] = useState(false);
  const { business } = useBusiness();
  const [source, setSource] = useState("all"); // all | agent (real, found by the weekly agent) | sample
  const [form, setForm] = useState({ sq: "", sr: "", an: "", aw: "", ar: "", ax: "" });
  const setField = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const [preview, setPreview] = useState(null);
  const [sug, setSug] = useState({ busy: false, err: "", items: [] });
  /* the finder agent: real organizations from a web search (needs the Claude API) */
  const [found, setFound] = useState({ busy: false, err: "", items: [], steps: [], note: "" });
  const [ana, setAna] = useState({ busy: false, err: "", step: "", from: null });
  const sugCtl = useRef(null);
  const anaCtl = useRef(null);

  const findSaved = (org) => list.find((p) =>
    (org.key && p.catalogKey === org.key) || p.name.trim().toLowerCase() === org.name.trim().toLowerCase());

  const pushed = useRef(false);
  const catalogRef = useRef(catalog);
  catalogRef.current = catalog;
  const fromCatalog = (key) => {
    const c = catalogRef.current.find((x) => x.key === key);
    return c ? { org: c, analysis: c.analysis, by: c.agent ? "agent" : "sample" } : null;
  };

  function openPreview(p) {
    setPreview(p);
    const url = `${window.location.pathname}?org=${encodeURIComponent(p.org.key || "new")}`;
    if (orgInUrl()) {
      window.history.replaceState(null, "", url);
    } else {
      window.history.pushState(null, "", url);
      pushed.current = true;
    }
  }

  function closePreview() {
    setPreview(null);
    if (!orgInUrl()) return;
    if (pushed.current) {
      pushed.current = false;
      window.history.back();
    } else {
      window.history.replaceState(null, "", window.location.pathname);
    }
  }

  /* Leaving Discover from the preview: drop ?org so Back lands on the list */
  function clearPreviewUrl() {
    pushed.current = false;
    if (orgInUrl()) window.history.replaceState(null, "", window.location.pathname);
  }

  useEffect(() => {
    const onPop = () => {
      const key = orgInUrl();
      if (!key) { pushed.current = false; setPreview(null); return; }
      const p = fromCatalog(key);
      if (p) setPreview(p);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  /* A link straight to /discover?org=<key> opens that organization */
  useEffect(() => {
    const key = orgInUrl();
    if (!key) return;
    const p = fromCatalog(key);
    if (p) setPreview((cur) => cur || p);
    else if (key === "new") window.history.replaceState(null, "", window.location.pathname);
  }, [catalog]);

  const cards = useMemo(() => {
    const term = q.trim().toLowerCase();
    return catalog
      .map((c) => ({ c, f: fitOf({ fit: decodeFit(c.fit), contacts: [] }) }))
      .filter(({ c, f }) =>
        (showOutside || !c.outside) &&
        (source === "all" || (source === "agent") === !!c.agent) &&
        (signal === "all" || c.signals.includes(signal)) &&
        (rating === "all" || f.rating === rating) &&
        (!term || [c.name, c.sector, c.region, c.summary].join(" ").toLowerCase().includes(term)))
      .sort((a, b) => RANK[a.f.rating] - RANK[b.f.rating] || b.f.yes.length - a.f.yes.length || a.f.no.length - b.f.no.length);
  }, [catalog, q, signal, rating, showOutside, source]);

  const outsideCount = catalog.filter((c) => c.outside).length;
  const realCount = catalog.filter((c) => c.agent).length;
  const isNew = (c) => c.agent && c.foundAt && Date.now() - Date.parse(c.foundAt) < 7 * 24 * 3600 * 1000;
  const fmtDay = (d) => new Date(d).toLocaleDateString("en-CA", { month: "short", day: "numeric" });

  async function runFind() {
    if (!aiOn) return;
    if (sugCtl.current) sugCtl.current.abort();
    const ctl = new AbortController();
    sugCtl.current = ctl;
    setFound({ busy: true, err: "", items: [], steps: [], note: "" });
    try {
      const r = await aiFind(form.sq, form.sr, list.map((p) => p.name), ctl.signal);
      const left = [r.unconfirmed && `${r.unconfirmed} left out because the search couldn't confirm them`, r.duplicates && `${r.duplicates} you already have`].filter(Boolean).join("; ");
      setFound({
        busy: false, items: r.candidates, steps: r.steps,
        err: r.candidates.length ? "" : "The search didn't turn up organizations it could back with a source. Try describing them differently, or a wider region.",
        note: `Searched the web ${r.steps.filter((s) => s.kind === "search").length} times and read ${r.pages} pages${left ? ` (${left})` : ""}.`,
      });
    } catch (e) {
      const [msg, off] = aiErr(e);
      if (off) setAiOff(true);
      setFound({ busy: false, err: e && e.code === "cancelled" ? "" : msg, items: [], steps: [], note: "" });
    }
  }

  /* Open a found organization in the preview, where it can be reviewed and saved */
  function onReviewFound(c) {
    openPreview({
      org: { name: c.name, website: c.website, region: c.region, sector: c.sector, size: c.size, summary: c.summary, signals: [], jobs: c.jobs },
      analysis: c.analysis,
      by: "ai",
    });
  }

  async function runSuggest(query, region) {
    if (!aiOn) return;
    const sq = typeof query === "string" ? query : form.sq;
    const sr = typeof region === "string" ? region : form.sr;
    if (sugCtl.current) sugCtl.current.abort();
    const ctl = new AbortController();
    sugCtl.current = ctl;
    setSug({ busy: true, err: "", items: [] });
    try {
      const items = await aiSuggest(sq, sr, ctl.signal);
      setSug({ busy: false, err: items.length ? "" : "No suggestions came back. Try describing the organizations differently.", items });
    } catch (e) {
      const [msg, off] = aiErr(e);
      if (off) setAiOff(true);
      setSug({ busy: false, err: msg, items: [] });
    }
  }

  /* from = index of the suggestion that started it (its card shows the progress), or null for the Analyze panel */
  async function runAnalyze(name, website, notes, signals, region, from = null) {
    if (!aiOn) return;
    if (anaCtl.current) anaCtl.current.abort();
    const ctl = new AbortController();
    anaCtl.current = ctl;
    setAna({ busy: true, err: "", step: "", from });
    let jobs = null;
    try {
      if (server.jobs) {
        setAna({ busy: true, err: "", step: "Checking job postings", from });
        try { jobs = await fetchJobs(name, region); } catch (je) {
          jobs = null;
          if (je && je.code !== "not_configured") toast("Couldn't check job postings this time, so the analysis goes ahead without them.");
        }
        if (ctl.signal.aborted) throw { code: "cancelled" };
      }
      setAna({ busy: true, err: "", step: "Analyzing", from });
      const a = await aiAnalysis(name, website, [notes, jobsText(jobs)].filter(Boolean).join("\n\n"), ctl.signal);
      if (jobs) a.evidence = [jobsEvidence(jobs), ...(a.evidence || [])];
      openPreview({
        org: { name, website, region, sector: a.sector, size: a.size, summary: a.summary, signals: signals || guessSignals(a), jobs },
        analysis: a,
        by: "ai",
      });
      setAna({ busy: false, err: "", step: "", from: null });
    } catch (e) {
      const [msg, off] = aiErr(e);
      if (off) setAiOff(true);
      setAna({ busy: false, err: msg, step: "", from });
    }
  }

  function onAnalyze() {
    const name = form.an.trim();
    if (!name) { setAna({ busy: false, err: "Enter an organization name first.", step: "" }); return; }
    runAnalyze(name, form.aw, form.ax, null, form.ar);
  }

  function onAnalyzeSuggestion(x, i) {
    const region = x.region || form.sr || "";
    const notes = `Suggested because: ${x.rationale}\nHow to check: ${x.verify}\nSector: ${x.sector}. Region: ${x.region}.`;
    setForm((f) => ({ ...f, an: x.name, aw: "", ar: region, ax: notes }));
    runAnalyze(x.name, "", notes, x.signals, region, i);
  }

  /* A suggestion that's a type of organization: ask for named examples of that type */
  function onFindExamples(x) {
    const region = x.region || form.sr || "";
    setForm((f) => ({ ...f, sq: x.name, sr: region }));
    runSuggest(x.name, region);
  }

  function onSaveManual() {
    const name = form.an.trim();
    if (!name) { setAna({ busy: false, err: "Enter an organization name first.", step: "" }); return; }
    const existing = findSaved({ name });
    if (existing) { router.push(`/prospects/${existing.id}`); return; }
    const np = newProspect({ name, website: form.aw, region: form.ar }, null, "none");
    if (form.ax) np.notes = form.ax;
    save(np);
    setForm((f) => ({ ...f, an: "", aw: "", ar: "", ax: "" }));
    router.push(`/prospects/${np.id}`);
  }

  /* One-click save from a card: stays on Discover so you can keep browsing */
  function quickSave(c) {
    if (findSaved(c)) return;
    save(newProspect(c, c.analysis, c.agent ? "agent" : "sample"));
    toast(`Saved ${c.name} to Prospects. Keep browsing, or open Prospects to start checking it.`);
  }

  function onSavePreview() {
    const np = newProspect(preview.org, preview.analysis, preview.by);
    save(np);
    setPreview(null);
    clearPreviewUrl();
    router.push(`/prospects/${np.id}`);
    toast("Saved. Check the evidence and fit, add a contact, then set a status.");
  }

  const savedPreview = preview ? findSaved(preview.org) : null;

  return (
    <>
      <section>
        <p className="eyebrow">Discover</p>
        <h1>Find organizations with a career alignment problem</h1>
        <p className="lede muted" style={{ marginTop: 10, maxWidth: "66ch" }}>
          A <b>career alignment problem</b> is when people end up in jobs or programs that don&apos;t suit them, and the organization
          pays for it: staff quit early, students switch programs or drop out, workers need retraining when jobs change, or
          roles stay hard to fill. Organizations with one of these problems are the ones most likely to need a career-exploration program.
        </p>
        <p className="bizline">
          {business ? (
            <>You&apos;re finding customers for <b>{business.name}</b>: {business.offer.charAt(0).toLowerCase() + business.offer.slice(1).replace(/\.$/, "")}, for {business.audience.charAt(0).toLowerCase() + business.audience.slice(1).replace(/\.$/, "")}. <Link href="/settings">Edit</Link></>
          ) : (
            <>Tell the app about your business in <Link href="/settings">Settings</Link> so it can explain why each organization might need you.</>
          )}
        </p>
        <details className="explain">
          <summary>The four signals we look for, and how to use this page</summary>
          <div className="explain-body">
            <dl className="signs">
              <div><dt>{SIGNALS.retention}</dt><dd>People leave in their first year because the work wasn&apos;t what they expected.</dd></div>
              <div><dt>{SIGNALS.reskilling}</dt><dd>Jobs are changing (automation, new services), so staff need a path into different work.</dd></div>
              <div><dt>{SIGNALS.transitions}</dt><dd>Adults are changing careers: layoffs, restructuring, or going back to school.</dd></div>
              <div><dt>{SIGNALS.pipeline}</dt><dd>Roles are hard to fill, so the organization needs to steer people toward them.</dd></div>
            </dl>
            <ol className="howto">
              <li><b>Browse.</b> Filter by fit or by signal. Best fits are listed first.</li>
              <li><b>Check.</b> Click <i>View details</i> to see the evidence, the fit rating and what&apos;s still unknown.</li>
              <li><b>Save.</b> Save the promising ones. They go to Prospects, which walks you through the next steps.</li>
            </ol>
          </div>
        </details>
      </section>

      <div className="discover">
        <div className="filters" data-tour="filters">
          <div className="filterbar">
            <label className="f grow">Search
              <input type="search" id="q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, sector or region" />
            </label>
            <label className="f">Fit
              <select id="rating" value={rating} onChange={(e) => setRating(e.target.value)}>
                {RATINGS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </label>
            <label className="f">Signal
              <select id="signal" value={signal} onChange={(e) => setSignal(e.target.value)}>
                {[["all", "All signals"], ...Object.entries(SIGNALS)].map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </label>
            {realCount ? (
              <label className="f">Source
                <select id="source" value={source} onChange={(e) => setSource(e.target.value)}>
                  <option value="all">All organizations</option>
                  <option value="agent">Real only ({realCount})</option>
                  <option value="sample">Fictional samples only ({catalog.length - realCount})</option>
                </select>
              </label>
            ) : null}
            <label className="f">Audience
              <select id="showOutside" value={showOutside ? "all" : "focus"} onChange={(e) => setShowOutside(e.target.value === "all")}>
                <option value="focus">Serve adults (current focus)</option>
                <option value="all">Also show schools and career coaches ({outsideCount})</option>
              </select>
            </label>
          </div>
          <p className="srcnote">
            <span className="tag sample">Sample</span> organizations are fictional, for practice.{" "}
            {realCount ? <><span className="tag real">Real</span> ones were found on the web by the app&apos;s weekly search, with links to the evidence.</> : "Real organizations are added each week by the app's web search."}
            {discovery ? (discovery.status === "ok"
              ? ` Last search ${fmtDay(discovery.ran_at)}: ${discovery.added} added.`
              : ` The last weekly search (${fmtDay(discovery.ran_at)}) didn't finish; it tries again the next day.`) : ""}
          </p>
          <div className="resultline">
            <span className="note">{cards.length} organization{cards.length === 1 ? "" : "s"}, best fit first</span>
            <HowRate />
          </div>

          <div className="cards">
            {cards.length ? cards.map(({ c, f }, idx) => (
              <article key={c.key} className="org" data-tour={idx === 0 ? "card" : undefined}>
                <div>
                  <div className="org-top">
                    <h3>{c.name}</h3>
                    {findSaved(c) ? <span className="saved">Saved</span> : isNew(c) ? <span className="tag new">New</span> : null}
                  </div>
                  <p className="sub">{[c.sector, c.region].filter(Boolean).join(" · ")}</p>
                </div>
                <div className="fitline">
                  <FitPill f={f} />
                  <span title="How many of the eight fit questions are a yes">{f.yes.length} of {CRIT.length} fit questions met</span>
                  {c.outside ? <span className="tag out" title={(c.sector || "").startsWith("K") ? "Serves children: outside your current focus on adults" : "Career coaches are more likely competitors than customers"}>Outside focus</span> : null}
                  {c.agent ? <span className="tag real" title={c.foundAt ? `Found ${fmtDay(c.foundAt)}` : ""}>Real</span> : <span className="tag sample" title="A fictional organization, for practice">Sample</span>}
                </div>
                <p className="sum">{c.summary}</p>
                <div className="foot">
                  <button className="btn small" onClick={() => openPreview({ org: c, analysis: c.analysis, by: c.agent ? "agent" : "sample" })}>View details</button>
                  {findSaved(c)
                    ? <Link className="btn small ghost" href={`/prospects/${findSaved(c).id}`}>Open prospect →</Link>
                    : <button className="btn small primary" onClick={() => quickSave(c)} title="Add it to your Prospects without leaving this page">Save</button>}
                </div>
              </article>
            )) : <p className="note">No organizations match. Clear the search or change a filter.</p>}
          </div>
        </div>

        <aside className="ai" data-tour="ai">
          <p className="aside-intro"><b>Not finding the right one?</b> Most people just browse the list. Use these to search for more or add one you already know.</p>
          {aiOn && server.web ? (
          <div className="panel">
            <div>
              <h2>Search the web with AI</h2>
              <p className="note">Describe who you&apos;re looking for. An AI agent searches the web for real organizations, and each one links to the page it was found on. It skips ones you&apos;ve already saved.</p>
            </div>
            <label className="f">Looking for
              <textarea id="sq" rows={3} value={form.sq} onChange={setField("sq")} placeholder="e.g. Large employers with high turnover in frontline roles" />
            </label>
            <label className="f">Region
              <input type="text" id="sr" value={form.sr} onChange={setField("sr")} placeholder="e.g. Calgary" />
            </label>
            <div className="row">
              <button className="btn primary" onClick={runFind} disabled={found.busy || !form.sq.trim()}>Search the web</button>
            </div>
            {found.busy ? (
              <p className="status-line"><span className="dots">Searching the web, step by step. Up to a minute</span><button className="btn ghost small" onClick={() => sugCtl.current && sugCtl.current.abort()}>Stop</button></p>
            ) : null}
            {found.err ? <p className="status-line err">{found.err}</p> : null}
            {found.note && !found.busy ? <p className="note">{found.note}</p> : null}
            {found.items.length ? (
              <div className="sugg">
                {found.items.map((c, i) => {
                  const f = fitOf({ fit: c.analysis.fit });
                  return (
                    <div key={i} className="sugg-item">
                      <span className="found-tag">Found on the web</span>
                      <b>{c.name}</b>
                      <span className="note">{[c.sector, c.region].filter(Boolean).join(" · ")}{c.website ? <> · <a href={c.website} target="_blank" rel="noopener noreferrer">website</a></> : null}</span>
                      <div className="fitline"><FitPill f={f} /><span>{f.yes.length} of {CRIT.length} criteria</span></div>
                      <span>{c.summary}</span>
                      <ul className="list found-ev">
                        {c.analysis.evidence.slice(0, 2).map((e, k) => <li key={k} className="ev"><div className="txt">{e.text}<Source source={e.source} /></div></li>)}
                      </ul>
                      {c.jobs ? <span className="hire">Job postings, last 60 days: {c.jobs.count}{c.jobs.more ? "+" : ""} ({c.jobs.peopleRoles} HR or training)</span> : null}
                      <div><button className="btn small" onClick={() => onReviewFound(c)}>Review and save</button></div>
                    </div>
                  );
                })}
              </div>
            ) : null}
          </div>
          ) : aiOn ? (
          <div className="panel">
            <div>
              <h2>Get AI suggestions</h2>
              <p className="note">Describe who you&apos;re looking for. Suggestions are unverified until you check them.{server.jobs ? " Each named organization shows its live job-posting count." : ""}</p>
            </div>
            <label className="f">Looking for
              <textarea id="sq" rows={3} value={form.sq} onChange={setField("sq")} placeholder="e.g. Large employers with high turnover in frontline roles" />
            </label>
            <label className="f">Region
              <input type="text" id="sr" value={form.sr} onChange={setField("sr")} placeholder="e.g. Calgary" />
            </label>
            <div className="row">
              <button className="btn primary" onClick={runSuggest} disabled={sug.busy}>Suggest organizations</button>
            </div>
            {sug.busy ? (
              <p className="status-line"><span className="dots">Thinking</span><button className="btn ghost small" onClick={() => sugCtl.current && sugCtl.current.abort()}>Stop</button></p>
            ) : null}
            {sug.err ? <p className="status-line err">{sug.err}</p> : null}
            {sug.items.length ? (
              <div className="sugg">
                {sug.items.map((x, i) => (
                  <div key={i} className="sugg-item">
                    <span className="unver">{x.kind === "type" ? "Type of organization" : "Unverified suggestion"}</span>
                    <b>{x.name}</b>
                    <span className="note">{[x.sector, x.region].filter(Boolean).join(" · ")}</span>
                    {x.signals.length ? <div className="tags">{x.signals.map((k) => <span key={k} className="tag">{SIGNALS[k]}</span>)}</div> : null}
                    <span>{x.rationale}</span>
                    {x.postings ? <span className="hire">Job postings, last 60 days: {x.postings.count} ({x.postings.peopleRoles} HR or training)</span> : null}
                    {x.verify ? <span className="verify">Check: {x.verify}</span> : null}
                    {x.kind === "type" ? (
                      <div className="row">
                        <button className="btn small" onClick={() => onFindExamples(x)} disabled={sug.busy}>Find examples</button>
                        <span className="note">This is a kind of organization, not a specific one. Find named examples to analyze.</span>
                      </div>
                    ) : (
                      <div>
                        <button className="btn small" onClick={() => onAnalyzeSuggestion(x, i)} disabled={ana.busy}>
                          {ana.busy && ana.from === i ? <span className="dots">{ana.step || "Analyzing"}</span> : "Analyze this one"}
                        </button>
                      </div>
                    )}
                    {ana.busy && ana.from === i ? (
                      <p className="status-line">
                        <span>This can take up to a minute.</span>
                        <button className="btn ghost small" onClick={() => anaCtl.current && anaCtl.current.abort()}>Stop</button>
                      </p>
                    ) : null}
                    {!ana.busy && ana.err && ana.from === i ? <p className="status-line err">{ana.err}</p> : null}
                  </div>
                ))}
              </div>
            ) : null}
          </div>
          ) : null}

          <details className="panel addorg" open={aiOn || undefined}>
            <summary>
              <h2>{aiOn ? "Check an organization you know" : "Add an organization you know"}</h2>
              <p className="note">{aiOn
                ? <>Get its fit rating, why it might need {bizName(business)}, the evidence, and what&apos;s still unknown.{server.jobs ? " Recent job postings are pulled in first." : ""}</>
                : "Found one that isn't in the list? Save it as a prospect and fill in the fit yourself."}</p>
            </summary>
            <label className="f">Organization name
              <input type="text" id="an" value={form.an} onChange={setField("an")} placeholder="e.g. Example Organization" />
            </label>
            <div className="row">
              <label className="f">Website (optional)
                <input type="text" id="aw" value={form.aw} onChange={setField("aw")} placeholder="example.org" />
              </label>
              <label className="f">Region (optional)
                <input type="text" id="ar" value={form.ar} onChange={setField("ar")} placeholder="e.g. Calgary" />
              </label>
            </div>
            <label className="f">What you know or have found
              <textarea id="ax" rows={4} value={form.ax} onChange={setField("ax")} placeholder="Paste a job posting, a news snippet, or notes from a conversation" />
            </label>
            <div className="row">
              {aiOn ? <button className="btn primary" onClick={onAnalyze} disabled={ana.busy}>Analyze</button> : null}
              <button className={aiOn ? "btn" : "btn primary"} onClick={onSaveManual}>{aiOn ? "Save without AI" : "Save as prospect"}</button>
            </div>
            {ana.busy && ana.from == null ? (
              <p className="status-line">
                <span className="dots">{ana.step || "Thinking"}</span>
                <span>This can take up to a minute.</span>
                <button className="btn ghost small" onClick={() => anaCtl.current && anaCtl.current.abort()}>Stop</button>
              </p>
            ) : null}
            {ana.err && ana.from == null ? <p className="status-line err">{ana.err}</p> : null}
          </details>
        </aside>
      </div>

      {preview ? (
        <PreviewSheet
          preview={preview}
          savedId={savedPreview ? savedPreview.id : null}
          onSave={onSavePreview}
          onClose={closePreview}
          onLeave={clearPreviewUrl}
        />
      ) : null}
    </>
  );
}
