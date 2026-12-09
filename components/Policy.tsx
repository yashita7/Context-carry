import Logo from "./Logo";
import ThemeToggle from "./ThemeToggle";

// Fill these in before you activate Razorpay: it checks that these pages exist and are real.
export const BUSINESS = {
  name: "Context Carry",
  owner: "Yashita Gogia",
  email: "yashitagogia7@gmail.com",
  address: "Delhi, India",
  // Name the provider you actually use, and make sure it's a PAID API plan (see README).
  modelProvider: "Groq",
  updated: "7 December 2026",
};

export default function Policy({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main>
      <header className="nav">
        <Logo />
        <ThemeToggle />
      </header>
      <article className="doc">
        <h1>{title}</h1>
        <p className="updated">Last updated: {BUSINESS.updated}</p>
        {children}
      </article>
    </main>
  );
}
