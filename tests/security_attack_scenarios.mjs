// Security & Tenant Isolation Attack Scenarios Test Script
// Tests against synthetic accounts: Farmer_A (Tenant A) vs Farmer_B (Tenant B / Attacker)
import http from 'node:http';

const API_BASE = 'http://localhost:4000/api/v1';

async function request(endpoint, options = {}) {
  const url = `${API_BASE}${endpoint}`;
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  const response = await fetch(url, {
    method: options.method || 'GET',
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  const contentType = response.headers.get('content-type') || '';
  let data = null;
  if (contentType.includes('application/json')) {
    data = await response.json().catch(() => null);
  } else {
    data = await response.text().catch(() => null);
  }

  return { status: response.status, data };
}

async function runSecurityAudit() {
  console.log('====================================================');
  console.log('   RUNNING TENANT ISOLATION & ACCESS CONTROL AUDIT  ');
  console.log('====================================================\n');

  const now = Date.now();
  const phoneA = `98${Math.floor(10000000 + Math.random() * 90000000)}`;
  const phoneB = `99${Math.floor(10000000 + Math.random() * 90000000)}`;

  console.log(`[Setup] Registering Synthetic Tenant A (${phoneA})...`);
  const regA = await request('/auth/register', {
    method: 'POST',
    body: {
      phone: phoneA,
      pin: '1234',
      name: 'Farmer Tenant A',
      village: 'Village Alpha',
      district: 'ranchi',
      state: 'jharkhand',
      landAreaAcres: 5.0,
      primaryCrop: 'Wheat',
    },
  });

  if (regA.status !== 201 || !regA.data?.token) {
    console.error('Failed to register Tenant A:', regA);
    return;
  }
  const tokenA = regA.data.token;
  const userAId = regA.data.userId;
  const farmAId = regA.data.initialFarm.id;
  console.log(`Tenant A created: User=${userAId}, Farm=${farmAId}`);

  console.log(`\n[Setup] Registering Synthetic Tenant B (${phoneB})...`);
  const regB = await request('/auth/register', {
    method: 'POST',
    body: {
      phone: phoneB,
      pin: '5678',
      name: 'Farmer Tenant B',
      village: 'Village Beta',
      district: 'patna',
      state: 'bihar',
      landAreaAcres: 3.0,
      primaryCrop: 'Rice',
    },
  });

  if (regB.status !== 201 || !regB.data?.token) {
    console.error('Failed to register Tenant B:', regB);
    return;
  }
  const tokenB = regB.data.token;
  const userBId = regB.data.userId;
  const farmBId = regB.data.initialFarm.id;
  console.log(`Tenant B created: User=${userBId}, Farm=${farmBId}`);

  const findings = [];

  // TEST 1: Tenant B attempting to read Tenant A's Farm via GET /farms/:id (IDOR / BOLA)
  console.log('\n--- Attack Scenario 1: Tenant B requests Tenant A Farm via GET /farms/:id ---');
  const attack1 = await request(`/farms/${farmAId}`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${tokenB}` },
  });
  console.log(`Result: HTTP ${attack1.status}`, attack1.data?.name || attack1.data);
  if (attack1.status === 200 && attack1.data?.id === farmAId) {
    findings.push({
      scenario: 'IDOR_FARM_READ',
      severity: 'CRITICAL',
      status: 'EXPLOITABLE',
      details: 'Tenant B accessed Tenant A farm details without authorization.',
    });
  }

  // TEST 2: Tenant B attempting to list all farms across tenants using ?ownerId=all
  console.log('\n--- Attack Scenario 2: Tenant B lists all farms with ?ownerId=all ---');
  const attack2 = await request('/farms?ownerId=all', {
    method: 'GET',
    headers: { Authorization: `Bearer ${tokenB}` },
  });
  const allFarms = attack2.data?.farms || [];
  const leakedFarmA = allFarms.some((f) => f.id === farmAId);
  console.log(`Result: HTTP ${attack2.status}, returned ${allFarms.length} farms. Contains Tenant A farm: ${leakedFarmA}`);
  if (leakedFarmA) {
    findings.push({
      scenario: 'CROSS_TENANT_FARM_LEAK',
      severity: 'CRITICAL',
      status: 'EXPLOITABLE',
      details: 'Passing ?ownerId=all leaks all farms across all tenants.',
    });
  }

  // TEST 3: Tenant B attempting to delete Tenant A's Farm via DELETE /farms/:id (BOLA Cascade Deletion)
  console.log('\n--- Attack Scenario 3: Tenant B deletes Tenant A Farm via DELETE /farms/:id ---');
  const attack3 = await request(`/farms/${farmAId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${tokenB}` },
  });
  console.log(`Result: HTTP ${attack3.status}`);
  if (attack3.status === 204 || attack3.status === 200) {
    findings.push({
      scenario: 'BOLA_FARM_DELETE',
      severity: 'CRITICAL',
      status: 'EXPLOITABLE',
      details: 'Tenant B successfully deleted Tenant A farm and cascaded records.',
    });
  }

  // TEST 4: Unauthenticated profile overwrite via PUT /auth/profile
  console.log('\n--- Attack Scenario 4: Attacker overwrites Tenant B profile without credentials ---');
  const attack4 = await request('/auth/profile', {
    method: 'PUT',
    body: {
      userId: userBId,
      name: 'Hacked By Attacker',
      village: 'Compromised Village',
    },
  });
  console.log(`Result: HTTP ${attack4.status}`, attack4.data);
  if (attack4.status === 200 && attack4.data?.profile?.name === 'Hacked By Attacker') {
    findings.push({
      scenario: 'UNAUTH_PROFILE_OVERWRITE',
      severity: 'CRITICAL',
      status: 'EXPLOITABLE',
      details: 'PUT /auth/profile accepted body.userId without authentication.',
    });
  }

  // TEST 5: Community post deletion via ?authorId=admin spoofing
  console.log('\n--- Attack Scenario 5: User B creates post; Attacker deletes via ?authorId=admin ---');
  const postB = await request('/community/posts', {
    method: 'POST',
    headers: { Authorization: `Bearer ${tokenB}` },
    body: {
      title: 'Farmer B Important Advisory',
      content: 'This post should only be removable by Farmer B.',
      category: 'general',
      authorName: 'Farmer B',
    },
  });
  const postBId = postB.data?.post?.id;
  console.log(`Created Post B: ID=${postBId}`);

  const attack5 = await request(`/community/posts/${postBId}?authorId=admin`, {
    method: 'DELETE',
  });
  console.log(`Result: HTTP ${attack5.status}`, attack5.data);
  if (attack5.status === 200 && attack5.data?.ok) {
    findings.push({
      scenario: 'PRIVILEGE_ESCALATION_ADMIN_BYPASS',
      severity: 'HIGH',
      status: 'EXPLOITABLE',
      details: 'Query param ?authorId=admin allowed unauthorized post deletion without authentication.',
    });
  }

  console.log('\n====================================================');
  console.log('                 AUDIT SUMMARY                      ');
  console.log('====================================================');
  console.table(findings);
}

runSecurityAudit();
