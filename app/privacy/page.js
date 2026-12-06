import Link from "next/link";

export const metadata = { title: "Privacy" };

/* Public page (no sign-in needed): what Prospect Desk stores, who can see it, and what goes to outside services. */
export default function PrivacyPage() {
  return (
    <article className="privacy">
      <p className="eyebrow">Privacy</p>
      <h1>What Prospect Desk stores, and who can see it</h1>
      <p className="lede muted" style={{ marginTop: 8, maxWidth: "64ch" }}>
        Prospect Desk only keeps what you need to follow up with organizations. Here is exactly what that is.
      </p>

      <section className="panel">
        <h2>What&apos;s stored</h2>
        <ul className="list">
          <li><b>Your account:</b> your email address and, if you add them, your business name, what you sell and who you sell to.</li>
          <li><b>Your prospects:</b> the organizations you save, your notes, fit answers, follow-up dates and outreach log.</li>
          <li><b>Contacts you add:</b> a name, job title, and optionally a work email or phone number. Only add work details the person has shared
            publicly or with you, and only for people you have a business reason to contact.</li>
          <li><b>If you turn them on:</b> your daily email setting, and a Google Calendar access key so the app can add follow-up events.</li>
        </ul>
      </section>

      <section className="panel">
        <h2>Who can see it</h2>
        <p>Only you. Each person&apos;s prospects, contacts and outreach are locked to their account in the database (row-level security), so other
          users can&apos;t read them. The list of organizations on Discover is shared by everyone and contains only public information about organizations,
          never about individual people.</p>
      </section>

      <section className="panel">
        <h2>What goes to outside services</h2>
        <ul className="list">
          <li><b>AI (Anthropic&apos;s Claude):</b> when you click an AI button, the organization&apos;s name and website, your notes, and your contacts&apos;
            <i> job titles</i> are sent so it can research or draft. Contacts&apos; email addresses and phone numbers are never sent.</li>
          <li><b>Adzuna:</b> only the organization&apos;s name and region, to count its job postings.</li>
          <li><b>Daily email (Resend):</b> sent only to your own address. Prospect Desk never emails prospects or contacts; drafts are for you to send yourself.</li>
          <li><b>Google Calendar:</b> follow-up events with the organization&apos;s name and your next step, on your own calendar only.</li>
        </ul>
      </section>

      <section className="panel">
        <h2>Removing your data</h2>
        <p>Delete a contact or prospect any time from its page. &quot;Remove samples&quot; on the Prospects page clears the fictional samples.
          Disconnecting Google Calendar in Settings removes the app&apos;s events and its access. To delete your whole account, contact the person who runs your copy of Prospect Desk.</p>
      </section>

      <p className="note">Sample organizations and sample prospects are fictional and made up for practice. <Link href="/discover">Back to the app</Link></p>
    </article>
  );
}
