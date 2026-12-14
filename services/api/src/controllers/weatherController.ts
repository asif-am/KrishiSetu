import type { Request, Response } from 'express';
import { evaluateSprayFeasibility } from '../services/sprayWindowEngine.js';
import { geocodePlace, getWeatherSnapshot, wmoCodeToCondition } from '../services/weatherService.js';
import { ExpressError } from '../utils/ExpressError.js';

export const weatherController = {
  async geocode(req: Request, res: Response) {
    const place = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!place) {
      return res.status(400).json({ ok: false, error: 'Place name (q) is required.' });
    }
    const found = await geocodePlace(place);
    if (!found) {
      return res.status(404).json({ ok: false, error: 'Place not found.' });
    }
    res.json({ ok: true, ...found });
  },

  async getForecast(req: Request, res: Response) {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    const lang = typeof req.query.lang === 'string' ? req.query.lang : 'en';

    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      throw new ExpressError(400, 'Valid latitude and longitude are required.', 'BAD_REQUEST');
    }

    const { weather, spray } = await getWeatherSnapshot(lat, lon);
    res.json({
      ...weather,
      current: { ...weather.current, condition: wmoCodeToCondition(weather.current.weatherCode, lang) },
      daily: weather.daily.map((day) => ({ ...day, condition: wmoCodeToCondition(day.weatherCode, lang) })),
      spray,
    });
  },

  async evaluateSprayPost(req: Request, res: Response) {
    const body = req.body || {};
    const crop = body.crop || 'Field Crops';
    let current = body.current;
    let hourly = body.hourly || [];

    if (!current && body.lat && body.lon) {
      try {
        // Same cached snapshot as the weather screen, so both give one decision.
        const { weather } = await getWeatherSnapshot(Number(body.lat), Number(body.lon));
        current = weather.current;
        hourly = weather.hourly;
      } catch {
        current = { temp: 25, windSpeed: 10, humidity: 60, rainProb: 10 };
      }
    }

    if (!current) {
      current = {
        temp: typeof body.temp === 'number' ? body.temp : 25,
        windSpeed: typeof body.windSpeed === 'number' ? body.windSpeed : 10,
        humidity: typeof body.humidity === 'number' ? body.humidity : 60,
        rainProb: typeof body.rainProb === 'number' ? body.rainProb : 10,
      };
    }

    res.json({ ok: true, decision: evaluateSprayFeasibility(current, hourly, crop) });
  },

  async evaluateSprayGet(req: Request, res: Response) {
    const lat = Number(req.query.lat) || 28.9845;
    const lon = Number(req.query.lon) || 77.7064;

    const { spray } = await getWeatherSnapshot(lat, lon);
    res.json({ ok: true, decision: spray });
  },
};
