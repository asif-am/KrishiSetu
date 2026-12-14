import { useState, useEffect, useMemo } from "react";
import type { Farm } from "../api";
import type { FarmerProfile } from "../auth/types";
import { api } from "../api";
import type { SprayDecisionResult } from "../api";
import { toTitleCase } from "../utils/format";
import {
  getWmoDetails,
  resolveFarmCoordinates,
  type WeatherCoordinates,
} from "./weatherTelemetry";

export interface HourlyForecastItem {
  time: string;
  temp: string;
  rain: string;
  iconName: string;
  wind: string;
}

export interface DailyForecastItem {
  day: string;
  date: string;
  tempMax: number;
  tempMin: number;
  temp: string;
  rainMm: string;
  iconName: string;
  condition: string;
  rainRisk: boolean;
}

export function useFarmWeather(
  currentFarm: Farm | undefined,
  farmer: FarmerProfile,
  isHindi: boolean
) {
  const currentCoords: WeatherCoordinates = useMemo(
    () => resolveFarmCoordinates(currentFarm, farmer),
    [currentFarm, farmer]
  );

  const [loading, setLoading] = useState(true);
  const [coords, setCoords] = useState<WeatherCoordinates>(currentCoords);
  const [currentWeather, setCurrentWeather] = useState({
    temp: 0,
    feelsLike: 0,
    humidity: 0,
    windSpeed: 0,
    rainMm: 0,
    weatherCode: 1,
  });

  const [hourlyList, setHourlyList] = useState<HourlyForecastItem[]>([]);

  const [weeklyList, setWeeklyList] = useState<DailyForecastItem[]>([]);
  const [spray, setSpray] = useState<SprayDecisionResult | null>(null);

  useEffect(() => {
    setCoords(currentCoords);
  }, [currentCoords]);

  // Local list missed this district. Ask the server to geocode the place
  // name (Open-Meteo geocoding, cached server-side). If that also fails,
  // weather stays empty and the page tells the user to set a farm location.
  useEffect(() => {
    if (coords) return;
    const place = [currentFarm?.village, currentFarm?.district, currentFarm?.state, farmer.village, farmer.district, farmer.state]
      .map((v) => (typeof v === "string" ? v.trim() : ""))
      .filter(Boolean)
      .join(", ");
    if (!place) return;
    let active = true;
    api.weather
      .geocode(place)
      .then((res) => {
        if (!active) return;
        const lat = Number(res?.latitude);
        const lon = Number(res?.longitude);
        if (Number.isFinite(lat) && Number.isFinite(lon) && (lat !== 0 || lon !== 0)) {
          setCoords({
            lat,
            lon,
            name: currentFarm?.name || res.name || "Farm Location",
            locationStr: place,
            state: toTitleCase(currentFarm?.state || farmer.state) || "India",
          });
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [coords, currentFarm?.id, currentFarm?.village, currentFarm?.district, currentFarm?.state, farmer.village, farmer.district, farmer.state]);

  useEffect(() => {
    if (!coords) {
      setLoading(false);
      setCurrentWeather({ temp: 0, feelsLike: 0, humidity: 0, windSpeed: 0, rainMm: 0, weatherCode: 1 });
      setHourlyList([]);
      setWeeklyList([]);
      setSpray(null);
      return;
    }
    let active = true;
    setLoading(true);

    const fetchWeather = async () => {
      try {
        const data = await api.weather.get(coords.lat, coords.lon, isHindi ? "hi" : "en");

        if (!active) return;

        setCurrentWeather({
          temp: data.current.temp,
          feelsLike: data.current.feelsLike,
          humidity: data.current.humidity,
          windSpeed: data.current.windSpeed,
          rainMm: data.current.rainMm,
          weatherCode: data.current.weatherCode,
        });
        setSpray(data.spray ?? null);

        if (data.hourly?.length) {
          const nextHours = data.hourly.slice(0, 10).map((entry) => {
            const date = new Date(entry.dt * 1000);
            const hour = date.getHours();
            const hourNum = hour % 12 === 0 ? 12 : hour % 12;
            const ampm = hour >= 12 ? "PM" : "AM";
            const wmo = getWmoDetails(entry.weatherCode, isHindi);
            return {
              time: `${hourNum} ${ampm}`,
              temp: `${entry.temp}°`,
              rain: `${entry.rainProb}%`,
              iconName: wmo.iconName,
              wind: `${data.current.windSpeed} km/h`,
            };
          });
          setHourlyList(nextHours);
        }

        if (data.daily?.length) {
          const daysOfWeekEn = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
          const daysOfWeekHi = ["रवि", "सोम", "मंगल", "बुध", "गुरु", "शुक्र", "शनि"];
          const daysList = data.daily.slice(0, 7).map((entry, i) => {
            const dateObj = new Date(`${entry.date}T12:00:00`);
            const dayName = isHindi ? daysOfWeekHi[dateObj.getDay()] : daysOfWeekEn[dateObj.getDay()];
                          const wmo = getWmoDetails(entry.weatherCode, isHindi);
              // Rain risk only. Spray safety comes from the API spray decision.
              const rainRisk = entry.rainMm >= 2 || entry.rainProb >= 35;
            return {
              day: i === 0 ? (isHindi ? "आज" : "Today") : i === 1 ? (isHindi ? "कल" : "Tomorrow") : dayName,
              date: `${dateObj.getDate()} ${dateObj.toLocaleString("en-US", { month: "short" })}`,
              tempMax: entry.tempMax,
              tempMin: entry.tempMin,
              temp: `${entry.tempMax}° / ${entry.tempMin}°`,
              rainMm: `${entry.rainMm.toFixed(1)} mm`,
              iconName: wmo.iconName,
              condition: wmo.condition,
              rainRisk,
            };
          });
          setWeeklyList(daysList);
        }
      } catch (err) {
        console.warn("[useFarmWeather] Live fetch failed, using cached fallback:", err);
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchWeather();

    return () => {
      active = false;
    };
  }, [currentFarm?.id, coords?.lat, coords?.lon, isHindi]);

  const currentWmo = getWmoDetails(currentWeather.weatherCode, isHindi);
  // Spray safety comes from the API engine, never from a local rule.
  const isSpraySafeNow = spray ? spray.overallStatus === "SAFE" : false;
  const sprayStatus: "safe" | "warning" | "danger" = spray
    ? spray.overallStatus === "SAFE"
      ? "safe"
      : spray.overallStatus === "UNSAFE"
        ? "danger"
        : "warning"
    : "warning";

  // Daily Temperature Extrema & Hargreaves ET0 Evapotranspiration
  const todayEntry = weeklyList[0];
  const maxTemp = todayEntry?.tempMax ?? null;
  const minTemp = todayEntry?.tempMin ?? null;
  const evapotranspiration =
    todayEntry
      ? Math.max(
          1.8,
          Math.min(8.5, 0.0023 * (currentWeather.temp + 17.8) * Math.sqrt(Math.max(2, maxTemp - minTemp)) * 3.8)
        ).toFixed(1)
      : "—";

  return {
    currentCoords: coords,
    hasWeatherData: Boolean(todayEntry),
    hasCoordinates: coords !== null,
    loading,
    currentWeather,
    currentWmo,
    hourlyList,
    weeklyList,
    isSpraySafeNow,
    spray,
    sprayStatus,
    maxTemp,
    minTemp,
    evapotranspiration,
  };
}
