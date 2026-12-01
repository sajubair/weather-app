const cityInput = document.getElementById("cityInput");
const searchBtn = document.getElementById("searchBtn");
const locBtn = document.getElementById("locBtn");
const statusEl = document.getElementById("status");
const weatherCard = document.getElementById("weatherCard");
const themeToggle = document.getElementById("themeToggle");

// ডার্ক/লাইট থিম টগল
themeToggle.addEventListener("click", () => {
  document.body.classList.toggle("dark");
});

// WMO Weather Code থেকে বাংলা অবস্থা
function getWeatherText(code) {
  const map = {
    0: "পরিষ্কার আকাশ ☀️",
    1: "প্রধানত পরিষ্কার 🌤️",
    2: "আংশিক মেঘলা ⛅",
    3: "মেঘলা আকাশ ☁️",
    45: "কুয়াশাচ্ছন্ন 🌫️",
    51: "হালকা গুঁড়ি বৃষ্টি 🌦️",
    61: "হালকা বৃষ্টি 🌧️",
    63: "মাঝারি বৃষ্টি 🌧️",
    65: "ভারী বৃষ্টি ⛈️",
    80: "দমকা বৃষ্টি 🌦️",
    95: "বজ্রসহ বৃষ্টি ⛈️"
  };
  return map[code] || "স্বাভাবিক আবহাওয়া 🌡️";
}

// শহরের নাম থেকে স্থানাঙ্ক ও আবহাওয়া আনা
async function fetchByCity(city) {
  if (!city.trim()) return;
  statusEl.textContent = "লোড হচ্ছে...";
  weatherCard.classList.add("hidden");

  try {
    const geoRes = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`
    );
    const geoData = await geoRes.json();

    if (!geoData.results || geoData.results.length === 0) {
      statusEl.textContent = "শহরটি খুঁজে পাওয়া যায়নি। ইংরেজিতে সঠিক বানান লিখুন।";
      return;
    }

    const place = geoData.results[0];
    const displayName = `${place.name}, ${place.country}`;
    await fetchWeather(place.latitude, place.longitude, displayName);
  } catch (err) {
    statusEl.textContent = "নেটওয়ার্ক সমস্যা হয়েছে। আবার চেষ্টা করুন।";
  }
}

// Latitude & Longitude দিয়ে আবহাওয়া ফেচ + ১০ মিনিট ক্যাশিং
async function fetchWeather(lat, lon, label) {
  const cacheKey = `wx_${lat.toFixed(2)}_${lon.toFixed(2)}`;
  const cached = localStorage.getItem(cacheKey);

  if (cached) {
    const parsed = JSON.parse(cached);
    if (Date.now() - parsed.time < 10 * 60 * 1000) {
      renderWeather(parsed.data, label);
      return;
    }
  }

  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto`;

  const res = await fetch(url);
  const data = await res.json();

  localStorage.setItem(cacheKey, JSON.stringify({ time: Date.now(), data }));
  renderWeather(data, label);
}

// স্ক্রিনে ডেটা দেখানো
function renderWeather(data, label) {
  statusEl.textContent = "";
  weatherCard.classList.remove("hidden");

  document.getElementById("cityName").textContent = label;
  document.getElementById("condition").textContent = getWeatherText(data.current.weather_code);
  document.getElementById("temp").textContent = Math.round(data.current.temperature_2m);
  document.getElementById("feelsLike").textContent = Math.round(data.current.apparent_temperature);
  document.getElementById("humidity").textContent = data.current.relative_humidity_2m;
  document.getElementById("wind").textContent = Math.round(data.current.wind_speed_10m);

  const forecastEl = document.getElementById("forecast");
  forecastEl.innerHTML = "";

  data.daily.time.forEach((dateStr, i) => {
    const max = Math.round(data.daily.temperature_2m_max[i]);
    const min = Math.round(data.daily.temperature_2m_min[i]);
    const desc = getWeatherText(data.daily.weather_code[i]);

    const row = document.createElement("div");
    row.className = "forecast-item";
    row.innerHTML = `<span>${dateStr}</span><span>${desc}</span><strong>${min}° / ${max}°</strong>`;
    forecastEl.appendChild(row);
  });
}

// ইভেন্ট লিসেনার
searchBtn.addEventListener("click", () => fetchByCity(cityInput.value));
cityInput.addEventListener("keypress", (e) => {
  if (e.key === "Enter") fetchByCity(cityInput.value);
});

// বর্তমান লোকেশন বাটন
locBtn.addEventListener("click", () => {
  if (!navigator.geolocation) {
    statusEl.textContent = "আপনার ব্রাউজার লোকেশন সাপোর্ট করে না।";
    return;
  }
  statusEl.textContent = "অবস্থান নির্ণয় করা হচ্ছে...";
  navigator.geolocation.getCurrentPosition(
    (pos) => fetchWeather(pos.coords.latitude, pos.coords.longitude, "আপনার বর্তমান অবস্থান"),
    () => (statusEl.textContent = "লোকেশন পারমিশন পাওয়া যায়নি।")
  );
});

// পেজ লোড হলে ডিফল্ট শহর
fetchByCity("Rajshahi");
                           
