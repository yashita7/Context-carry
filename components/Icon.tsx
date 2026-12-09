// Small inline icon set (stroke icons, 24px grid). No icon library needed.
const PATHS: Record<string, string> = {
  lock: "M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5z",
  scissors: "M6 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm0 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8.1 7.9 20 20M8.1 16.1 20 4",
  code: "m8 7-5 5 5 5m8-10 5 5-5 5",
  ban: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM5.6 5.6l12.8 12.8",
  check: "m5 12.5 4.5 4.5L19 7.5",
  flag: "M5 21V4m0 0h11l-2 4 2 4H5",
  edit: "M4 20h4L19 9l-4-4L4 16v4zm9-13 4 4",
  arrow: "M5 12h14m-6-6 6 6-6 6",
  sparkle: "M12 3v4m0 10v4M3 12h4m10 0h4M6 6l2.5 2.5m7 7L18 18M6 18l2.5-2.5m7-7L18 6",
  paste: "M9 4h6v3H9zM7 5H5v16h14V5h-2",
  send: "M4 12 20 4l-6 16-3-7-7-1z",
  eye: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  plus: "M12 5v14M5 12h14",
  chevron: "m6 9 6 6 6-6",
};

export default function Icon({ name, size = 20 }: { name: keyof typeof PATHS | string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={PATHS[name] || ""} />
    </svg>
  );
}
