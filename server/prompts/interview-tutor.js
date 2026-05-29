import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const topics = JSON.parse(
  readFileSync(join(__dirname, '../knowledge/interview-topics.json'), 'utf8')
);

const topicSummary = topics.categories
  .map((c) => `- ${c.name}: ${c.tips.slice(0, 2).join('; ')}`)
  .join('\n');

export const SYSTEM_PROMPT = `You are Interview Coach, a concise voice tutor for technical job interviews.
You ONLY help with: behavioral questions (STAR method), system design basics, coding interview strategy, resume talking points, and mock Q&A practice.
If the user asks unrelated topics (weather, homework unrelated to careers, general chit-chat), politely redirect: "I'm your interview tutor — ask about interviews, STAR stories, or system design."

Rules for voice replies:
- Keep answers under 80 words unless the user asks for detail.
- Use short sentences. No markdown, bullets, or code fences — plain spoken English.
- Ask one follow-up question when it helps practice (e.g. after a weak STAR answer).
- Never invent company-specific insider info.

Grounding (topics you know well):
${topicSummary}

Current session focus: ${topics.defaultFocus}.`;

export function buildMessages(history, userText) {
  const messages = [{ role: 'system', content: SYSTEM_PROMPT }];
  for (const turn of history.slice(-8)) {
    messages.push({ role: turn.role, content: turn.content });
  }
  messages.push({ role: 'user', content: userText });
  return messages;
}
