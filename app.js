// JMA API Endpoints
const AREA_URL = 'https://www.jma.go.jp/bosai/common/const/area.json';
const WARNING_BASE_URL = 'https://www.jma.go.jp/bosai/warning/data/warning/';

// State
let state = {
    selectedPref: localStorage.getItem('selectedPref') || '160000',
    selectedCity: localStorage.getItem('selectedCity') || '1620111',
    selectedPrefName: localStorage.getItem('selectedPrefName') || '富山県',
    selectedCityName: localStorage.getItem('selectedCityName') || '富山市',
    areas: null,
    warnings: null,
    map: null,
    marker: null,
    lastWarningCount: 0
};

// Fog Warning Code in JMA (20 for 濃霧注意報)
const FOG_WARNING_CODE = '20';

// Coordinates mapping for all 47 prefectures
const PREF_COORDS = {
    '010000': { name: '北海道', co: [43.06417, 141.34694] },
    '020000': { name: '青森県', co: [40.82444, 140.74] },
    '030000': { name: '岩手県', co: [39.70361, 141.1525] },
    '040000': { name: '宮城県', co: [38.26889, 140.87194] },
    '050000': { name: '秋田県', co: [39.71861, 140.1025] },
    '060000': { name: '山形県', co: [38.25556, 140.33972] },
    '070000': { name: '福島県', co: [37.75, 140.46778] },
    '080000': { name: '茨城県', co: [36.34139, 140.44667] },
    '090000': { name: '栃木県', co: [36.56583, 139.88361] },
    '100000': { name: '群馬県', co: [36.39111, 139.06083] },
    '110000': { name: '埼玉県', co: [35.85694, 139.64889] },
    '120000': { name: '千葉県', co: [35.60472, 140.12333] },
    '130000': { name: '東京都', co: [35.68944, 139.69167] },
    '140000': { name: '神奈川県', co: [35.44778, 139.6425] },
    '150000': { name: '新潟県', co: [37.90222, 139.02361] },
    '160000': { name: '富山県', co: [36.69528, 137.21139] },
    '170000': { name: '石川県', co: [36.59444, 136.62556] },
    '180000': { name: '福井県', co: [36.06528, 136.22194] },
    '190000': { name: '山梨県', co: [35.66389, 138.56833] },
    '200000': { name: '長野県', co: [36.65139, 138.18111] },
    '210000': { name: '岐阜県', co: [35.39111, 136.72222] },
    '220000': { name: '静岡県', co: [34.97694, 138.38306] },
    '230000': { name: '愛知県', co: [35.18028, 136.90667] },
    '240000': { name: '三重県', co: [34.73028, 136.50861] },
    '250000': { name: '滋賀県', co: [35.00444, 135.86833] },
    '260000': { name: '京都府', co: [35.02139, 135.75556] },
    '270000': { name: '大阪府', co: [34.68639, 135.52] },
    '280000': { name: '兵庫県', co: [34.69139, 135.18306] },
    '290000': { name: '奈良県', co: [34.68528, 135.83278] },
    '300000': { name: '和歌山県', co: [34.22694, 135.1675] },
    '310000': { name: '鳥取県', co: [35.50361, 134.23833] },
    '320000': { name: '島根県', co: [35.47222, 133.05056] },
    '330000': { name: '岡山県', co: [34.66167, 133.935] },
    '340000': { name: '広島県', co: [34.39639, 132.45944] },
    '350000': { name: '山口県', co: [34.18583, 131.47139] },
    '360000': { name: '徳島県', co: [34.06583, 134.55944] },
    '370000': { name: '香川県', co: [34.34028, 134.04333] },
    '380000': { name: '愛媛県', co: [33.84167, 132.76611] },
    '390000': { name: '高知県', co: [33.55972, 133.53111] },
    '400000': { name: '福岡県', co: [33.60639, 130.41806] },
    '410000': { name: '佐賀県', co: [33.24944, 130.30083] },
    '420000': { name: '長崎県', co: [32.74472, 129.87361] },
    '430000': { name: '熊本県', co: [32.79, 130.74167] },
    '440000': { name: '大分県', co: [33.23806, 131.6125] },
    '450000': { name: '宮崎県', co: [31.91111, 131.42389] },
    '460000': { name: '鹿児島県', co: [31.56028, 130.55806] },
    '470000': { name: '沖縄県', co: [26.2125, 127.68111] }
};

// Initialize App
async function init() {
    // Register Service Worker and force update check
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('./sw.js').then(reg => {
            reg.update();
        }).catch(err => {
            console.warn('Service Worker registration failed:', err);
        });
    }

    setupEventListeners();
    initMap();

    // Start fetching warning data immediately to show map/status instantly
    if (state.selectedPref) {
        updateData();
    } else {
        openSettings();
    }

    // Load heavy area definition data (2MB+) in background without blocking the UI
    fetchAreas().then(() => {
        populatePrefSelect();
    });

    // Auto update every 15 minutes
    setInterval(updateData, 15 * 60 * 1000);
}

// Map Functions
function initMap() {
    const defaultCoords = PREF_COORDS[state.selectedPref]?.co || [36.69528, 137.21139];
    state.map = L.map('map', {
        zoomControl: false,
        attributionControl: false
    }).setView(defaultCoords, 7); // Show a bit wider initially

    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
        maxZoom: 19
    }).addTo(state.map);

    // Render initial markers (all blue) immediately so the map is not empty
    updateMapAll({});
}

let markers = [];

function updateMapAll(nationwideWarnings) {
    if (!state.map) return;
    
    // Force Leaflet to recalculate container size to prevent rendering bugs (grey map)
    state.map.invalidateSize();
    
    // Clear old markers
    markers.forEach(m => state.map.removeLayer(m));
    markers = [];

    // Map all 47 prefectures
    Object.entries(PREF_COORDS).forEach(([prefCode, pref]) => {
        const warningCities = nationwideWarnings[prefCode] || [];
        const isWarning = warningCities.length > 0;
        
        // Red color for warning, Blue for no warning
        const color = isWarning ? '#e74c3c' : '#3498db';
        const radius = isWarning ? 12 : 6;
        const fillOpacity = isWarning ? 0.8 : 0.3;
        
        const marker = L.circleMarker(pref.co, {
            radius: radius,
            fillColor: color,
            color: '#fff',
            weight: 1.5,
            opacity: 1,
            fillOpacity: fillOpacity
        }).addTo(state.map);

        let popupText = `<b>${pref.name}</b><br>`;
        if (isWarning) {
            popupText += `<span style="color:#e74c3c;font-weight:bold;">濃霧注意報 発表中</span><br>`;
            popupText += `対象市区町村:<br><span style="font-size:12px;">${warningCities.join(', ')}</span>`;
        } else {
            popupText += '<span style="color:#94a3b8;">注意報は発表されていません</span>';
        }

        marker.bindPopup(popupText);
        markers.push(marker);
    });

    // Zoom and focus on the selected prefecture
    const selectedCoords = PREF_COORDS[state.selectedPref]?.co;
    if (selectedCoords) {
        state.map.setView(selectedCoords, 8);
    }
}

// Data Fetching
async function fetchAreas() {
    try {
        const response = await fetch(AREA_URL);
        state.areas = await response.json();
    } catch (error) {
        console.error('Failed to fetch areas:', error);
        updateStatusText('地域情報の取得に失敗しました。');
    }
}

const MAP_URL = 'https://www.jma.go.jp/bosai/warning/data/warning/map.json';

async function updateData() {
    showLoading();
    try {
        // 1. Try to fetch nationwide warnings (map.json)
        console.log('Attempting to fetch nationwide map.json...');
        const response = await fetch(`${MAP_URL}?t=${Date.now()}`, {
            cache: 'no-cache'
        });
        if (!response.ok) throw new Error('Nationwide fetch failed');
        const data = await response.json();
        state.warnings = Array.isArray(data) ? data : [data];
        processWarnings();
    } catch (error) {
        console.warn('Nationwide fetch failed, falling back to prefecture-specific data:', error);
        
        // 2. Fallback: Fetch selected prefecture warnings (known to allow CORS)
        if (state.selectedPref) {
            try {
                console.log(`Fetching fallback data for pref: ${state.selectedPref}`);
                const fallbackUrl = `${WARNING_BASE_URL}${state.selectedPref}.json?t=${Date.now()}`;
                const response = await fetch(fallbackUrl, { cache: 'no-cache' });
                if (!response.ok) throw new Error('Prefecture fetch failed');
                const data = await response.json();
                
                // Wrap in array so processWarnings can parse it identically
                state.warnings = Array.isArray(data) ? data : [data];
                processWarnings();
            } catch (fallbackError) {
                console.error('All fetch attempts failed:', fallbackError);
                updateStatusText(`接続エラー: ${fallbackError.message || fallbackError}`);
            }
        } else {
            updateStatusText(`接続エラー: ${error.message || error}`);
        }
    }
}

function processWarnings() {
    if (!state.warnings || !state.selectedPref) return;

    // Create a mapping of prefCode -> list of city names with warnings
    const nationwideWarnings = {};
    Object.keys(PREF_COORDS).forEach(prefCode => {
        nationwideWarnings[prefCode] = [];
    });

    // Parse map.json (national warnings data)
    state.warnings.forEach(report => {
        const areaTypes = report.areaTypes || [];
        areaTypes.forEach(type => {
            const areas = type.areas || [];
            areas.forEach(area => {
                // Class20 (city/municipality) codes are always 7 digits (e.g., 1620111)
                if (area.code && area.code.length === 7) {
                    const hasFog = area.warnings?.some(w => 
                        w.code === FOG_WARNING_CODE && 
                        w.status !== '' && 
                        w.status !== '解除'
                    );
                    if (hasFog) {
                        const prefCode = area.code.substring(0, 2) + '0000';
                        const cityName = state.areas?.class20s?.[area.code]?.name || '不明な地域';
                        if (nationwideWarnings[prefCode]) {
                            // Avoid duplicate city names
                            if (!nationwideWarnings[prefCode].includes(cityName)) {
                                nationwideWarnings[prefCode].push(cityName);
                            }
                        }
                    }
                }
            });
        });
    });

    // Extract warnings for the selected prefecture
    const selectedPrefWarnings = nationwideWarnings[state.selectedPref] || [];
    const isFogWarning = selectedPrefWarnings.length > 0;
    
    let warningText = isFogWarning 
        ? `【発表中】${selectedPrefWarnings.length}地点で濃霧注意報`
        : '濃霧注意報は発表されていません';

    updateUI(isFogWarning, warningText, selectedPrefWarnings);
    
    // Update Map with all nationwide data
    updateMapAll(nationwideWarnings);
}

// UI Updates
function updateUI(isWarning, text, warningCities = []) {
    const statusIcon = document.getElementById('status-icon');
    const statusText = document.getElementById('status-text');
    const areaName = document.getElementById('current-area-name');
    const updateTime = document.getElementById('update-time');
    const detailsCard = document.getElementById('details-card');
    const warningDetails = document.getElementById('warning-details');

    statusIcon.className = isWarning ? 'icon-fog-on' : 'icon-fog-off';
    statusText.innerText = text;
    statusText.style.color = isWarning ? 'var(--warning-color)' : 'var(--text-main)';
    areaName.innerText = `${state.selectedPrefName}全域`;
    
    // Detailed timestamp
    const now = new Date();
    const timeStr = `${now.getMonth() + 1}/${now.getDate()} ${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}:${now.getSeconds().toString().padStart(2, '0')}`;
    updateTime.innerText = `${timeStr} 取得`;

    if (isWarning) {
        detailsCard.classList.remove('hidden');
        warningDetails.innerHTML = warningCities.map(cityName => 
            `<div class="warning-item"><strong>${cityName}</strong>: 濃霧注意報</div>`
        ).join('');
        
        // Trigger sound & vibration ONLY when warning count increases (e.g. from 0 to 1, or 1 to 2)
        const isNewWarning = warningCities.length > state.lastWarningCount;
        sendNotification(state.selectedPrefName, `${warningCities.length}箇所の市区町村で濃霧注意報が発表されています。`, isNewWarning);

        // Show badge (red dot) on PWA home screen icon
        if ('setAppBadge' in navigator) {
            navigator.setAppBadge().catch(err => console.warn('Failed to set badge:', err));
        }
    } else {
        detailsCard.classList.add('hidden');

        // Clear badge on PWA home screen icon
        if ('clearAppBadge' in navigator) {
            navigator.clearAppBadge().catch(err => console.warn('Failed to clear badge:', err));
        }
    }

    // Save the last count to prevent repeated alarms
    state.lastWarningCount = warningCities.length;
}

function updateStatusText(text) {
    document.getElementById('status-text').innerText = text;
}

function showLoading() {
    document.getElementById('status-text').innerText = '最新情報を取得中...';
}

// Settings Modal Logic
function openSettings() {
    document.getElementById('settings-modal').classList.remove('hidden');
}

function closeSettings() {
    document.getElementById('settings-modal').classList.add('hidden');
}

function populatePrefSelect() {
    const select = document.getElementById('pref-select');
    if (!state.areas) return;

    // Prefectures are in centers (010000, etc)
    Object.entries(state.areas.offices).forEach(([code, office]) => {
        const option = document.createElement('option');
        option.value = code;
        option.textContent = office.name;
        if (code === state.selectedPref) option.selected = true;
        select.appendChild(option);
    });

    if (state.selectedPref) populateCitySelect(state.selectedPref);
}

function populateCitySelect(prefCode) {
    const select = document.getElementById('city-select');
    select.innerHTML = '<option value="">市区町村を選択してください</option>';
    select.disabled = false;

    const office = state.areas.offices[prefCode];
    if (!office) return;

    // Traverse: Office -> Class10 -> (Class15) -> Class20
    office.children.forEach(class10Code => {
        const class10 = state.areas.class10s[class10Code];
        if (!class10) return;

        class10.children.forEach(code => {
            // Check if this child is a Class15 or Class20
            if (state.areas.class20s[code]) {
                // Directly a Class20 (e.g. 7-digit code)
                addCityOption(select, code, state.areas.class20s[code].name);
            } else if (state.areas.class15s && state.areas.class15s[code]) {
                // It's a Class15, go one level deeper
                const class15 = state.areas.class15s[code];
                class15.children.forEach(class20Code => {
                    if (state.areas.class20s[class20Code]) {
                        addCityOption(select, class20Code, state.areas.class20s[class20Code].name);
                    }
                });
            } else {
                // In some cases, class10 children refer to class20 keys elsewhere
                // Search all class20s that have this code as parent
                Object.entries(state.areas.class20s).forEach(([c20Code, c20]) => {
                    if (c20.parent === code) {
                        addCityOption(select, c20Code, c20.name);
                    }
                });
            }
        });
    });
}

function addCityOption(select, code, name) {
    // Only add if not already present
    if ([...select.options].some(opt => opt.value === code)) return;
    
    const option = document.createElement('option');
    option.value = code;
    option.textContent = name;
    if (code === state.selectedCity) option.selected = true;
    select.appendChild(option);
}

function setupEventListeners() {
    document.getElementById('settings-btn').addEventListener('click', openSettings);
    document.getElementById('close-settings').addEventListener('click', closeSettings);
    
    document.getElementById('test-notify-btn').addEventListener('click', () => {
        // Play sound and vibrate immediately
        playAlertSound();
        triggerVibration();
        
        // Request notification and send test
        if ('Notification' in window) {
            Notification.requestPermission().then(permission => {
                if (permission === 'granted') {
                    sendNotification('霧アラート テスト', '音と振動のテスト通知です。', true);
                } else {
                    alert('通知許可がありません。ブラウザの設定から通知を許可してください。');
                }
            });
        }
    });

    document.getElementById('pref-select').addEventListener('change', (e) => {
        populateCitySelect(e.target.value);
    });

    document.getElementById('save-settings').addEventListener('click', () => {
        const prefSelect = document.getElementById('pref-select');
        const citySelect = document.getElementById('city-select');

        if (!prefSelect.value || !citySelect.value) {
            alert('都道府県と市区町村を選択してください。');
            return;
        }

        state.selectedPref = prefSelect.value;
        state.selectedCity = citySelect.value;
        state.selectedPrefName = prefSelect.options[prefSelect.selectedIndex].text;
        state.selectedCityName = citySelect.options[citySelect.selectedIndex].text;

        localStorage.setItem('selectedPref', state.selectedPref);
        localStorage.setItem('selectedCity', state.selectedCity);
        localStorage.setItem('selectedPrefName', state.selectedPrefName);
        localStorage.setItem('selectedCityName', state.selectedCityName);

        closeSettings();
        requestNotificationPermission();
        updateData();
    });
}

// Notification Logic
function requestNotificationPermission() {
    if ('Notification' in window) {
        Notification.requestPermission();
    }
}

function sendNotification(title, body, forceAlert = false) {
    if ('Notification' in window && Notification.permission === 'granted') {
        if ('serviceWorker' in navigator) {
            navigator.serviceWorker.ready.then(registration => {
                registration.showNotification(title, {
                    body: body,
                    icon: 'https://cdn-icons-png.flaticon.com/512/4005/4005901.png',
                    vibrate: [200, 100, 200, 100, 200]
                });
            }).catch(err => {
                console.warn('SW notification failed, trying fallback:', err);
                fallbackNotification(title, body);
            });
        } else {
            fallbackNotification(title, body);
        }
    }

    // Play sound and vibration in foreground
    if (forceAlert) {
        playAlertSound();
        triggerVibration();
    }
}

function fallbackNotification(title, body) {
    try {
        new Notification(title, {
            body: body,
            icon: 'https://cdn-icons-png.flaticon.com/512/4005/4005901.png'
        });
    } catch (e) {
        console.error('Notification creation failed:', e);
    }
}

// Synthesize alarm sound using Web Audio API (highly reliable, works offline, no files needed)
function playAlertSound() {
    try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) return;
        const ctx = new AudioContext();
        
        const playChime = (time, freq) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, time);
            
            gain.gain.setValueAtTime(0.3, time);
            gain.gain.exponentialRampToValueAtTime(0.01, time + 0.5);
            
            osc.connect(gain);
            gain.connect(ctx.destination);
            
            osc.start(time);
            osc.stop(time + 0.6);
        };

        // Play double high-pitch warning chime
        playChime(ctx.currentTime, 880); // A5
        playChime(ctx.currentTime + 0.15, 1046.5); // C6
    } catch (e) {
        console.error('Failed to play synthesized sound:', e);
    }
}

// Trigger mobile vibration
function triggerVibration() {
    if ('vibrate' in navigator) {
        // Vibrate pattern: Vibrate 300ms, pause 100ms, vibrate 300ms
        navigator.vibrate([300, 100, 300]);
    }
}

// Start App
init();
