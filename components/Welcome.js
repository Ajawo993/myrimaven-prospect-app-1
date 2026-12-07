"use client";

/* First visit: say what the app is for, ask about the business (name, what it sells, who to),
   then offer the choice: keep the 40 sample prospects to explore, or start with a blank list.
   Shown once per account (the choice is saved on the account, so it follows them to other devices),
   and only while every prospect in the account is a sample. Either way can be undone on the Prospects page. */

import { useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useAuth } from "./AuthProvider";
import { useProspects } from "./ProspectsProvider";
import { useBusiness, BusinessForm } from "./Business";
import { useTour } from "./Tour";

export default function Welcome() {
  const pathname = usePathname() || "";
  const { status, user } = useAuth();
  const { list, mode, removeSample, toast } = useProspects();
  const { business, ready } = useBusiness();
  const tour = useTour();
  const wasNew = useRef(false); // went through the first steps in this visit
  const [choiceDone, setChoiceDone] = useState(false);
  const [busy, setBusy] = useState("");

  const chosen = user && user.user_metadata && user.user_metadata.setup_choice;
  const samples = list.filter((p) => p.id.startsWith("sp-")).length;
  const needChoice = mode === "cloud" && !chosen && !choiceDone && samples > 0 && samples === list.length;
  const needBusiness = ready && !business;
  const needTour = ready && !tour.seen && !tour.active; // last step for every new account
  const off = pathname === "/login" || pathname === "/privacy" || (status !== "signedIn" && status !== "disabled") || mode === "loading";
  if (needBusiness || needChoice) wasNew.current = true;
  if (off || (!needBusiness && !needChoice && !needTour)) return null;

  async function remember(choice) {
    try { await supabase.auth.updateUser({ data: { setup_choice: choice } }); } catch { /* still hidden for this visit */ }
  }

  async function explore() {
    setBusy("sample");
    await remember("sample");
    setChoiceDone(true);
    setBusy("");
  }

  async function blank() {
    setBusy("blank");
    await removeSample();
    await remember("blank");
    setChoiceDone(true);
    setBusy("");
  }

  return (
    <section className="panel welcome" aria-labelledby="welcome-title">
      <div>
        <p className="eyebrow">Welcome to Prospect Desk</p>
        <h2 id="welcome-title">Find the organizations most likely to buy from you</h2>
        <p className="note" style={{ maxWidth: "70ch" }}>
          Prospect Desk is for a business that sells workforce solutions or services to organizations. It helps you
          <b> find</b> organizations showing workforce concerns, <b>check</b> whether each one is a real fit,
          <b> track</b> your outreach, and <b>learn</b> from every reply, including the noes.
        </p>
      </div>

      {needBusiness ? (
        <div className="stack">
          <h3 style={{ margin: 0 }}>Step 1: tell us about your business</h3>
          <p className="note">The app uses this to explain why each organization might need you. You can change it any time in Settings (your avatar, top right).</p>
          <BusinessForm business={null} submitLabel="Save and continue" onSaved={(b) => toast(`Saved. You're finding customers for ${b.name}.`)} />
        </div>
      ) : needChoice ? (
        <div className="stack">
          <h3 style={{ margin: 0 }}>Step 2: practise first, or start with your own?</h3>
          <p className="note" style={{ maxWidth: "70ch" }}>
            Your account comes with {samples} <b>fictional</b> sample prospects at different stages, so you can see how the steps work
            before using real data. Discover also has fictional sample organizations, labelled Sample, next to real ones.
            You can remove or reload the samples any time from the Prospects page.
          </p>
          <div className="row">
            <button className="btn primary" disabled={!!busy} onClick={explore}>
              {busy === "sample" ? <span className="dots">Saving</span> : "Keep the samples to practise"}
            </button>
            <button className="btn" disabled={!!busy} onClick={blank}>
              {busy === "blank" ? <span className="dots">Clearing</span> : "Remove them and start with my own"}
            </button>
          </div>
        </div>
      ) : (
        <div className="stack welcome-tour">
          <h3 style={{ margin: 0 }}>{wasNew.current ? "Last step: take the one-minute tour" : "Take the one-minute tour"}</h3>
          <p className="note" style={{ maxWidth: "70ch" }}>
            It walks you through Discover, your Prospects and Learnings, pointing at each part of the screen and explaining what to do there.
            Use Next and Back to move through it, and leave at any time.
          </p>
          <div className="row">
            <button className="btn primary" onClick={() => tour.start()}>Start the tour</button>
            <button className="btn ghost" onClick={() => { tour.markSeen(); toast("No problem. You can take the tour any time from your avatar menu, top right."); }}>Skip for now</button>
          </div>
        </div>
      )}
    </section>
  );
}
