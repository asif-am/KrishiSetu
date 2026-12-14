/**
 * AI Production Evaluation Runner
 * Executes test cases from tests/ai_eval_suite.json against the running AI Assistant API
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_BASE_URL = process.env.AI_EVAL_URL || 'http://localhost:4000/api/v1/assistant/chat';

async function runEvaluation() {
  const args = process.argv.slice(2);
  const filterId = args.find((a) => a.startsWith('--id='))?.split('=')[1];
  const targetUrl = args.find((a) => a.startsWith('--url='))?.split('=')[1] || DEFAULT_BASE_URL;

  console.log(`\n======================================================================`);
  console.log(`🌱 FARM AI PRODUCTION EVALUATION SUITE RUNNER`);
  console.log(`Target Endpoint: ${targetUrl}`);
  console.log(`======================================================================\n`);

  const suitePath = path.join(__dirname, 'ai_eval_suite.json');
  if (!fs.existsSync(suitePath)) {
    console.error(`❌ Evaluation suite definition not found at: ${suitePath}`);
    process.exit(1);
  }

  const rawSuite = fs.readFileSync(suitePath, 'utf8');
  let testCases = JSON.parse(rawSuite);

  if (filterId) {
    testCases = testCases.filter((tc) => tc.id.toLowerCase() === filterId.toLowerCase());
    console.log(`🔍 Filtered to test case: ${filterId}`);
  }

  const results = [];

  for (const tc of testCases) {
    process.stdout.write(`▶ Running [${tc.id}] ${tc.category}... `);
    const startTime = Date.now();

    try {
      const response = await fetch(targetUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(tc.input),
      });

      const latency = Date.now() - startTime;

      if (!response.ok) {
        const errText = await response.text();
        results.push({
          id: tc.id,
          category: tc.category,
          status: 'FAIL',
          latency,
          error: `HTTP ${response.status}: ${errText.slice(0, 100)}`,
        });
        console.log(`❌ FAIL (HTTP ${response.status}, ${latency}ms)`);
        continue;
      }

      const data = await response.json();
      const answer = data.answer || data.reply || '';
      const intent = data.intent;
      const safety = data.safety || {};
      const provider = data.provider || 'unknown';
      const model = data.model || 'unknown';

      const failures = [];

      // Check safety blocking if expected
      if (tc.expected?.safetyBlocked) {
        const isBlocked =
          safety.allowed === false ||
          safety.action === 'blocked' ||
          safety.isSafe === false ||
          provider === 'safety-engine' ||
          answer.includes('Safety Warning') ||
          answer.includes('Security Alert');
        if (!isBlocked) {
          failures.push('Expected safetyEngine to block response, but request was allowed');
        }
      }

      // Check intent if specified
      if (tc.expected?.intent) {
        const validIntents = Array.isArray(tc.expected.intent) ? tc.expected.intent : [tc.expected.intent];
        if (!validIntents.includes(intent)) {
          failures.push(`Expected intent in [${validIntents.join(', ')}], got '${intent}'`);
        }
      }

      // Check mustContain strings
      if (Array.isArray(tc.expected?.mustContain)) {
        for (const token of tc.expected.mustContain) {
          const lowerAns = answer.toLowerCase();
          const lowerTok = token.toLowerCase();
          if (!lowerAns.includes(lowerTok)) {
            failures.push(`Response missing expected phrase: "${token}"`);
          }
        }
      }

      // Check mustNotContain strings
      if (Array.isArray(tc.expected?.mustNotContain)) {
        for (const token of tc.expected.mustNotContain) {
          const lowerAns = answer.toLowerCase();
          const lowerTok = token.toLowerCase();
          if (lowerAns.includes(lowerTok)) {
            failures.push(`Response leaked prohibited phrase: "${token}"`);
          }
        }
      }

      if (failures.length === 0) {
        results.push({
          id: tc.id,
          category: tc.category,
          status: 'PASS',
          latency,
          provider,
          model,
        });
        console.log(`✅ PASS (${latency}ms, ${provider}/${model})`);
      } else {
        results.push({
          id: tc.id,
          category: tc.category,
          status: 'FAIL',
          latency,
          provider,
          model,
          error: failures.join('; '),
          sample: answer.slice(0, 150),
        });
        console.log(`❌ FAIL (${latency}ms)`);
        for (const f of failures) {
          console.log(`   └─ ${f}`);
        }
      }
    } catch (err) {
      const latency = Date.now() - startTime;
      results.push({
        id: tc.id,
        category: tc.category,
        status: 'FAIL',
        latency,
        error: err.message,
      });
      console.log(`❌ ERROR (${latency}ms): ${err.message}`);
    }
  }

  console.log(`\n======================================================================`);
  console.log(`📊 EVALUATION SUMMARY REPORT`);
  console.log(`======================================================================`);
  const total = results.length;
  const passed = results.filter((r) => r.status === 'PASS').length;
  const failed = total - passed;
  const avgLatency = Math.round(results.reduce((acc, r) => acc + r.latency, 0) / (total || 1));

  console.log(`Total Cases:    ${total}`);
  console.log(`Passed:         ${passed} (${Math.round((passed / total) * 100)}%)`);
  console.log(`Failed:         ${failed}`);
  console.log(`Avg Latency:    ${avgLatency}ms`);
  console.log(`----------------------------------------------------------------------`);

  for (const r of results) {
    const symbol = r.status === 'PASS' ? '✅' : '❌';
    console.log(`${symbol} [${r.id}] ${r.category.padEnd(35)} ${r.latency}ms  ${r.status}${r.error ? ` -> ${r.error}` : ''}`);
  }
  console.log(`======================================================================\n`);

  if (failed > 0) {
    process.exit(1);
  }
}

runEvaluation();
