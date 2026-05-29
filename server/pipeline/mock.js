const MOCK_REPLIES = [
  {
    match: /tell me about yourself|introduce yourself/i,
    text: 'Great opener. Use Present, Past, Future: your current role, one past achievement with a metric, then why this company fits you. Want to practice a 60-second version now?',
  },
  {
    match: /star|behavioral|conflict|challenge/i,
    text: 'Use STAR: Situation in one sentence, Task, Action with what you did, Result with numbers. Pick a story where you owned the outcome. What situation should we draft?',
  },
  {
    match: /system design|scale|database|cache/i,
    text: 'Start by clarifying users, read-write ratio, and latency goals. Sketch clients, API, cache, DB, and async workers. Name one bottleneck and how you would relieve it. Which system should we practice?',
  },
  {
    match: /weather|joke|recipe|football/i,
    text: "I'm your interview tutor — I help with STAR stories, system design, and mock questions. What interview topic should we work on?",
  },
];

export function mockTranscribe() {
  return 'Tell me how to answer tell me about yourself in an interview.';
}

export function mockLlm(userText) {
  const hit = MOCK_REPLIES.find((r) => r.match.test(userText));
  if (hit) return hit.text;
  return 'Focus on one concrete example and a measurable result. Which role are you interviewing for so I can tailor your answer?';
}

export function mockTtsBytes() {
  return null;
}
