// Measure the voice turn on a base URL: text-to-speech, then speech-to-text.
// Usage: node scripts/voice_probe.mjs https://harvesta.fly.dev/voice
const base = (process.argv[2] || 'https://harvesta.fly.dev/voice').replace(/\/$/, '');

async function tts(label, text) {
  const t0 = Date.now();
  const res = await fetch(`${base}/tts`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, language: 'en', mode: 'online' }),
  });
  const body = await res.json();
  console.log(`${label}: ${res.status} in ${((Date.now() - t0) / 1000).toFixed(2)}s provider=${body.provider || '-'} bytes=${(body.audioBase64 || '').length}`);
  return body;
}

const first = await tts('TTS first sentence  ', 'Your wheat crop needs water today.');
const second = await tts('TTS second sentence ', 'The weather is clear and the wind is low.');
await tts('TTS same as first   ', 'Your wheat crop needs water today.');

// STT on the audio we just made (a real spoken sentence), if we got any.
if (first.audioBase64) {
  const t0 = Date.now();
  const res = await fetch(`${base}/stt`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ audioBase64: first.audioBase64, mimeType: first.mimeType || 'audio/mpeg', language: 'en' }),
  });
  const body = await res.json().catch(() => ({}));
  console.log(`STT of that audio   : ${res.status} in ${((Date.now() - t0) / 1000).toFixed(2)}s text=${JSON.stringify(body.text || '').slice(0, 80)}`);
}
