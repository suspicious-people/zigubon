import { describe, expect, it } from "vitest";
import {
  buildWeatherClarifyActions,
  resolveRepresentativeWeatherLocation,
} from "@/features/main/components/chatbot/ui/chatbot.weather-ui";
import type { WeatherLocation } from "@/features/weather/types";

const gangnamA: WeatherLocation = {
  name: "강남",
  country: "대한민국",
  latitude: 37.4979,
  longitude: 127.0276,
  timezone: "Asia/Seoul",
};

const gangnamB: WeatherLocation = {
  name: "강남",
  country: "대한민국",
  latitude: 37.5172,
  longitude: 127.0473,
  timezone: "Asia/Seoul",
};

describe("chatbot weather UI", () => {
  it("removes duplicate weather choices with the same displayed identity", () => {
    const actions = buildWeatherClarifyActions("강남의 날씨", [
      gangnamA,
      gangnamB,
    ]);

    expect(actions).toHaveLength(1);
    expect(actions[0]?.label).toBe("강남 · 대한민국 · Asia/Seoul");
  });

  it("treats duplicate displayed identities as one representative location", () => {
    expect(
      resolveRepresentativeWeatherLocation("강남", [gangnamA, gangnamB]),
    ).toMatchObject(gangnamA);
  });
});
