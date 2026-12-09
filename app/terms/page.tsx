import Policy, { BUSINESS } from "@/components/Policy";
export const metadata = { title: "Terms · Context Carry" };
export default function Page() {
  return (
    <Policy title="Terms of Service">
      <p>{BUSINESS.name} is run by {BUSINESS.owner}. By using it you agree to these terms.</p>
      <h2>The service</h2>
      <p>You paste a conversation; we generate a summary "handoff" prompt using a third-party AI model. Output can contain mistakes. Check it before you rely on it.</p>
      <h2>Your content</h2>
      <p>You keep all rights to what you paste. Don't paste content you don't have the right to share, or personal data about other people without their consent.</p>
      <h2>Pro passes</h2>
      <p>Pro monthly gives 100 handoffs every 30 days, for 30 days from payment. Pro yearly gives 100 handoffs every 30 days, for 12 months from payment. Prices are shown in US dollars or Indian rupees. Passes are one-time payments and do not renew automatically. A handoff is only counted when it is generated successfully. Unused handoffs don&apos;t carry over to the next 30 days. Passes are for one person.</p>
      <h2>Availability</h2>
      <p>
        Handoffs are written by third-party AI providers. If they are busy or down, a handoff can fail or take
        longer. Failed handoffs are never counted against your pass. If you can&apos;t use Pro for a long stretch
        because the service is unavailable, email us and we&apos;ll refund the unused part of your pass, even after
        the 7-day refund window.
      </p>
      <h2>Fair use</h2>
      <p>We may limit or block use that looks automated or abusive.</p>
      <h2>Liability</h2>
      <p>The service is provided as is. Our total liability is limited to the amount you paid us in the last 30 days.</p>
      <h2>Contact</h2>
      <p>{BUSINESS.email}</p>
    </Policy>
  );
}
