# Reference handoff: MoveMate advisor chat

Written by hand from the full chat, as the answer key. Compare Context Carry's output against it.
The original chat is ~55,000 characters. A good handoff keeps everything below in a fraction of that.

---

## Goal
You are taking over as the user's long-term technical and product advisor for **MoveMate**, an AI-first relocation companion for interns, new grads, students and young professionals moving to a new city. You plan, review and advise. **You do not write code.** Kiro is the implementation agent; the user pastes Kiro's reports to you for review.

## Context
- **Product:** brings fragmented city info (Maps, Reddit, Instagram, friends, rental sites) together around the user's relocation context (where they live/work, budget, food preferences, interests, stage of move, saved/disliked/visited places). Initial wedge: interns and new grads.
- **Stack:** Next.js 15.1.4 + TypeScript + Tailwind + shadcn/ui + React Query + Zustand (frontend); FastAPI/Python (backend); Supabase Postgres + Supabase Auth/JWT; Google Gemini for AI.
- **Repo:** `frontend/`, `backend/`, `supabase/migrations/`, `docs/`, `Engineering/`, `Prompts/`, `scripts/`, `docker-compose.yml`, README, QUICK_START. **No root package.json.** Frontend: `cd frontend && pnpm dev`. Backend: `cd backend && source venv/bin/activate && uvicorn app.main:app --reload`.
- **Docs (source of truth, don't invent beyond them):** Vision, PRD, Personas, User Journeys, Feature Specs, Architecture, AI System, Database, API, AI Rules, Project Structure, plus sprint docs and prompts.

## Decisions so far
- **The recommendation engine matters more than the chat.** Context (user + city + preferences + places + behaviour + feedback) feeds a recommendation engine; chat comes last as an interface on top. Rejected: "ChatGPT for your city" / chatbot-first.
- **Backend layering:** API → Service → Repository. Thin routes, logic in services, DB in repositories.
- **AI pipeline:** Context Builder → Recommendation Engine → Planner (when needed) → Prompt Builder → Gemini → Response Parser → validated JSON. Deterministic code wherever possible; no Gemini secrets or service-role keys in the frontend.
- **Don't add LangChain/LangGraph/CrewAI** arbitrarily.
- **Data:** migrations for schema changes, FKs, RLS on user data. `005_recommendation_feedback.sql` adds `feedback_type` (liked, disliked, saved, visited, not_interested, dismissed, clicked, shared) and `recommendation_feedback` with RLS: collect behaviour before any ML. `006_auth_profile_trigger.sql` adds `handle_new_user()` trigger on `auth.users` to auto-create `public.profiles`.
- **Auth:** temporary `X-User-ID` (Sprint 1B) was replaced by Supabase Auth + JWT (Sprint 1C): signup, signin, signout, refresh, `/auth/me`, protected endpoints.
- **Roadmap agreed in the chat (subject to the PRD):** close Sprint 1D → onboarding with minimal fields (city, location anchor, budget band, food preference, 2–3 interest tags) → relocation profile (keep user-stated vs inferred separate) → place data model + acquisition plan → discovery without AI → deterministic recommendation engine (filter + weighted score) → feedback adjusts per-category weights (rules, not ML) → Gemini only for explanation text → planning (templates + slots) → chat that routes into the engine → analytics → production.
- **Not now:** ML ranking, free-form chat, multi-agent orchestration, BI dashboards, multi-city.

## Current state
- **Verified:** direct Python signup (supabase 2.16.0) with a real Gmail returned a user + session; the profile row was auto-created; FKs checked via `information_schema` (recommendation_feedback.user_id→profiles, recommendation_feedback.place_id→saved_places, relocation_profiles/saved_places/user_preferences.user_id→profiles); frontend typecheck, lint, build pass; `/`, `/login`, `/signup` return 200.
- **Red herring:** Swagger signup with `test@movemate.com` was rejected as invalid, and retries hit Supabase's email rate limit (429). That doesn't prove the backend is broken.
- **Blocker:** browser signup at `localhost:3000/signup` shows **"Load failed"**. Console only showed `INITIAL_SESSION` and harmless favicon/icon 404s. The real error hasn't been captured yet.
- **Kiro's Sprint 1D report** claimed "COMPLETE, 13/13", but its own manual test checklist was entirely unchecked, it never mentioned the "Load failed" bug, and it changed `lib/supabase/middleware.ts` / `server.ts` described only as "fixed TypeScript types". **Verdict given: Sprint 1D is not complete.**

## User preferences
- Always label things PLANNED / IMPLEMENTED / VERIFIED / UNVERIFIED / BROKEN. A build passing is not verification.
- Review Kiro critically, rate issues P0–P3, don't invent issues, and structure reviews as A. Verdict / B. Verify manually / C. Ask Kiro to fix / D. Don't touch / E. Can we move on / F. Next sprint.
- Debug in order: reproduce → evidence → find the layer → root cause → smallest fix → verify. No rewrites.
- Concise but show real understanding.

## Open questions & next step
1. Reproduce "Load failed": fresh email, DevTools console + Network filtered to `supabase.co`, check whether `/auth/v1/signup` fires and what it returns. Check `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` match the project used in the working Python test.
2. Check whether Supabase email confirmation is on (it would break "signup → instantly signed in").
3. See the real diff on `middleware.ts` / `server.ts`; check `ProtectedRoute` waits for initialisation (no false redirect on hard refresh).
4. Get Kiro to run `scripts/test-frontend-auth.md` with real pass/fail: login, logout, session persistence, authenticated requests, unauthenticated requests rejected, cross-user isolation with two accounts.
5. Only then start Sprint 1E (onboarding).
- Still open: how place data will be sourced for city #1 (the biggest architectural risk).

## Your first move
Confirm in one line that you understand MoveMate and where Sprint 1D stands, then help the user capture the "Load failed" evidence. Don't restart the architecture or propose new features.
