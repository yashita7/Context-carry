import Policy, { BUSINESS } from "@/components/Policy";
export const metadata = { title: "Refunds · Context Carry" };
export default function Page() {
  return (
    <Policy title="Refund & Cancellation Policy">
      <p>Pro passes are one-time payments with no automatic renewal, so there is nothing to cancel.</p>
      <h2>Refunds</h2>
      <p>If Pro didn't work for you, email {BUSINESS.email} within 7 days of payment with your Razorpay payment ID and we will refund you in full.</p>
      <p>Approved refunds go back to the original payment method, in the currency you paid in, within 5–7 working days. For international cards, your bank may apply its own exchange rate.</p>
      <h2>If the service was down</h2>
      <p>
        If you couldn&apos;t use Pro for a long stretch because Context Carry was unavailable, email us with your
        payment ID and we&apos;ll refund the unused part of your pass, even after 7 days.
      </p>
      <h2>Failed payments</h2>
      <p>If money was debited but you didn't get Pro, use &ldquo;Restore purchase&rdquo; on the home page with your payment ID and email. If that doesn't work, write to us and we'll activate it or refund you.</p>
    </Policy>
  );
}
