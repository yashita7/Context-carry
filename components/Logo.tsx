import Link from "next/link";

export default function Logo() {
  return (
    <Link href="/" className="logo" aria-label="Context Carry home">
      <span className="logo-mark" aria-hidden>
        <i />
        <i />
      </span>
      Context Carry
    </Link>
  );
}
