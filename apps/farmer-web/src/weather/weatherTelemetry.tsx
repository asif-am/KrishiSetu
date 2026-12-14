import React from "react";
import {
  Sun,
  CloudSun,
  CloudFog,
  CloudDrizzle,
  CloudRain,
  Snowflake,
  CloudLightning,
  Moon,
} from "lucide-react";
import type { Farm } from "../api";
import type { FarmerProfile } from "../auth/types";
import { DISTRICT_COORDINATES } from "../constants/districtCoordinates";
import { formatLocationParts, toTitleCase } from "../utils/format";

export type WeatherCoordinates = {
  lat: number;
  lon: number;
  name: string;
  locationStr: string;
  state: string;
} | null;

export function getWmoDetails(code: number, isHindi: boolean): { iconName: string; condition: string } {
  if (code === 0) return { iconName: "sun", condition: isHindi ? "साफ आसमान" : "Clear Sky" };
  if (code <= 3) return { iconName: "cloud-sun", condition: isHindi ? "आंशिक बादल" : "Partly Cloudy" };
  if (code <= 48) return { iconName: "cloud-fog", condition: isHindi ? "कोहरा व धुंध" : "Foggy" };
  if (code <= 55) return { iconName: "cloud-drizzle", condition: isHindi ? "हल्की बूंदाबांदी" : "Light Drizzle" };
  if (code <= 65) return { iconName: "cloud-rain", condition: isHindi ? "वर्षा" : "Rain" };
  if (code <= 77) return { iconName: "snowflake", condition: isHindi ? "हिमपात" : "Snow" };
  if (code <= 82) return { iconName: "cloud-rain", condition: isHindi ? "तेज फुहार" : "Showers" };
  return { iconName: "cloud-lightning", condition: isHindi ? "गरज के साथ वर्षा" : "Thunderstorm" };
}

export function renderWeatherIcon(iconName: string, size = 20, color?: string): React.ReactElement {
  switch (iconName) {
    case "sun":
      return <Sun size={size} color={color || "#f59e0b"} />;
    case "cloud-sun":
      return <CloudSun size={size} color={color || "#f59e0b"} />;
    case "cloud-fog":
      return <CloudFog size={size} color={color || "#94a3b8"} />;
    case "cloud-drizzle":
      return <CloudDrizzle size={size} color={color || "#38bdf8"} />;
    case "cloud-rain":
      return <CloudRain size={size} color={color || "#2563eb"} />;
    case "snowflake":
      return <Snowflake size={size} color={color || "#60a5fa"} />;
    case "cloud-lightning":
      return <CloudLightning size={size} color={color || "#eab308"} />;
    case "moon":
      return <Moon size={size} color={color || "#a855f7"} />;
    default:
      return <Sun size={size} color={color || "#f59e0b"} />;
  }
}

export function resolveFarmCoordinates(
  currentFarm: Farm | undefined,
  farmer: FarmerProfile
): WeatherCoordinates {
  if (currentFarm?.latitude && currentFarm?.longitude) {
    return {
      lat: currentFarm.latitude,
      lon: currentFarm.longitude,
      name: currentFarm.name,
      locationStr:
        formatLocationParts([currentFarm.village, currentFarm.district, currentFarm.state], ", ") ||
        toTitleCase(currentFarm.district) ||
        "Farm Location",
      state: toTitleCase(currentFarm.state || farmer.state) || "India",
    };
  }

  if (currentFarm?.district) {
    const key = currentFarm.district.toLowerCase().trim();
    const distCoord = DISTRICT_COORDINATES[key];
    if (distCoord) {
      return {
        lat: distCoord.lat,
        lon: distCoord.lon,
        name: currentFarm.name,
        locationStr: formatLocationParts([currentFarm.village, currentFarm.district, currentFarm.state], ", "),
        state: toTitleCase(currentFarm.state || farmer.state) || "India",
      };
    }
  }

  const profKey = (farmer.district?.toLowerCase() || "").trim();
  const profCoord = DISTRICT_COORDINATES[profKey];
  if (profCoord) {
    return {
      lat: profCoord.lat,
      lon: profCoord.lon,
      name: currentFarm?.name || profCoord.name,
      locationStr: formatLocationParts([farmer.village, farmer.district, farmer.state], ", ") || profCoord.name,
      state: profCoord.state,
    };
  }

  // Never guess a place. Unknown district means no coordinates for now.
  if (farmer.latitude && farmer.longitude) {
    return {
      lat: farmer.latitude,
      lon: farmer.longitude,
      name: currentFarm?.name || "Farm Location",
      locationStr: formatLocationParts([farmer.village, farmer.district, farmer.state], ", ") || "Farm Location",
      state: toTitleCase(farmer.state) || "India",
    };
  }
  return null;
}
