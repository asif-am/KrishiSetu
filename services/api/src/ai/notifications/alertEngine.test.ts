import { describe, it, expect, vi } from 'vitest';

vi.mock('../../services/weatherService.js', () => ({
  getWeatherSnapshot: vi.fn(async () => ({
    weather: { source: 'offline-failsafe', current: { temp: 26, rainMm: 0 } },
    spray: { rainFactor: { value: 90 }, windFactor: { value: 5 }, humidityFactor: { value: 95 } },
  })),
  // The real module also exports this; the mock is not used by alert code.
  fetchOpenMeteoWeather: vi.fn(async () => null),
}));
vi.mock('../../services/store.js', () => ({
  db: {
    notifications: { saveDaily: vi.fn(async () => ({ id: 'saved-1' })) },
    recommendations: {
      findByAlertId: vi.fn(async () => null),
      create: vi.fn(async () => ({ id: 'rec-1' })),
    },
  },
}));
vi.mock('../../services/marketService.js', () => ({
  fetchMandiRates: vi.fn(async () => []),
  enrichWithMspAndAnomaly: (r: unknown) => r,
}));
vi.mock('../context/index.js', () => ({
  getFarmContext: vi.fn(async () => ({
    farm: { id: 'farm-1', latitude: 28.98, longitude: 77.7, district: 'Meerut', state: 'Uttar Pradesh' },
    fields: [],
    crops: [],
    soilTests: [],
  })),
}));

import { generateAIFarmAlerts, withDailyUniqueIds, tierFor, prioritizeAlerts, persistDailyAlerts } from './alertEngine.js';
import type { AIFarmAlert } from './alertEngine.js';

import { db } from '../../services/store.js';

const mk = (id: string, type: AIFarmAlert['type'], category: AIFarmAlert['category']): AIFarmAlert => ({
  id,
  type,
  category,
  icon: 'x',
  title: id,
  desc: id,
  badge: id,
  color: '#000',
  priority: 'info',
  tier: 'info',
  timestamp: 'x',
  action: { type: 'ask_ai', label: 'x' },
});

describe('alert daily ids', () => {
  it('adds the day key and keeps one per type per farm per day', () => {
    const out = withDailyUniqueIds(
      [mk('a1', 'alert', 'weather'), mk('a2', 'alert', 'weather'), mk('a3', 'reminder', 'fertilizer')],
      'farm-1',
    );
    expect(out).toHaveLength(2);
    expect(out[0].id).toMatch(/^a1-\d{4}-\d{2}-\d{2}$/);
    expect(out[1].id).toMatch(/^a3-/);
  });
});

describe('alert safety', () => {
  it('makes no weather alert from the offline sample', async () => {
    const alerts = await generateAIFarmAlerts({ ownerId: 'u1', language: 'en' });
    expect(alerts.some((a) => a.category === 'weather' || a.category === 'pest')).toBe(false);
  });

  it('makes no alert when owner is missing', async () => {
    const alerts = await generateAIFarmAlerts({ language: 'en' });
    expect(alerts).toEqual([]);
  });

  it('invented crop names never appear in alerts', async () => {
    const alerts = await generateAIFarmAlerts({ ownerId: 'u1', language: 'en' });
    const text = alerts.map((a) => `${a.title} ${a.desc}`).join(' ');
    expect(text).not.toContain('Tomato');
    expect(text).not.toContain('Wheat & Tomato');
  });
});

describe('alert tiers and priority', () => {
  it('maps priority to tier without guessing', () => {
    expect(tierFor({ ...mk('x', 'alert', 'weather'), priority: 'high' })).toBe('act_now');
    expect(tierFor({ ...mk('x', 'reminder', 'market'), priority: 'medium' })).toBe('plan_today');
    expect(tierFor({ ...mk('x', 'reminder', 'fertilizer'), priority: 'info' })).toBe('info');
  });

  it('sorts act_now first and caps the list at 6', () => {
    const many = Array.from({ length: 8 }, (_, i) =>
      ({ ...mk(`a${i}`, 'reminder', 'fertilizer'), priority: i === 7 ? 'high' : 'info' } as AIFarmAlert));
    const out = prioritizeAlerts(many);
    expect(out).toHaveLength(6);
    expect(out[0].id).toBe('a7');
    expect(out[0].tier).toBe('act_now');
  });

  it('fills a missing tier from priority', () => {
    const legacy = { ...mk('old', 'alert', 'weather'), priority: 'high' } as any;
    delete legacy.tier;
    expect(prioritizeAlerts([legacy])[0].tier).toBe('act_now');
  });
});

describe('alert persistence', () => {
  it('saves once per alert and creates one open recommendation per alert id', async () => {
    vi.mocked(db.notifications.saveDaily).mockClear();
    vi.mocked(db.recommendations.create).mockClear();
    const saved = await persistDailyAlerts('u1', 'farm-1', [mk('a1', 'alert', 'weather')]);
    expect(saved).toBe(1);
    expect(db.notifications.saveDaily).toHaveBeenCalledTimes(1);
    expect(db.recommendations.create).toHaveBeenCalledTimes(1);
    const arg = vi.mocked(db.recommendations.create).mock.calls[0][0] as any;
    expect(arg.excerpt).toBe('a1');
    expect(arg.status).toBe('open');
  });

  it('saves nothing without an owner', async () => {
    expect(await persistDailyAlerts('', 'farm-1', [mk('a1', 'alert', 'weather')])).toBe(0);
  });
});
