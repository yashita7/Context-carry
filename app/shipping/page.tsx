import Policy, { BUSINESS } from "@/components/Policy";
export const metadata = { title: "Delivery · Context Carry" };
export default function Page() {
  return (
    <Policy title="Shipping & Delivery Policy">
      <p>Context Carry is an online software service. Nothing is shipped physically.</p>
      <h2>How Pro is delivered</h2>
      <p>
        Pro is activated in your browser as soon as your payment is confirmed, usually within a few seconds.
        Razorpay also emails you a receipt with your payment ID.
      </p>
      <h2>If it doesn&apos;t activate</h2>
      <p>
        Use &ldquo;Restore a purchase&rdquo; on the home page with your payment ID and the email you paid with.
        If that doesn&apos;t work, email {BUSINESS.email} and we&apos;ll activate it or refund you.
      </p>
    </Policy>
  );
}
