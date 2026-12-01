"use client";

/* The quick tour: a short guided walk through the app, one highlighted spot at a time.
   It moves between pages by itself, points at real parts of the screen (marked with data-tour="…"),
   and can be left any time. Offered once to every account, and replayable from the account menu. */

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useAuth } from "./AuthProvider";
import { useProspects } from "./ProspectsProvider";
import { useBusiness, bizName } from "./Business";

const LOCAL_KEY = "prospect-desk-tour-seen";
const TourContext = createContext({ start: () => {}, active: false });
export const useTour = () => useContext(TourContext);

function stepsFor({ firstProspect, business }) {
  const steps = [
    { title: "A one-minute tour", body: `Prospect Desk helps ${bizName(business)} find organizations likely to buy a career-exploration program, check whether they fit, and keep track of every conversation. This tour shows you where everything is. Press Esc to leave at any time.` },
    { path: "/discover", target: "tabs", title: "Three pages, in order", body: "The whole workflow runs left to right: Discover organizations, work on your Prospects, and see what you're learning. The numbers show the order." },
    { path: "/discover", target: "filters", title: "1 · Discover: browse organizations", body: "Every organization here shows signs of a career alignment problem, like high turnover or staff needing to retrain. Best fits come first. Use the filters to narrow the list." },
    { path: "/discover", target: "card", title: "Each card is one organization", body: "The fit rating says how many of eight questions are a yes. Sample means fictional, for practice; Real means it was found on the web. Click View details to see the evidence, or Save to add it to your Prospects in one click." },
    { path: "/discover", target: "ai", title: "Can't find the right kind?", body: "Optional: search the web with AI for more organizations, or check one you already know. Most of the time, browsing the list is enough." },
    { path: "/prospects", target: "stages", title: "2 · Prospects: four stages", body: "Everything you save lands here and moves left to right: Needs Validation → Potential Fit → Contacted → Follow-Up. Click a stage to see only those prospects." },
    { path: "/prospects", target: "comingup", title: "What's due", body: "Follow-ups are listed soonest first. In the table, the Next step column always tells you what to do with each prospect." },
  ];
  if (firstProspect) {
    steps.push({ path: `/prospects/${firstProspect}`, target: "guide", title: "Each prospect tells you what to do", body: "The checklist for its stage ticks itself off as you fill things in. Click any item to jump to that section, and use the Move to… button when you're ready for the next stage." });
  }
  steps.push(
    { path: "/learnings", target: "learnings", title: "3 · Learnings: what replies teach you", body: "Every reply you log, including no reply and a no, is collected here, so you can see which kinds of organizations to skip next time." },
    { path: "/learnings", target: "account", title: "Settings and help", body: "Your business details, a daily email of follow-ups, Google Calendar, light or dark mode, and this tour are all in this menu. That's it: start on Discover." },
  );
  return steps;
}

export default function TourProvider({ children }) {
  const router = useRouter();
  const pathname = usePathname() || "";
  const { status, user } = useAuth();
  const { list, mode } = useProspects();
  const { business, ready } = useBusiness();
  const [steps, setSteps] = useState(null);
  const [i, setI] = useState(0);
  const [rect, setRect] = useState(null);
  const [offer, setOffer] = useState(false);
  const card = useRef(null);

  const seenOnAccount = !!(user && user.user_metadata && user.user_metadata.tour_seen);
  const choicePending = mode === "cloud" && user && user.user_metadata && !user.user_metadata.setup_choice
    && list.length > 0 && list.every((p) => p.id.startsWith("sp-"));

  /* Offer the tour once, after the welcome card is done */
  useEffect(() => {
    if (pathname === "/login" || !ready || !business || choicePending || steps) { setOffer(false); return; }
    let seen = seenOnAccount;
    if (status === "disabled") { try { seen = !!localStorage.getItem(LOCAL_KEY); } catch { seen = true; } }
    else if (status !== "signedIn") seen = true;
    setOffer(!seen);
  }, [pathname, ready, business, choicePending, steps, seenOnAccount, status]);

  const markSeen = useCallback(async () => {
    setOffer(false);
    if (status === "disabled") { try { localStorage.setItem(LOCAL_KEY, "1"); } catch { /* fine */ } return; }
    if (status === "signedIn" && !seenOnAccount) { try { await supabase.auth.updateUser({ data: { tour_seen: true } }); } catch { /* fine */ } }
  }, [status, seenOnAccount]);

  const start = useCallback(() => {
    const own = list.find((p) => !p.id.startsWith("sp-") && !p.example);
    const first = own || list[0];
    setSteps(stepsFor({ firstProspect: first ? first.id : null, business }));
    setI(0);
    setOffer(false);
  }, [list, business]);

  const end = useCallback(() => { setSteps(null); setRect(null); markSeen(); }, [markSeen]);

  const step = steps ? steps[i] : null;

  /* Go to the step's page, then find the thing it points at (it may take a moment to appear) */
  useEffect(() => {
    if (!step) return undefined;
    if (step.path && pathname !== step.path) { router.push(step.path); return undefined; }
    if (!step.target) { setRect(null); return undefined; }
    let tries = 0;
    let timer;
    const find = () => {
      const el = document.querySelector(`[data-tour="${step.target}"]`);
      if (el) {
        el.scrollIntoView({ block: "center", behavior: "smooth" });
        setTimeout(() => setRect(el.getBoundingClientRect()), 350);
      } else if (tries++ < 20) timer = setTimeout(find, 150);
      else setRect(null); // not on screen: show the note in the middle instead
    };
    setRect(null);
    find();
    return () => clearTimeout(timer);
  }, [step, pathname, router]);

  /* Keep the highlight in place when the window scrolls or resizes */
  useEffect(() => {
    if (!step || !step.target) return undefined;
    const update = () => {
      const el = document.querySelector(`[data-tour="${step.target}"]`);
      if (el) setRect(el.getBoundingClientRect());
    };
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => { window.removeEventListener("resize", update); window.removeEventListener("scroll", update, true); };
  }, [step]);

  useEffect(() => {
    if (!step) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") end();
      if (e.key === "ArrowRight") setI((n) => Math.min(n + 1, steps.length - 1));
      if (e.key === "ArrowLeft") setI((n) => Math.max(n - 1, 0));
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [step, steps, end]);

  useLayoutEffect(() => { if (card.current) card.current.focus({ preventScroll: true }); }, [i, !!steps]);

  /* Where the note goes: below the highlighted spot if there's room, otherwise above */
  let pos = null;
  if (rect && typeof window !== "undefined") {
    const w = Math.min(360, window.innerWidth - 24);
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - w - 12));
    const below = rect.bottom + 12;
    pos = below + 220 < window.innerHeight ? { top: below, left, width: w } : { top: Math.max(12, rect.top - 232), left, width: w };
  }
  const pad = 6;

  return (
    <TourContext.Provider value={{ start, active: !!steps }}>
      {children}

      {offer && !steps ? (
        <div className="tour-offer" role="dialog" aria-label="Take the tour">
          <b>New here?</b>
          <span>Take a one-minute tour of how the app works.</span>
          <div className="row">
            <button type="button" className="btn small primary" onClick={start}>Start the tour</button>
            <button type="button" className="btn small ghost" onClick={markSeen}>No thanks</button>
          </div>
        </div>
      ) : null}

      {step ? (
        <div className="tour" role="dialog" aria-modal="true" aria-labelledby="tour-title">
          {rect ? (
            <div className="tour-spot" style={{ top: rect.top - pad, left: rect.left - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 }} />
          ) : (
            <div className="tour-dim" onClick={end} />
          )}
          <div ref={card} tabIndex={-1} className={`tour-card${rect ? "" : " center"}`} style={pos || undefined}>
            <p className="tour-count mono">{i + 1} of {steps.length}</p>
            <h3 id="tour-title">{step.title}</h3>
            <p>{step.body}</p>
            <div className="tour-actions">
              <button type="button" className="btn small ghost" onClick={end}>{i === steps.length - 1 ? "Close" : "Skip tour"}</button>
              <span style={{ flex: 1 }} />
              {i > 0 ? <button type="button" className="btn small" onClick={() => setI(i - 1)}>Back</button> : null}
              {i < steps.length - 1
                ? <button type="button" className="btn small primary" onClick={() => setI(i + 1)}>Next</button>
                : <button type="button" className="btn small primary" onClick={() => { end(); router.push("/discover"); }}>Start on Discover</button>}
            </div>
          </div>
        </div>
      ) : null}
    </TourContext.Provider>
  );
}
