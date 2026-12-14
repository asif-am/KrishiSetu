// Probe STT latency on a given voice base URL with 1s of silence.
// Usage: node scripts/stt_probe.mjs https://harvesta.fly.dev/voice
const base = (process.argv[2] || 'https://harvesta.fly.dev/voice').replace(/\/$/, '');
const samples = 16000;
const buf = Buffer.alloc(44 + samples * 2);
const s = (o, t) => { for (let i = 0; i < t.length; i++) buf[o + i] = t.charCodeAt(i); };
s(0, 'RIFF'); buf.writeUInt32LE(36 + samples * 2, 4); s(8, 'WAVEfmt ');
buf.writeUInt32LE(16, 16, true); buf.writeUInt16LE(1, 20, true); buf.writeUInt16LE(1, 22, true);
buf.writeUInt32LE(16000, 24, true); buf.writeUInt32LE(32000, 28, true);
buf.writeUInt16LE(2, 32, true); buf.writeUInt16LE(16, 34, true);
s(36, 'data'); buf.writeUInt32LE(samples * 2, 40, true);
const payload = JSON.stringify({ audioBase64: buf.toString('base64'), mimeType: 'audio/wav', language: 'en' });
const t0 = Date.now();
const res = await fetch(`${base}/stt`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload });
const body = await res.text();
console.log(`STT status=${res.status} total=${((Date.now() - t0) / 1000).toFixed(2)}s`);
console.log(body.slice(0, 500));
