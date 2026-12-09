// The hero's one animated moment: a chat being cleaned up and packed into a handoff.
// Pure CSS animation (see .demo in globals.css); it stays still for people who prefer reduced motion.
export default function HeroDemo() {
  return (
    <div className="demo" aria-label="Example: a chat with an API key and a password gets cleaned and packed into a short handoff">
      <div className="demo-window">
        <div className="demo-top">
          <span className="dot-r" /><span className="dot-y" /><span className="dot-g" />
          <span className="demo-title">chat with ChatGPT · 214 messages</span>
        </div>
        <div className="demo-body">
          <p className="msg you">
            my key is <span className="secret s1"><span className="raw">sk-proj-8fKq…Zt2</span></span>, bug is in{" "}
            <span className="keep k1">lib/auth.ts</span>
          </p>
          <p className="msg ai dropped">Use Firebase, it&apos;s quicker to start.</p>
          <p className="msg you">
            no, switch to <span className="keep k2">Supabase</span>. need SQL joins
          </p>
          <p className="msg you">
            db password <span className="secret s2"><span className="raw">hunter2-prod</span></span>, demo is{" "}
            <span className="keep k3">Friday</span>
          </p>
        </div>
      </div>

      <div className="demo-handoff">
        <div className="demo-handoff-head">
          <span className="badge-ok">Handoff ready</span>
          <span className="demo-stat">94% shorter</span>
        </div>
        <p><strong>Goal</strong> habit tracker, Next.js + Supabase</p>
        <p><strong>Ruled out</strong> Firebase (needs SQL joins)</p>
        <p><strong>Next</strong> fix bug in lib/auth.ts before Friday</p>
      </div>
    </div>
  );
}
