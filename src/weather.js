// Free weather via Open-Meteo (no API key).
const BALTIMORE = { lat: 39.29, lon: -76.61, label: 'Baltimore' };

export function getPosition() {
  return new Promise((res) => {
    if (!navigator.geolocation) return res(BALTIMORE);
    navigator.geolocation.getCurrentPosition(
      (p) => res({ lat: p.coords.latitude, lon: p.coords.longitude, label: 'Your location' }),
      () => res(BALTIMORE),
      { timeout: 8000, maximumAge: 30 * 60 * 1000 }
    );
  });
}

const CODES = {
  0: ['Clear', '☀️'], 1: ['Mostly clear', '🌤️'], 2: ['Partly cloudy', '⛅'], 3: ['Overcast', '☁️'],
  45: ['Fog', '🌫️'], 48: ['Fog', '🌫️'], 51: ['Drizzle', '🌦️'], 53: ['Drizzle', '🌦️'], 55: ['Drizzle', '🌦️'],
  61: ['Rain', '🌧️'], 63: ['Rain', '🌧️'], 65: ['Heavy rain', '🌧️'], 66: ['Freezing rain', '🌧️'], 67: ['Freezing rain', '🌧️'],
  71: ['Snow', '🌨️'], 73: ['Snow', '🌨️'], 75: ['Heavy snow', '❄️'], 77: ['Snow', '🌨️'],
  80: ['Showers', '🌦️'], 81: ['Showers', '🌧️'], 82: ['Heavy showers', '⛈️'], 85: ['Snow showers', '🌨️'], 86: ['Snow showers', '🌨️'],
  95: ['Thunderstorm', '⛈️'], 96: ['Thunderstorm', '⛈️'], 99: ['Thunderstorm', '⛈️'],
};
export const describe = (code) => CODES[code] || ['—', '🌡️'];

export async function getWeather(pos) {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${pos.lat}&longitude=${pos.lon}` +
    `&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m` +
    `&daily=temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,precipitation_probability_max,weather_code` +
    `&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=auto&forecast_days=16`;
  const r = await fetch(url);
  if (!r.ok) throw new Error('Weather unavailable');
  const d = await r.json();
  const days = d.daily.time.map((date, i) => ({
    date,
    hi: d.daily.temperature_2m_max[i],
    lo: d.daily.temperature_2m_min[i],
    feelsHi: d.daily.apparent_temperature_max[i],
    feelsLo: d.daily.apparent_temperature_min[i],
    rain: d.daily.precipitation_probability_max[i] ?? 0,
    code: d.daily.weather_code[i],
  }));
  return {
    label: pos.label,
    now: {
      temp: d.current.temperature_2m,
      feels: d.current.apparent_temperature,
      code: d.current.weather_code,
      wind: d.current.wind_speed_10m,
    },
    days,
  };
}

// Summarise a day for outfit rules: daytime "feels like" plus rain chance.
export function dayConditions(day) {
  if (!day) return null;
  const feels = Math.round(day.feelsLo * 0.35 + day.feelsHi * 0.65);
  return { feels, rain: day.rain, code: day.code, hi: day.hi, lo: day.lo };
}
