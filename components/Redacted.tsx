// Shows text with every [REDACTED_*] placeholder drawn as a black redaction bar.
export default function Redacted({ text }: { text: string }) {
  const parts = text.split(/(\[REDACTED_[A-Z_]+\])/g);
  return (
    <>
      {parts.map((p, i) => {
        const m = p.match(/^\[REDACTED_([A-Z_]+)\]$/);
        if (!m) return <span key={i}>{p}</span>;
        const kind = m[1].toLowerCase().replaceAll("_", " ");
        return (
          <span key={i} className="bar" title={`Removed: ${kind}`} aria-label={`removed ${kind}`}>
            {kind}
          </span>
        );
      })}
    </>
  );
}
