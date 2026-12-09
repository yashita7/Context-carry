import Policy, { BUSINESS } from "@/components/Policy";
export const metadata = { title: "Contact · Context Carry" };
export default function Page() {
  return (
    <Policy title="Contact us">
      <p>Questions, bugs, refunds or feedback, write to us. We usually reply within a day.</p>
      <ul>
        <li><strong>Name:</strong> {BUSINESS.owner}</li>
        <li><strong>Email:</strong> {BUSINESS.email}</li>
        <li><strong>Based in:</strong> {BUSINESS.address}</li>
      </ul>
    </Policy>
  );
}
