"use client";

/* "About your business": the name, what you sell and who you sell to.
   Saved on the account (so it follows you to other devices), or in this browser when sign-in is off.
   The app uses it wherever it used to say "your company", so every screen says whose customers you're finding. */

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "./AuthProvider";

const LOCAL_KEY = "prospect-desk-business";
export const DEFAULT_OFFER = "A career-exploration program that helps adults find work that suits them";
export const DEFAULT_AUDIENCE = "Employers, colleges and non-profits";

function clean(b) {
  if (!b || typeof b !== "object") return null;
  const name = String(b.name || "").trim().slice(0, 80);
  if (!name) return null;
  return { name, offer: String(b.offer || "").trim().slice(0, 200) || DEFAULT_OFFER, audience: String(b.audience || "").trim().slice(0, 160) || DEFAULT_AUDIENCE };
}

/* { business, ready, saveBusiness }. business is null until it's been filled in. */
export function useBusiness() {
  const { status, user } = useAuth();
  const [local, setLocal] = useState(undefined);

  useEffect(() => {
    if (status !== "disabled") return;
    try { setLocal(clean(JSON.parse(localStorage.getItem(LOCAL_KEY) || "null"))); } catch { setLocal(null); }
  }, [status]);

  const fromAccount = user && user.user_metadata ? clean(user.user_metadata.business) : null;
  const business = status === "disabled" ? local || null : fromAccount;
  const ready = status === "signedIn" || (status === "disabled" && local !== undefined);

  async function saveBusiness(b) {
    const v = clean(b);
    if (!v) throw new Error("Add your business name.");
    if (status === "disabled") {
      try { localStorage.setItem(LOCAL_KEY, JSON.stringify(v)); } catch { /* private window */ }
      setLocal(v);
      return v;
    }
    const { error } = await supabase.auth.updateUser({ data: { business: v } });
    if (error) throw new Error("Couldn't save that. Check your connection and try again.");
    return v;
  }

  return { business, ready, saveBusiness };
}

/* "Northstar" or "your business" when it hasn't been filled in */
export const bizName = (b) => (b && b.name) || "your business";

/* The form, used on the welcome card and in Settings */
export function BusinessForm({ business, onSaved, submitLabel = "Save", compact = false }) {
  const { saveBusiness } = useBusiness();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function onSubmit(e) {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.currentTarget).entries());
    setBusy(true);
    setErr("");
    try {
      const v = await saveBusiness(d);
      if (onSaved) onSaved(v);
    } catch (x) {
      setErr(x.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="stack" onSubmit={onSubmit}>
      <div className={compact ? "stack" : "row"}>
        <label className="f">Business name
          <input type="text" name="name" id="b-name" required maxLength={80} defaultValue={business ? business.name : ""} placeholder="e.g. Northstar Careers" />
        </label>
        <label className="f">Who you sell to
          <input type="text" name="audience" id="b-audience" maxLength={160} defaultValue={business ? business.audience : DEFAULT_AUDIENCE} />
        </label>
      </div>
      <label className="f">What you sell
        <input type="text" name="offer" id="b-offer" maxLength={200} defaultValue={business ? business.offer : DEFAULT_OFFER} />
      </label>
      <p className="note">Prospect Desk is built for businesses that sell career-exploration programs, so the fit questions and signals are set up for that. Your name and wording are used in explanations across the app.</p>
      {err ? <p className="status-line err">{err}</p> : null}
      <div><button className="btn primary" disabled={busy}>{busy ? <span className="dots">Saving</span> : submitLabel}</button></div>
    </form>
  );
}
