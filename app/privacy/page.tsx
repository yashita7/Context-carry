import Policy, { BUSINESS } from "@/components/Policy";
import { GEMINI_FREE_TIER } from "@/lib/config";
export const metadata = { title: "Privacy · Context Carry" };
export default function Page() {
  return (
    <Policy title="Privacy Policy">
      <h2>What happens to your chat</h2>
      <p>
        Before anything leaves your browser, we remove common secrets (API keys, tokens, passwords, private
        keys, database URLs) and app clutter. You can check exactly what will be sent before you send it.
      </p>
      {GEMINI_FREE_TIER ? (
        <p>
          The cleaned text is sent to an AI model provider only to write your handoff: Groq, or Google&apos;s
          Gemini API for longer chats and whenever Groq is busy. Groq&apos;s API terms don&apos;t allow it to train on
          what we send. We use Gemini&apos;s free tier, where Google may use what&apos;s sent to improve its products,
          and people at Google may review it. That&apos;s why secrets are removed before anything is sent, and why
          you shouldn&apos;t paste anything you wouldn&apos;t want reviewed. We don&apos;t save your chat or the handoff
          in any database, and our server logs never contain them.
        </p>
      ) : (
        <p>
          The cleaned text is sent to our AI model provider ({BUSINESS.modelProvider}) only to write your
          handoff. Its API terms don&apos;t allow it to use what we send to train its models. We don&apos;t save your chat or the handoff in any database, and our server logs never
          contain them.
        </p>
      )}
      <h2>Your account</h2>
      <p>
        Your first 2 handoffs need no account. After that you sign in with Google. We receive only your name,
        email address and Google&apos;s ID for your account, never your password. We use them to count your
        free handoffs, to link a Pro purchase to you so it works on every device, and, rarely, to email you
        about Context Carry. Signing in sets a cookie that keeps you signed in for 30 days; signing out removes it.
        To have your details deleted, email us.
      </p>
      <h2>Payments</h2>
      <p>
        Payments are handled by Razorpay. We never see your card or UPI details. We receive a payment ID and
        the email you entered at checkout, which we use only to confirm and restore your purchase.
      </p>
      <h2>Usage counters</h2>
      <p>
        To enforce free limits we keep counts, in a hosted database, of handoffs per browser (using a random ID
        stored in a cookie), per signed-in account per day, and per IP address per day, plus a count of
        handoffs used per Pro purchase. These contain no chat content.
      </p>
      <h2>Contact</h2>
      <p>{BUSINESS.email}</p>
    </Policy>
  );
}
