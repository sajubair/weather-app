const cityInput = document.getElementById("cityInput");
const searchBtn = document.getElementById("searchBtn");
const locBtn = document.getElementById("locBtn");
const suggestionsList = document.getElementById("suggestionsList");
const statusEl = document.getElementById("status");
const weatherCard = document.getElementById("weatherCard");
const themeToggle = document.getElementById("themeToggle");
const trackBadge = document.getElementById("trackBadge");

let debounceTimer = null;
let watchId = null;
let lastTrackedCoords = null;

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

// দুই স্থানাঙ্কের দূরত্ব (কিলোমিটারে)
function getDistanceKm(lat1, lon1, lat2, lon2) {
  const toRad = (v) => (v * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// অটো-সাজেশন লিস্ট লুকানো
function hideSuggestions() {
  suggestionsList.classList.add("hidden");
  suggestionsList.innerHTML = "";
}

// টাইপ করার সাথে সাথে শহরের লিস্ট আনা
async function searchSuggestions(query) {
  const trimmed = query.trim();
  if (trimmed.length < 2) {
    hideSuggestions();
    return;
  }

  try {
    const res = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(trimmed)}&count=6&language=en&format=json`
    );
    const data = await res.json();

    if (!data.results || data.results.length === 0) {
      hideSuggestions();
      return;
    }

    suggestionsList.innerHTML = "";
    data.results.forEach((place) => {
      const subParts = [place.admin1, place.country].filter(Boolean);
      const li = document.createElement("li");
      li.className = "suggestion-item";
      li.innerHTML = `
        <div>
          <strong>${place.name}</strong>
          <div class="suggestion-sub">${subParts.join(", ")}</div>
        </div>
        <span class="suggestion-sub">${place.latitude.toFixed(1)}°, ${place.longitude.toFixed(1)}°</span>
      `;

      li.addEventListener("click", () => {
        stopLocationTracking();
        cityInput.value = place.name;
        hideSuggestions();
        const label = `${place.name}, ${place.country || ""}`.replace(/,\s*$/, "");
        fetchWeather(place.latitude, place.longitude, label);
      });

      suggestionsList.appendChild(li);
    });

    suggestionsList.classList.remove("hidden");
  } catch (err) {
    hideSuggestions();
  }
}

// শহরের নাম লিখে সার্চ বাটন বা Enter চাপলে
async function fetchByCity(city) {
  if (!city.trim()) return;
  stopLocationTracking();
  hideSuggestions();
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
    const displayName = `${place.name}, ${place.country || ""}`.replace(/,\s*$/, "");
    await fetchWeather(place.latitude, place.longitude, displayName);
  } catch (err) {
    statusEl.textContent = "নেটওয়ার্ক সমস্যা হয়েছে। আবার চেষ্টা করুন।";
  }
}

// Latitude & Longitude দিয়ে আবহাওয়া ফেচ + ১০ মিনিট ক্যাশিং
async function fetchWeather(lat, lon, label, forceRefresh = false) {
  const cacheKey = `wx_${lat.toFixed(2)}_${lon.toFixed(2)}`;
  const cached = localStorage.getItem(cacheKey);

  if (!forceRefresh && cached) {
    const parsed = JSON.parse(cached);
    if (Date.now() - parsed.time < 10 * 60 * 1000) {
      renderWeather(parsed.data, label);
      return;
    }
  }

  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto`;

    const res = await fetch(url);
    const data = await res.json();

    localStorage.setItem(cacheKey, JSON.stringify({ time: Date.now(), data }));
    renderWeather(data, label);
  } catch (err) {
    statusEl.textContent = "আবহাওয়ার ডেটা আনা যায়নি। আবার চেষ্টা করুন।";
  }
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

// লোকেশন পারমিশন চেয়ে লাইভ ট্র্যাকিং শুরু করা
function startLocationTracking() {
  if (!navigator.geolocation) {
    statusEl.textContent = "আপনার ব্রাউজার লোকেশন সাপোর্ট করে না।";
    return;
  }

  if (watchId !== null) {
    stopLocationTracking();
    statusEl.textContent = "লাইভ লোকেশন ট্র্যাকিং বন্ধ করা হয়েছে।";
    return;
  }

  statusEl.textContent = "লোকেশন পারমিশন ও অবস্থান নেওয়া হচ্ছে...";
  locBtn.classList.add("active-loc");
  trackBadge.classList.remove("hidden");
  lastTrackedCoords = null;

  watchId = navigator.geolocation.watchPosition(
    (pos) => {
      const { latitude, longitude } = pos.coords;
      const shouldUpdate =
        !lastTrackedCoords ||
        getDistanceKm(lastTrackedCoords.lat, lastTrackedCoords.lon, latitude, longitude) >= 2;

      if (shouldUpdate) {
        lastTrackedCoords = { lat: latitude, lon: longitude };
        fetchWeather(latitude, longitude, "বর্তমান অবস্থান (ট্র্যাকিং)", true);
      }
    },
    (err) => {
      stopLocationTracking();
      if (err.code === err.PERMISSION_DENIED) {
        statusEl.textContent = "লোকেশন পারমিশন দেওয়া হয়নি। ব্রাউজার সেটিংস থেকে Location Allow করুন।";
      } else {
        statusEl.textContent = "বর্তমান অবস্থান নির্ণয় করা যায়নি।";
      }
    },
    {
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 60000
    }
  );
}

// লোকেশন ট্র্যাকিং বন্ধ করা
function stopLocationTracking() {
  if (watchId !== null) {
    navigator.geolocation.clearWatch(watchId);
    watchId = null;
  }
  locBtn.classList.remove("active-loc");
  trackBadge.classList.add("hidden");
}

// ইনপুট ও সার্চ ইভেন্ট
cityInput.addEventListener("input", (e) => {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    searchSuggestions(e.target.value);
  }, 250);
});

searchBtn.addEventListener("click", () => fetchByCity(cityInput.value));
cityInput.addEventListener("keypress", (e) => {
  if (e.key === "Enter") fetchByCity(cityInput.value);
});

// বাইরে ক্লিক করলে সাজেশন লিস্ট বন্ধ হবে
document.addEventListener("click", (e) => {
  if (!e.target.closest(".search-wrapper")) {
    hideSuggestions();
  }
});

// লোকেশন বাটন
locBtn.addEventListener("click", startLocationTracking);

// পেজ লোড হলে ডিফল্ট শহর (চাইলে শুরুতেই startLocationTracking() চালু করতে পারেন)
fetchByCity("Rajshahi");
