// 설정 및 상태 관리
const API_KEY = "fcea4a39039867ad0658dfa50d6f4e19"; // 여기에 본인의 API KEY 입력
const BASE_URL = "https://api.openweathermap.org/data/2.5";

let isMetric = true; // 섭씨(true) / 화씨(false)
let currentData = null; // 현재 날씨 데이터 저장용

// DOM 요소 선택
const cityInput = document.getElementById("city-input");
const searchBtn = document.getElementById("search-btn");
const geoBtn = document.getElementById("geo-btn");
const unitBtn = document.getElementById("unit-btn");
const mainContent = document.getElementById("main-content");
const messageBox = document.getElementById("message-box");
const bgOverlay = document.getElementById("bg-overlay");

// 모달 및 옷장 관련 요소
const modal = document.getElementById("wardrobe-modal");
const editWardrobeBtn = document.getElementById("edit-wardrobe-btn");
const closeModal = document.querySelector(".close-modal");
const saveWardrobeBtn = document.getElementById("save-wardrobe-btn");
const checklistContainer = document.getElementById("wardrobe-checklist");

// 옷장 아이템 목록 (기준 온도는 섭씨 C)
const CLOTHING_ITEMS = [
    { id: 'padding', name: '패딩', type: 'outer', minTemp: -99, maxTemp: 4 },
    { id: 'coat', name: '코트', type: 'outer', minTemp: 5, maxTemp: 11 },
    { id: 'jacket', name: '자켓/가디건', type: 'outer', minTemp: 12, maxTemp: 16 },
    { id: 'hoodie', name: '후드/맨투맨', type: 'top', minTemp: 10, maxTemp: 19 },
    { id: 'knit', name: '니트', type: 'top', minTemp: 5, maxTemp: 15 },
    { id: 'long_sleeve', name: '긴팔 티셔츠', type: 'top', minTemp: 17, maxTemp: 22 },
    { id: 'short_sleeve', name: '반팔', type: 'top', minTemp: 23, maxTemp: 99 },
    { id: 'jeans', name: '청바지', type: 'bottom', minTemp: -10, maxTemp: 25 },
    { id: 'shorts', name: '반바지', type: 'bottom', minTemp: 25, maxTemp: 99 },
    { id: 'muffler', name: '목도리', type: 'acc', minTemp: -99, maxTemp: 3 }
];

// --- 1. 초기화 및 이벤트 리스너 ---
document.addEventListener("DOMContentLoaded", () => {
    loadWardrobeSettings(); // 로컬스토리지에서 옷장 불러오기
    cityInput.focus();
});

searchBtn.addEventListener("click", () => getWeatherData(cityInput.value));
cityInput.addEventListener("keypress", (e) => {
    if (e.key === "Enter") getWeatherData(cityInput.value);
});
geoBtn.addEventListener("click", getByGeolocation);
unitBtn.addEventListener("click", toggleUnit);

// 옷장 모달 이벤트
editWardrobeBtn.addEventListener("click", () => {
    renderChecklist();
    modal.classList.remove("hidden");
});
closeModal.addEventListener("click", () => modal.classList.add("hidden"));
saveWardrobeBtn.addEventListener("click", saveWardrobe);

// --- 2. API 통신 로직 (Async/Await) ---
async function getWeatherData(city) {
    if (!city) return;
    showLoading();
    
    try {
        const units = isMetric ? 'metric' : 'imperial';
        
        // 1. 현재 날씨 호출
        const weatherRes = await fetch(`${BASE_URL}/weather?q=${city}&appid=${API_KEY}&units=${units}&lang=kr`);
        if (!weatherRes.ok) throw new Error("도시를 찾을 수 없습니다.");
        const weatherData = await weatherRes.json();
        
        // 2. 예보 데이터 호출 (5일/3시간)
        const forecastRes = await fetch(`${BASE_URL}/forecast?q=${city}&appid=${API_KEY}&units=${units}&lang=kr`);
        const forecastData = await forecastRes.json();

        currentData = weatherData; // 상태 저장
        displayWeather(weatherData);
        displayForecast(forecastData);
        updateBackground(weatherData.weather[0].main);

    } catch (error) {
        handleError(error);
    }
}

async function getByGeolocation() {
    if (!navigator.geolocation) {
        alert("브라우저가 위치 정보를 지원하지 않습니다.");
        return;
    }
    showLoading();
    navigator.geolocation.getCurrentPosition(async (position) => {
        const { latitude, longitude } = position.coords;
        const units = isMetric ? 'metric' : 'imperial';
        try {
            const res = await fetch(`${BASE_URL}/weather?lat=${latitude}&lon=${longitude}&appid=${API_KEY}&units=${units}&lang=kr`);
            const data = await res.json();
            getWeatherData(data.name); // 도시 이름으로 전체 로직 재실행
        } catch (e) {
            handleError(new Error("위치 정보를 가져오는 중 오류 발생"));
        }
    }, () => {
        alert("위치 접근 권한이 필요합니다.");
        messageBox.classList.remove("hidden");
    });
}

// --- 3. 비즈니스 로직 (추천 시스템) ---

// A. 하루 모드 계산
function calculateDayMode(temp, weatherId, windSpeed) {
    // 추천 로직은 섭씨 기준으로 계산해야 정확하므로, 화씨일 경우 섭씨로 변환
    let celsiusTemp = isMetric ? temp : (temp - 32) * 5 / 9;

    let score = 0;
    
    // 온도 점수 (쾌적하면 +)
    if (celsiusTemp >= 18 && celsiusTemp <= 25) score += 50;
    else if (celsiusTemp < 5 || celsiusTemp > 30) score -= 30;

    // 날씨 상태 점수
    if (weatherId >= 200 && weatherId <= 622) score -= 60; // 비/눈
    else if (weatherId === 800) score += 40; // 맑음

    // 바람 점수
    if (windSpeed > 5) score -= 20;

    // 결과 판정
    if (score >= 60) {
        return {
            title: "산책하기 완벽한 날! 🌳",
            desc: "날씨가 정말 좋아요. 야외 활동이나 가벼운 산책을 추천해요."
        };
    } else if (score >= 20) {
        return {
            title: "무난한 하루, 카페 추천 ☕",
            desc: "특별히 나쁘지 않은 날씨예요. 창가 자리가 있는 카페에서 여유를 즐겨보세요."
        };
    } else {
        return {
            title: "집콕이 최고야! 🏠",
            desc: "비가 오거나 날씨가 궂어요. 따뜻한 집에서 넷플릭스와 함께하세요."
        };
    }
}

// B. 옷장 추천 로직
function recommendOutfit(temp) {
    // 옷장 데이터는 섭씨 기준이므로, 화씨일 경우 섭씨로 변환해서 비교
    let celsiusTemp = isMetric ? temp : (temp - 32) * 5 / 9;

    const userItems = JSON.parse(localStorage.getItem('myWardrobe')) || CLOTHING_ITEMS.map(i => i.id);
    
    const suitableItems = CLOTHING_ITEMS.filter(item => {
        return userItems.includes(item.id) && celsiusTemp >= item.minTemp && celsiusTemp <= item.maxTemp;
    });

    if (suitableItems.length === 0) return { text: "적절한 옷을 찾지 못했어요 😅", icons: "" };

    const outer = suitableItems.find(i => i.type === 'outer');
    const top = suitableItems.find(i => i.type === 'top');
    const bottom = suitableItems.find(i => i.type === 'bottom');
    const acc = suitableItems.find(i => i.type === 'acc');

    let textParts = [];
    if (outer) textParts.push(outer.name);
    if (top) textParts.push(top.name);
    if (bottom) textParts.push(bottom.name);
    if (acc) textParts.push(acc.name);

    return {
        text: textParts.join(" + "),
        icons: textParts.length > 0 ? getIconHtml(textParts) : ""
    };
}

function getIconHtml(names) {
    return names.map(() => '<i class="fa-solid fa-shirt"></i>').join(" ");
}

// --- 4. UI 렌더링 함수 ---
function displayWeather(data) {
    mainContent.classList.remove("hidden");
    messageBox.classList.add("hidden");

    // 단위 기호 결정 (중요: 여기서 C 또는 F를 붙여줍니다)
    const unitSymbol = isMetric ? "°C" : "°F";
    const speedUnit = isMetric ? "m/s" : "mph";

    // 기본 정보
    document.getElementById("city-name").textContent = data.name;
    document.getElementById("current-date").textContent = new Date().toLocaleDateString('ko-KR');
    document.getElementById("weather-icon").src = `https://openweathermap.org/img/wn/${data.weather[0].icon}@2x.png`;
    
    // 온도 뒤에 단위 기호 추가
    document.getElementById("temperature").textContent = `${Math.round(data.main.temp)}${unitSymbol}`;
    document.getElementById("description").textContent = data.weather[0].description;
    
    // 상세 정보
    document.getElementById("humidity").textContent = `${data.main.humidity}%`;
    document.getElementById("wind-speed").textContent = `${data.wind.speed}${speedUnit}`;
    document.getElementById("feels-like").textContent = `${Math.round(data.main.feels_like)}${unitSymbol}`;

    // 추천 시스템 호출 (데이터 전달)
    const mode = calculateDayMode(data.main.temp, data.weather[0].id, data.wind.speed);
    document.getElementById("mode-title").textContent = mode.title;
    document.getElementById("mode-desc").textContent = mode.desc;

    const outfit = recommendOutfit(data.main.temp);
    document.getElementById("wardrobe-suggestion").textContent = outfit.text;
    document.getElementById("wardrobe-icons").innerHTML = outfit.icons;
}

function displayForecast(data) {
    const container = document.getElementById("forecast-container");
    container.innerHTML = "";
    
    // 단위 기호
    const unitSymbol = isMetric ? "°C" : "°F";

    const dailyData = data.list.filter((reading) => reading.dt_txt.includes("12:00:00"));

    dailyData.forEach(day => {
        const date = new Date(day.dt * 1000);
        const dayName = date.toLocaleDateString('ko-KR', { weekday: 'short' });
        const temp = Math.round(day.main.temp);
        const icon = day.weather[0].icon;

        const card = document.createElement("div");
        card.classList.add("forecast-card");
        // 예보 카드 온도에도 단위 추가
        card.innerHTML = `
            <p>${dayName}</p>
            <img src="https://openweathermap.org/img/wn/${icon}.png" alt="icon">
            <p>${temp}${unitSymbol}</p>
        `;
        container.appendChild(card);
    });
}

function updateBackground(weatherMain) {
    bgOverlay.className = ""; 
    if (weatherMain === "Clear") bgOverlay.classList.add("bg-clear");
    else if (weatherMain === "Clouds") bgOverlay.classList.add("bg-clouds");
    else if (weatherMain === "Rain" || weatherMain === "Drizzle" || weatherMain === "Thunderstorm") bgOverlay.classList.add("bg-rain");
    else if (weatherMain === "Snow") bgOverlay.classList.add("bg-snow");
    else bgOverlay.classList.add("bg-default");
}

// --- 5. 유틸리티 및 옷장 관리 ---
function toggleUnit() {
    isMetric = !isMetric;
    // 버튼 텍스트도 현재 상태에 맞게 변경
    unitBtn.textContent = isMetric ? "→ °F로 변환" : "→ °C로 변환";
    if (currentData) getWeatherData(currentData.name); 
}

function showLoading() {
    messageBox.textContent = "날씨 정보를 가져오는 중...";
    messageBox.classList.remove("hidden");
    mainContent.classList.add("hidden");
}

function handleError(err) {
    console.error(err);
    messageBox.textContent = `오류 발생: ${err.message}`;
    messageBox.classList.remove("hidden");
    mainContent.classList.add("hidden");
}

// 옷장 설정 로드 및 저장
function loadWardrobeSettings() {
    if (!localStorage.getItem('myWardrobe')) {
        const allIds = CLOTHING_ITEMS.map(i => i.id);
        localStorage.setItem('myWardrobe', JSON.stringify(allIds));
    }
}

function renderChecklist() {
    checklistContainer.innerHTML = "";
    const userItems = JSON.parse(localStorage.getItem('myWardrobe')) || [];
    
    CLOTHING_ITEMS.forEach(item => {
        const div = document.createElement("div");
        const isChecked = userItems.includes(item.id) ? "checked" : "";
        div.innerHTML = `
            <label>
                <input type="checkbox" value="${item.id}" ${isChecked}> ${item.name} (${item.minTemp}~${item.maxTemp}°C)
            </label>
        `;
        checklistContainer.appendChild(div);
    });
}

function saveWardrobe() {
    const checkboxes = checklistContainer.querySelectorAll("input[type='checkbox']");
    const selected = Array.from(checkboxes).filter(cb => cb.checked).map(cb => cb.value);
    
    localStorage.setItem('myWardrobe', JSON.stringify(selected));
    modal.classList.add("hidden");
    
    if (currentData) {
        const outfit = recommendOutfit(currentData.main.temp);
        document.getElementById("wardrobe-suggestion").textContent = outfit.text;
    }
    alert("옷장이 저장되었습니다!");
}