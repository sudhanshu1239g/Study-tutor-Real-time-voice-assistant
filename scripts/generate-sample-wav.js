/**
 * Generates docs/sample-input.wav (sine tone placeholder).
 * Replace with a real voice recording for submission; README documents expected transcript.
 */
import { writeFileSync, mkdirSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const outDir = join(__dirname, '..', 'docs');
mkdirSync(outDir, { recursive: true });

const sampleRate = 16000;
const durationSec = 2;
const freq = 440;
const samples = sampleRate * durationSec;
const data = Buffer.alloc(44 + samples * 2);

data.write('RIFF', 0);
data.writeUInt32LE(36 + samples * 2, 4);
data.write('WAVE', 8);
data.write('fmt ', 12);
data.writeUInt32LE(16, 16);
data.writeUInt16LE(1, 20);
data.writeUInt16LE(1, 22);
data.writeUInt32LE(sampleRate, 24);
data.writeUInt32LE(sampleRate * 2, 28);
data.writeUInt16LE(2, 32);
data.writeUInt16LE(16, 34);
data.write('data', 36);
data.writeUInt32LE(samples * 2, 40);

for (let i = 0; i < samples; i++) {
  const t = i / sampleRate;
  const v = Math.sin(2 * Math.PI * freq * t) * 0.2;
  data.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
}

writeFileSync(join(outDir, 'sample-input-placeholder.wav'), data);
console.log('Wrote docs/sample-input-placeholder.wav (replace with spoken sample for demo)');
