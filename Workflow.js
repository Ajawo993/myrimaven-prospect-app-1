"use client";

/* The prospect workflow, made visible:
   - PipelineSteps (Prospects list): the four stages with counts; click one to filter.
   - WorkflowGuide (a prospect's page): where this prospect is, a checklist for this stage, and the next move.
   The checklist is worked out from what's already on the prospect, so it ticks itself off. */

import { fitOf } from "@/lib/fit";
import { todayISO } from "@/lib/format";

export const STAGES = [
  { status: "Needs Validation", n: 1, label: "Check", what: "Is the problem real? Confirm the evidence and fit." },
  { status: "Potential Fit", n: 2, label: "Find a contact", what: "Find who owns the problem or budget." },
  { status: "Contacted", n: 3, label: "Reach out", what: "You've made contact. Log every reply." },
  { status: "Follow-Up", n: 4, label: "Follow up", what: "They're talking. Keep a next step and date." },
];
export const RULED_OUT = "Not a Fit";

/* What still needs doing for this prospect at its current stage */
export function checklist(p) {
  const f = fitOf(p);
  const today = todayISO();
  const hasPlan = !!(p.nextAction && p.nextAction.trim() && p.followUpDate);
  const overdue = p.followUpDate && p.followUpDate < today;
  const dealAnswered = !["adults", "problem", "vendors"].some((k) => f.v[k] === "unknown");
  switch (p.status) {
    case "Needs Validation":
      return [
        { done: p.analysis.evidence.some((e) => e.checked), text: "Tick the evidence you've confirmed is true", short: "Confirm the evidence", to: "why" },
        { done: dealAnswered, text: "Answer the three deal-breaker fit questions: serves adults, has the problem, open to outside tools", short: "Answer the fit questions", to: "fit" },
        { done: false, decide: true, text: "Decide: worth pursuing → Potential Fit. Fails a deal-breaker → Not a Fit.", short: "Decide if it's worth pursuing", to: "next" },
      ];
    case "Potential Fit":
      return [
        { done: p.contacts.length > 0, text: "Add a contact who owns the problem or its budget", short: "Add a contact", to: "contacts" },
        { done: hasPlan, text: "Write your first move and pick a date for it", short: "Plan your first message", to: "next" },
        { done: p.outreach.length > 0, text: "When you reach out, log it under Outreach. The status moves to Contacted by itself.", short: "Reach out and log it", to: "outreach" },
      ];
    case "Contacted":
      return [
        { done: p.outreach.length > 0, text: "Log what happened, including no reply or a no", short: "Log the reply", to: "outreach" },
        { done: hasPlan && !overdue, text: overdue ? "Your follow-up date has passed: follow up, then set a new date" : "Set when you'll follow up if you don't hear back", short: overdue ? "Follow-up overdue" : "Set a follow-up date", to: "next" },
        { done: false, decide: true, text: "They want to keep talking → Follow-Up. They said no → log the reason, then Not a Fit.", short: "Decide after their reply", to: "next" },
      ];
    case "Follow-Up":
      return [
        { done: hasPlan && !overdue, text: overdue ? "Your follow-up date has passed: follow up, then set a new date" : "Keep a next step and a date on it", short: overdue ? "Follow-up overdue" : "Set the next step and date", to: "next" },
        { done: p.outreach.length > 1, text: "Log each conversation and what you learned", short: "Log the conversation", to: "outreach" },
        { done: false, decide: true, text: "If it stalls or they say no, log why and move it to Not a Fit. The reason feeds Learnings.", short: "Keep going or rule it out", to: "next" },
      ];
    default:
      return [
        { done: !!(p.fitNote && p.fitNote.trim()) || p.outreach.some((o) => o.reason), text: "Write down why it isn't a fit. It shows up in Learnings so you skip similar organizations.", short: "Write why it isn't a fit", to: "next" },
      ];
  }
}

/* One line for the list: their own next action, or what the checklist says to do */
export function nextHint(p) {
  if (p.nextAction && p.nextAction.trim()) return { text: p.nextAction, mine: true };
  const todo = checklist(p).find((x) => !x.done);
  return { text: todo ? todo.short : "", mine: false };
}

const MOVES = {
  "Needs Validation": ["Potential Fit", "Not a Fit"],
  "Potential Fit": ["Contacted", "Not a Fit"],
  Contacted: ["Follow-Up", "Not a Fit"],
  "Follow-Up": ["Not a Fit"],
  "Not a Fit": ["Needs Validation"],
};

function go(to) {
  const el = document.getElementById(to);
  if (!el) return;
  el.scrollIntoView({ behavior: "smooth", block: "start" });
  el.classList.add("flash");
  setTimeout(() => el.classList.remove("flash"), 1200);
}

/* The four stages as a row of steps, with counts. Used as the status filter on the Prospects list. */
export function PipelineSteps({ list, value, onChange }) {
  const count = (s) => list.filter((p) => p.status === s).length;
  return (
    <div className="pipeline" role="group" aria-label="Filter by stage">
      <div className="stages">
        {STAGES.map((s) => (
          <button key={s.status} type="button" className="stage" aria-pressed={value === s.status} onClick={() => onChange(value === s.status ? "all" : s.status)}>
            <span className="stage-top"><span className="num">{s.n}</span><b>{s.label}</b><span className="count mono">{count(s.status)}</span></span>
            <span className="stage-what">{s.what}</span>
            <span className="stage-status">{s.status}</span>
          </button>
        ))}
      </div>
      <div className="chips">
        <button type="button" className="chip" aria-pressed={value === "all"} onClick={() => onChange("all")}>All ({list.length})</button>
        <button type="button" className="chip" aria-pressed={value === RULED_OUT} onClick={() => onChange(value === RULED_OUT ? "all" : RULED_OUT)}>
          Not a Fit ({count(RULED_OUT)})
        </button>
      </div>
    </div>
  );
}

/* On a prospect's page: where it is, what to do now, and the button to move it on */
export function WorkflowGuide({ p, onStatus }) {
  const items = checklist(p);
  const stage = STAGES.find((s) => s.status === p.status);
  const left = items.filter((x) => !x.done && !x.decide).length;
  return (
    <section className="panel guide" aria-label="What to do next">
      <ol className="guide-steps">
        {STAGES.map((s) => {
          const state = p.status === RULED_OUT ? "off" : s.n < (stage ? stage.n : 0) ? "past" : s.status === p.status ? "now" : "later";
          return (
            <li key={s.status} className={state}>
              <span className="num">{state === "past" ? "✓" : s.n}</span>
              <span>{s.label}</span>
            </li>
          );
        })}
        <li className={p.status === RULED_OUT ? "now out" : "off"}><span className="num">×</span><span>Not a Fit</span></li>
      </ol>

      <div className="guide-body">
        <div>
          <h2>{stage ? `Step ${stage.n}: ${stage.label}` : "Ruled out"}</h2>
          <p className="note">{stage ? stage.what : "This prospect is closed. You can reopen it if things change."}{left ? ` ${left} thing${left === 1 ? "" : "s"} left to do.` : ""}</p>
        </div>
        <ul className="todo">
          {items.map((x, i) => (
            <li key={i} className={x.done ? "done" : x.decide ? "decide" : ""}>
              <span className="box" aria-hidden="true">{x.done ? "✓" : x.decide ? "→" : ""}</span>
              <button type="button" className="linkish" onClick={() => go(x.to)}>{x.text}</button>
              <span className="sr-only">{x.done ? "(done)" : ""}</span>
            </li>
          ))}
        </ul>
        <div className="row">
          {MOVES[p.status].map((s, i) => (
            <button key={s} type="button" className={`btn small ${i === 0 && s !== RULED_OUT ? "primary" : s === RULED_OUT ? "ghost danger" : ""}`} onClick={() => onStatus(s)}>
              {s === "Needs Validation" ? "Reopen" : `Move to ${s}`}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
