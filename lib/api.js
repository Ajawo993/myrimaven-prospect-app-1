/* Browser-side calls to the app's own API routes in app/api */

import { accessToken } from "./supabase";

async function apiCall(url, body, signal) {
  const headers = {};
  const token = await accessToken().catch(() => null);
  if (token) headers.authorization = `Bearer ${token}`;
  let r;
  try {
    r = await fetch(url, body
      ? { method: "POST", headers: { ...headers, "content-type": "application/json" }, body: JSON.stringify(body), signal }
      : { headers, signal });
  } catch (e) {
    throw { code: e && e.name === "AbortError" ? "cancelled" : "network" };
  }
  if (!r.ok) {
    const body = await r.json().catch(() => ({}));
    if (body && body.code) throw { code: body.code, message: body.error };
    throw { code: r.status === 501 ? "not_configured" : r.status === 401 ? "signed_out" : r.status === 429 ? "rate_limited" : r.status === 504 ? "timeout" : "upstream_error", message: body && body.error };
  }
  return r.json();
}

export const fetchStatus = () => apiCall("/api/status");
export const aiAnalysis = (name, website, notes, signal) => apiCall("/api/analyze", { name, website, notes }, signal);
export const aiResearch = (p, signal) => apiCall("/api/research", p, signal);
export const aiFind = (query, region, skip, signal) => apiCall("/api/find", { query, region, skip }, signal);
export const aiSuggest = (query, region, signal) => apiCall("/api/suggest", { query, region }, signal);
export const getUpdates = () => apiCall("/api/updates");
export const setUpdates = (dailyEmail, timeZone) => apiCall("/api/updates", { dailyEmail, timeZone });
export const sendTestUpdate = () => apiCall("/api/updates/test", {});
export const calendarStart = () => apiCall("/api/calendar/start", {});
export const calendarSync = (force = false) => apiCall("/api/calendar/sync", { force });
export const calendarDisconnect = () => apiCall("/api/calendar/disconnect", {});
export const fetchJobs = (company, where) =>
  apiCall(`/api/jobs?company=${encodeURIComponent(company)}&where=${encodeURIComponent(where || "")}`);

/* Turn an error into a message for the person. Returns [message, aiNowOff]. */
export function aiErr(e) {
  const c = e && e.code;
  if (c === "not_configured") return ["AI analysis isn't connected in this version. You can still use the sample organizations and add prospects by hand.", true];
  if (c === "cancelled") return ["", false];
  if (c === "signed_out") return ["Your sign-in has expired. Sign out and sign in again.", false];
  if (c === "network") return ["Couldn't reach the server. Check your connection and try again.", false];
  if (c === "timeout") return ["The web search took longer than two minutes and was stopped. Try again, or make the description a little more specific (for example, add a region or industry).", false];
  if (c === "needs_claude") return ["Research with AI needs the Claude API, so it isn't available with the current AI setup. Update with AI still works.", false];
  if (c === "daily_limit") return [`You've reached today's limit (${(e.message || "").replace(/^Daily limit reached: /, "")}). It resets 24 hours after your earliest request. Everything else in the app still works.`, false];
  if (c === "rate_limited") return ["The AI is busy or today's free limit is used up. Wait a minute and try again; if it keeps happening, try again tomorrow.", false];
  return ["The AI service isn't answering right now. Try again in a few minutes. You can still browse the sample organizations and save prospects by hand.", false];
}
