// Example chat for the "Try an example" button. It includes a fake key on purpose,
// so people can watch it get removed.
export const SAMPLE_CHAT = `You said:
I'm building a habit tracker for college students. Next.js frontend. Should I use Firebase or Supabase for the backend?
ChatGPT said:
Both work. Firebase is quicker to start; Supabase gives you Postgres and SQL.
You said:
Let's go with Firebase.
ChatGPT said:
Great. Here's the config:
\`\`\`js
const firebaseConfig = { apiKey: "\u0041IzaSyD-EXAMPLEKEY1234567890abcdefghijk", projectId: "habits-jiit" };
\`\`\`
You said:
Actually no, switch to Supabase. I need SQL joins for the streak leaderboard and my teammate already knows Postgres.
ChatGPT said:
Makes sense. Firebase dropped. Supabase table:
\`\`\`sql
create table habits (id uuid primary key default gen_random_uuid(), user_id uuid references auth.users, name text not null, created_at timestamptz default now());
\`\`\`
You said:
Also keep answers short, I hate long explanations. And no Tailwind, we're using plain CSS modules.
ChatGPT said:
Noted.
You said:
Add a check_ins table.
ChatGPT said:
\`\`\`sql
create table check_ins (id uuid primary key default gen_random_uuid(), habit_id uuid references habits on delete cascade, day date not null, unique (habit_id, day));
\`\`\`
You said:
The streak query is slow with 50k rows. Deadline is Friday 12 Dec for the demo.
ChatGPT said:
Add an index: create index on check_ins (habit_id, day desc);
You said:
Done, it's fast now. Next I want push reminders at 9pm IST. Should I use a cron job?
ChatGPT said:
You could use Supabase scheduled functions (pg_cron) or Vercel Cron.
You said:
Let's figure that out next time.`;

/** Best guess at which app a pasted chat came from, for display only. */
export function detectSource(text: string): string | null {
  if (/^\s*chatgpt said:?\s*$/im.test(text)) return "ChatGPT";
  if (/^\s*gemini said:?\s*$/im.test(text) || /^\s*show thinking\s*$/im.test(text)) return "Gemini";
  if (/claude can make mistakes/i.test(text)) return "Claude";
  return null;
}
