import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Cookie policy" };

export default function Cookies() {
  return (
    <>
      <h1>Cookie policy</h1>
      <p className="meta">Last updated 22 December 2026</p>

      <p>
        Writeoff only stores what it needs to work. We do not use analytics, advertising or tracking cookies, so we do not
        show a cookie banner. If we ever add analytics, we will ask for your consent first.
      </p>

      <h2>What we store</h2>
      <table>
        <thead><tr><th>Name</th><th>Type</th><th>Why</th><th>How long</th></tr></thead>
        <tbody>
          <tr>
            <td><code>sb-…-auth-token</code></td>
            <td>Cookie, strictly necessary</td>
            <td>Keeps you signed in, including the free preview&apos;s anonymous account. Without it, your wallets and figures would vanish on every visit.</td>
            <td>Renewed while you use the site; removed when you sign out</td>
          </tr>
          <tr>
            <td><code>writeoff:pending-wallets</code></td>
            <td>Session storage, strictly necessary</td>
            <td>Carries the wallets you paste on the home page over to the start page.</td>
            <td>Deleted as soon as the start page reads it, or when you close the tab</td>
          </tr>
          <tr>
            <td><code>writeoff:plan</code></td>
            <td>Session storage, strictly necessary</td>
            <td>Remembers the plan you picked on the pricing page until you reach checkout.</td>
            <td>Deleted when you close the tab</td>
          </tr>
        </tbody>
      </table>
      <p>
        Strictly necessary storage does not need consent under the UK&apos;s Privacy and Electronic Communications Regulations.
        You can still block or delete cookies in your browser, but Writeoff will not keep your data between visits.
      </p>

      <h2>More</h2>
      <p>See our <Link href="/legal/privacy">privacy policy</Link> for how we handle your data.</p>
    </>
  );
}
