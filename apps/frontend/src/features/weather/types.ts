export type ApiError = {
  code: string;
  message: string;
};

export type WeatherLocation = {
  name: string | null;
  country: string | null;
  latitude: number;
  longitude: number;
  timezone: string | null;
};

export type WeatherStatus = {
  code: number;
  key: string;
  label: string;
  icon: string;
};

export type HourlyForecast = {
  time: string | null;
  temperature: number;
  precipitationProbability: number;
  precipitation: number;
  weather: WeatherStatus;
};

export type WeatherToday = {
  location: WeatherLocation;
  current: {
    temperature: number;
    apparentTemperature: number;
    observedAt: string | null;
  };
  temperature: {
    max: number;
    min: number;
  };
  weather: WeatherStatus;
  precipitationProbability: number;
  humidity: number;
  precipitation: number;
  uvIndex: number;
  visibility: number;
  windSpeed: number;
  sunTimes: {
    sunrise: string | null;
    sunset: string | null;
  } | null;
  hourlyForecast: HourlyForecast[];
};

export type DailyForecast = {
  date: string;
  temperature: {
    max: number;
    min: number;
  };
  weather: WeatherStatus;
  precipitationProbability: number;
  sunTimes: {
    sunrise: string | null;
    sunset: string | null;
  } | null;
};

export type WeatherForecast = {
  location: WeatherLocation;
  current: WeatherToday["current"];
  dailyForecast: DailyForecast[];
  hourlyForecast: HourlyForecast[];
};

export type WeatherLocationSearchApiResponse = {
  success: boolean;
  data: WeatherLocation[] | null;
  error?: ApiError | null;
};

export type WeatherLocationResolveApiResponse = {
  success: boolean;
  data: WeatherLocation | null;
  error?: ApiError | null;
};

export type WeatherTodayApiResponse = {
  success: boolean;
  data: WeatherToday | null;
  error?: ApiError | null;
};

export type WeatherForecastApiResponse = {
  success: boolean;
  data: WeatherForecast | null;
  error?: ApiError | null;
};

export type WeatherSpeechSummary = {
  speechText: string;
};

export type WeatherSpeechSummaryApiResponse = {
  success: boolean;
  data: WeatherSpeechSummary | null;
  error?: ApiError | null;
};
