const SUPABASE_URL = 'https://srktkgyicbdkqbtiqpvb.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_-2aTMSxVbsdmMt3I2CE_Dw_Tbgq0-k-';

const { createClient } = supabase;
const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const MY_POSTS_KEY = 'gdegai_my_posts';
const PROFILE_KEY = 'gdegai_profile';
const CONFIRMS_KEY = 'gdegai_confirms';

const ADMIN_LOGIN = 'tvarr_rap';
const ADMIN_PASSWORD = 'YouWasLoser228!';

const AVATAR_COLORS = [
  '#e53935','#8e24aa','#3949ab','#00897b','#f4511e',
  '#6d4c41','#546e7a','#c2185b','#5e35b1','#00acc1'
];

const CITIES = [
  'Москва','Санкт-Петербург','Новосибирск','Екатеринбург','Казань',
  'Нижний Новгород','Челябинск','Самара','Омск','Ростов-на-Дону',
  'Уфа','Красноярск','Воронеж','Пермь','Волгоград','Краснодар',
  'Саратов','Тюмень','Тольятти','Ижевск','Барнаул','Ульяновск',
  'Иркутск','Хабаровск','Ярославль','Владивосток','Махачкала',
  'Томск','Оренбург','Кемерово','Новокузнецк','Рязань','Астрахань',
  'Пенза','Липецк','Тула','Киров','Чебоксары','Калининград','Курск'
];

window.addEventListener('load', () => {
  setTimeout(() => document.getElementById('splash').classList.add('hide'), 1600);
});

let map = null;
let tempCoords = null;
let selectedType = 'gai';
let userPlacemark = null;
let currentProfile = null;
let editingPostId = null;

let zones = [];
let drawingMode = false;
let currentPoints = [];
let currentPolygon = null;

let darkTheme = localStorage.getItem('gdegai_theme') === 'dark';

// --- Профиль ---
function loadProfile() {
  try { return JSON.parse(localStorage.getItem(PROFILE_KEY)); }
  catch { return null; }
}
function saveProfile(p) {
  localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
  currentProfile = p;
}
function clearProfile() {
  localStorage.removeItem(PROFILE_KEY);
  currentProfile = null;
}
function isAdmin() {
  return currentProfile && currentProfile.nick === ADMIN_LOGIN && currentProfile.pass === ADMIN_PASSWORD;
}
function avatarColor(nick) {
  const idx = nick.charCodeAt(0) % AVATAR_COLORS.length;
  return AVATAR_COLORS[idx];
}

// --- Свои посты ---
function getMyPostIds() {
  try { return JSON.parse(localStorage.getItem(MY_POSTS_KEY)) || []; }
  catch { return []; }
}
function addMyPostId(id) {
  const ids = getMyPostIds();
  if (!ids.includes(id)) { ids.push(id); localStorage.setItem(MY_POSTS_KEY, JSON.stringify(ids)); }
}
function removeMyPostId(id) {
  const ids = getMyPostIds().filter(x => x !== id);
  localStorage.setItem(MY_POSTS_KEY, JSON.stringify(ids));
}

// --- Подтверждения ---
function getMyConfirms() {
  try { return JSON.parse(localStorage.getItem(CONFIRMS_KEY)) || []; }
  catch { return []; }
}
function addMyConfirm(id) {
  const ids = getMyConfirms();
  if (!ids.includes(id)) { ids.push(id); localStorage.setItem(CONFIRMS_KEY, JSON.stringify(ids)); }
}

// --- Карта ---
ymaps.ready(() => {
  map = new ymaps.Map('map', {
    center: [55.751244, 37.618423],
    zoom: 12,
    controls: ['zoomControl']
  });

  applyThemeToMap();

  map.events.add('click', (e) => {
    const coords = e.get('coords');
    if (drawingMode) {
      currentPoints.push(coords);
      if (currentPolygon) map.geoObjects.remove(currentPolygon);
      currentPolygon = new ymaps.Polygon([currentPoints], {}, {
        fillColor: '#e53935', fillOpacity: 0.3,
        strokeColor: '#e53935', strokeWidth: 2
      });
      map.geoObjects.add(currentPolygon);
      return;
    }
    if (isPointInAnyZone(coords)) return;
    openModal(coords);
  });

  map.events.add('dblclick', async () => {
    if (!drawingMode || currentPoints.length < 3) return;
    drawingMode = false;
    const coords = currentPoints.slice();
    currentPoints = [];
    if (currentPolygon) { map.geoObjects.remove(currentPolygon); currentPolygon = null; }
    const { data, error } = await db.from('zones').insert({ coords }).select().single();
    if (error) { alert('Не удалось сохранить зону'); return; }
    zones.push(data);
    drawZone(data);
  });

  loadAndRenderMarkers();
  loadZones();
  subscribeRealtime();
  locateUser(false);
  initProfileUI();
  initCities();
  applyTheme();
  updateStats();
});

function applyThemeToMap() {
  if (!map) return;
  try {
    map.options.set('theme', darkTheme ? 'dark' : 'light');
  } catch (e) { /* некоторые версии API */ }
}

function applyTheme() {
  document.body.classList.toggle('dark', darkTheme);
  document.getElementById('theme-toggle').checked = darkTheme;
  applyThemeToMap();
}

// --- Геолокация ---
function locateUser(animate) {
  if (!navigator.geolocation) return;
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const { latitude, longitude } = pos.coords;
      if (animate) map.panTo([latitude, longitude], { duration: 400, timingFunction: 'ease-in-out' });
      else map.setCenter([latitude, longitude], 14);
      if (userPlacemark) userPlacemark.geometry.setCoordinates([latitude, longitude]);
      else {
        userPlacemark = new ymaps.Placemark([latitude, longitude], { hintContent: 'Вы здесь' }, { preset: 'islands#blueCircleIcon' });
        map.geoObjects.add(userPlacemark);
      }
    },
    (err) => console.warn('Геолокация:', err.message),
    { enableHighAccuracy: true, timeout: 8000 }
  );
}
document.getElementById('locate-btn').addEventListener('click', () => locateUser(true));

// --- Типы ---
document.querySelectorAll('.type-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    selectedType = btn.dataset.type;
    document.querySelectorAll('.type-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
  });
});

// --- SVG ---
function getGaiSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 100 100">
    <circle cx="50" cy="50" r="46" fill="#e53935" stroke="#fff" stroke-width="6"/>
    <ellipse cx="50" cy="34" rx="20" ry="7" fill="#fff"/>
    <rect x="38" y="30" width="24" height="4" rx="2" fill="#e53935"/>
    <circle cx="50" cy="46" r="11" fill="#fff"/>
    <path d="M32 80 Q32 60 50 58 Q68 60 68 80 Z" fill="#fff"/>
  </svg>`;
}
function getGoodSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 100 100">
    <circle cx="50" cy="50" r="46" fill="#2e9e5b" stroke="#fff" stroke-width="6"/>
    <circle cx="38" cy="42" r="6" fill="#fff"/><circle cx="62" cy="42" r="6" fill="#fff"/>
    <path d="M34 62 Q50 76 66 62" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round"/>
  </svg>`;
}
function getBadSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 100 100">
    <circle cx="50" cy="50" r="46" fill="#8a5a2b" stroke="#fff" stroke-width="6"/>
    <circle cx="38" cy="44" r="6" fill="#fff"/><circle cx="62" cy="44" r="6" fill="#fff"/>
    <path d="M34 70 Q50 56 66 70" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round"/>
  </svg>`;
}
function getSvgByType(type) {
  if (type === 'good') return getGoodSvg();
  if (type === 'bad') return getBadSvg();
  return getGaiSvg();
}
function getConfirmedSvg(type) {
  const base = getSvgByType(type);
  return base.replace('</svg>', `
    <circle cx="84" cy="84" r="16" fill="#2f7bff" stroke="#fff" stroke-width="4"/>
    <path d="M84 74v20M74 84h20" stroke="#fff" stroke-width="5" stroke-linecap="round"/>
  </svg>`);
}

// --- Зоны ---
async function loadZones() {
  const { data, error } = await db.from('zones').select('*');
  if (error) { console.error(error); return; }
  zones = data || [];
  zones.forEach(z => drawZone(z));
}
function drawZone(z) {
  const polygon = new ymaps.Polygon([z.coords], {}, {
    fillColor: '#e53935',
    fillOpacity: 0.25,
    strokeColor: '#e53935',
    strokeWidth: 2,
    strokeOpacity: 0.8,
    interactivityModel: 'default#transparent',
    zoneId: z.id
  });
  map.geoObjects.add(polygon);
}
function pointInPolygon(point, polygonCoords) {
  let inside = false;
  const [lat, lng] = point;
  for (let i = 0, j = polygonCoords.length - 1; i < polygonCoords.length; j = i++) {
    const [latI, lngI] = polygonCoords[i];
    const [latJ, lngJ] = polygonCoords[j];
    const intersect = ((lngI > lng) !== (lngJ > lng)) &&
      (lat < (latJ - latI) * (lng - lngI) / (lngJ - lngI) + latI);
    if (intersect) inside = !inside;
  }
  return inside;
}
function isPointInAnyZone(coords) {
  return zones.some(z => pointInPolygon(coords, z.coords));
}

// --- Загрузка меток ---
async function loadAndRenderMarkers() {
  if (!map) return;
  const { data, error } = await db.from('gai_posts').select('*').order('created_at', { ascending: false });
  if (error) { console.error(error); return; }
  data.forEach(p => addMarkerToMap(p));
}

function addMarkerToMap(p) {
  if (!map) return;
  const isMine = getMyPostIds().includes(p.id);
  const admin = isAdmin();
  const confirmed = (p.confirmations || 0) > 0;
  const svg = confirmed ? getConfirmedSvg(p.type || 'gai') : getSvgByType(p.type || 'gai');

  const canConfirm = !isMine && !getMyConfirms().includes(p.id);

  const balloon = `
    <div>
      <div><b>${p.client_name || p.comment || 'Пост ДПС'}</b></div>
      ${p.characteristic ? `<div style="margin-top:4px">${p.characteristic}</div>` : ''}
      <div style="margin-top:6px;font-size:11px;color:#8a8f98">Поставил: ${p.author || 'Аноним'}</div>
      <div style="margin-top:2px;font-size:11px;color:#8a8f98">Подтверждений: ${p.confirmations || 0}</div>
      ${canConfirm ? `<button class="balloon-confirm" data-id="${p.id}">Подтвердить</button>` : ''}
      ${isMine ? `<button class="balloon-delete" data-id="${p.id}">Удалить</button>` : ''}
      ${admin ? `<button class="balloon-edit" data-id="${p.id}">Редактировать</button><button class="balloon-delete" data-id="${p.id}">Удалить</button>` : ''}
    </div>
  `;

  const placemark = new ymaps.Placemark([p.lat, p.lng], {
    balloonContent: balloon,
    hintContent: p.type === 'good' ? 'Хороший клиент' : p.type === 'bad' ? 'Плохой клиент' : 'Пост ДПС'
  }, {
    iconLayout: 'default#imageWithContent',
    iconImageHref: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg),
    iconImageSize: [40, 40],
    iconImageOffset: [-20, -20],
    isGaiMarker: true,
    postId: p.id
  });

  placemark.events.add('balloonopen', () => {
    setTimeout(() => {
      document.querySelectorAll(`.balloon-confirm[data-id="${p.id}"]`).forEach(btn => {
        btn.addEventListener('click', async () => {
          const newCount = (p.confirmations || 0) + 1;
          const { error } = await db.from('gai_posts')
            .update({ confirmations: newCount })
            .eq('id', p.id);
          if (error) { alert('Не удалось подтвердить'); return; }
          addMyConfirm(p.id);
          placemark.balloon.close();
          location.reload();
        });
      });
      document.querySelectorAll(`.balloon-delete[data-id="${p.id}"]`).forEach(btn => {
        btn.addEventListener('click', async () => {
          await deletePost(p.id);
          map.geoObjects.remove(placemark);
          placemark.balloon.close();
        });
      });
      document.querySelectorAll(`.balloon-edit[data-id="${p.id}"]`).forEach(btn => {
        btn.addEventListener('click', () => {
          editingPostId = p.id;
          document.getElementById('modal-title').textContent = 'Редактировать';
          document.getElementById('modal-name').value = p.client_name || '';
          document.getElementById('modal-char').value = p.characteristic || '';
          document.getElementById('modal-coords').textContent = `ID: ${p.id}`;
          document.getElementById('modal-name-label').style.display = p.type === 'gai' ? 'none' : 'block';
          document.getElementById('modal').classList.remove('hidden');
          placemark.balloon.close();
        });
      });
    }, 0);
  });

  map.geoObjects.add(placemark);
}

async function deletePost(id) {
  const { error } = await db.from('gai_posts').delete().eq('id', id);
  if (error) { alert('Не удалось удалить'); return; }
  removeMyPostId(id);
}

// --- Realtime ---
function subscribeRealtime() {
  db.channel('gai-posts-changes')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'gai_posts' }, (payload) => {
      addMarkerToMap(payload.new);
    })
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'gai_posts' }, (payload) => {
      map.geoObjects.each((obj) => {
        if (obj.options && obj.options.get('postId') === payload.old.id) map.geoObjects.remove(obj);
      });
    })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'gai_posts' }, (payload) => {
      map.geoObjects.each((obj) => {
        if (obj.options && obj.options.get('postId') === payload.new.id) {
          const confirmed = (payload.new.confirmations || 0) > 0;
          const svg = confirmed ? getConfirmedSvg(payload.new.type || 'gai') : getSvgByType(payload.new.type || 'gai');
          obj.options.set('iconImageHref', 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg));
        }
      });
    })
    .subscribe();

  db.channel('zones-changes')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'zones' }, (payload) => {
      zones.push(payload.new);
      drawZone(payload.new);
    })
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'zones' }, (payload) => {
      zones = zones.filter(z => z.id !== payload.old.id);
      map.geoObjects.each(obj => {
        if (obj.options && obj.options.get('zoneId') === payload.old.id) map.geoObjects.remove(obj);
      });
    })
    .subscribe();

  db.channel('notifications-changes')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications' }, (payload) => {
      alert('Уведомление: ' + payload.new.text);
    })
    .subscribe();
}

// --- Модалка метки ---
const modal = document.getElementById('modal');
const coordsEl = document.getElementById('modal-coords');
const titleEl = document.getElementById('modal-title');
const nameLabel = document.getElementById('modal-name-label');
const nameInput = document.getElementById('modal-name');
const charLabel = document.getElementById('modal-char-label');
const charInput = document.getElementById('modal-char');

function openModal(coords) {
  tempCoords = coords;
  editingPostId = null;
  coordsEl.textContent = `Координаты: ${coords[0].toFixed(5)}, ${coords[1].toFixed(5)}`;

  if (selectedType === 'good') {
    titleEl.textContent = 'Хороший клиент';
    nameLabel.style.display = 'block';
    charLabel.firstChild.textContent = 'Что хорошего сделал клиент?';
  } else if (selectedType === 'bad') {
    titleEl.textContent = 'Плохой клиент';
    nameLabel.style.display = 'block';
    charLabel.firstChild.textContent = 'Что плохого сделал клиент?';
  } else {
    titleEl.textContent = 'Новый пост ДПС';
    nameLabel.style.display = 'none';
    charLabel.firstChild.textContent = 'Описание';
  }

  nameInput.value = '';
  charInput.value = '';
  modal.classList.remove('hidden');
}

document.getElementById('modal-cancel').addEventListener('click', () => {
  modal.classList.add('hidden');
  tempCoords = null;
  editingPostId = null;
});

document.getElementById('modal-save').addEventListener('click', async () => {
  const type = selectedType || 'gai';
  const name = type === 'gai' ? null : nameInput.value.trim();
  const char = charInput.value.trim();

  if (editingPostId) {
    const { error } = await db.from('gai_posts')
      .update({ client_name: name, characteristic: char })
      .eq('id', editingPostId);
    if (error) { alert('Не удалось обновить'); return; }
    modal.classList.add('hidden');
    editingPostId = null;
    location.reload();
    return;
  }

  if (!tempCoords) return;
  const { data, error } = await db.from('gai_posts')
    .insert({
      lat: tempCoords[0],
      lng: tempCoords[1],
      type,
      client_name: name,
      characteristic: char,
      comment: type === 'gai' ? char : null,
      author: currentProfile ? currentProfile.nick : 'Аноним',
      city: currentProfile ? currentProfile.city : null,
      confirmations: 0
    })
    .select().single();

  if (error) { alert('Не удалось сохранить'); return; }
  addMyPostId(data.id);
  modal.classList.add('hidden');
  tempCoords = null;
  updateStats();
});

// --- Профиль ---
const profilePage = document.getElementById('profile-page');
const menuPage = document.getElementById('menu-page');
const profileAvatar = document.getElementById('profile-avatar');
const profileName = document.getElementById('profile-name');
const profileSub = document.getElementById('profile-sub');
const authModal = document.getElementById('auth-modal');
const authTitle = document.getElementById('auth-title');
const authNick = document.getElementById('auth-nick');
const authPass = document.getElementById('auth-pass');
const authCity = document.getElementById('auth-city');
const authSave = document.getElementById('auth-save');

function initProfileUI() {
  currentProfile = loadProfile();
  if (currentProfile) {
    profileAvatar.textContent = currentProfile.nick[0].toUpperCase();
    profileAvatar.style.background = avatarColor(currentProfile.nick);
    profileName.textContent = currentProfile.nick;
    profileSub.textContent = isAdmin() ? 'Администратор' : (currentProfile.city || 'Пользователь');
    if (isAdmin()) document.getElementById('admin-panel').classList.remove('hidden');
    else document.getElementById('admin-panel').classList.add('hidden');
  } else {
    profileAvatar.textContent = '?';
    profileAvatar.style.background = '#8a8f98';
    profileName.textContent = 'Гость';
    profileSub.textContent = 'Не авторизован';
    document.getElementById('admin-panel').classList.add('hidden');
  }
}

document.querySelectorAll('.profile-item').forEach(btn => {
  btn.addEventListener('click', () => {
    const action = btn.dataset.action;
    if (action === 'settings') alert('Настройки — в разработке');
    if (action === 'cache') {
      if ('caches' in window) caches.keys().then(keys => Promise.all(keys.map(k => caches.delete(k))));
      alert('Кэш очищен');
    }
    if (action === 'logout') {
      clearProfile();
      initProfileUI();
      profilePage.classList.add('hidden');
    }
    if (action === 'delete') {
      if (!confirm('Удалить аккаунт?')) return;
      clearProfile();
      initProfileUI();
      profilePage.classList.add('hidden');
    }
  });
});

authSave.addEventListener('click', () => {
  const nick = authNick.value.trim();
  const pass = authPass.value.trim();
  const city = authCity.value.trim();
  if (!nick || !pass) { alert('Заполните никнейм и пароль'); return; }
  saveProfile({ nick, pass, city });
  authModal.classList.add('hidden');
  initProfileUI();
  updateStats();
});

document.getElementById('auth-cancel').addEventListener('click', () => {
  authModal.classList.add('hidden');
});

function initCities() {
  const list = document.getElementById('city-list');
  list.innerHTML = CITIES.map(c => `<option value="${c}">`).join('');
}

// --- Статистика ---
async function updateStats() {
  const box = document.getElementById('stats-box');
  if (!currentProfile || !currentProfile.city) {
    box.textContent = 'Город не указан';
    return;
  }
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const { count, error } = await db
    .from('gai_posts')
    .select('*', { count: 'exact', head: true })
    .eq('city', currentProfile.city)
    .gte('created_at', startOfDay.toISOString());
  if (error) { box.textContent = 'Ошибка статистики'; return; }
  box.textContent = `${currentProfile.city}: ${count || 0} постов за сутки`;
}

// --- Нижняя навигация ---
function showMap() {
  profilePage.classList.add('hidden');
  menuPage.classList.add('hidden');
  document.getElementById('type-panel').classList.remove('hidden');
  if (isAdmin()) document.getElementById('admin-panel').classList.remove('hidden');
  document.getElementById('locate-btn').classList.remove('hidden');
}

function hideMapPanels() {
  document.getElementById('type-panel').classList.add('hidden');
  document.getElementById('admin-panel').classList.add('hidden');
  document.getElementById('locate-btn').classList.add('hidden');
}

document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const tab = btn.dataset.tab;

    if (tab === 'map') {
      showMap();
    }
    if (tab === 'profile') {
      hideMapPanels();
      if (!currentProfile) {
        authTitle.textContent = 'Регистрация';
        authNick.value = '';
        authPass.value = '';
        authCity.value = '';
        authModal.classList.remove('hidden');
      } else {
        initProfileUI();
        profilePage.classList.remove('hidden');
      }
    }
    if (tab === 'menu') {
      hideMapPanels();
      menuPage.classList.remove('hidden');
      updateStats();
    }
  });
});

// --- Тёмная тема ---
document.getElementById('theme-toggle').addEventListener('change', (e) => {
  darkTheme = e.target.checked;
  localStorage.setItem('gdegai_theme', darkTheme ? 'dark' : 'light');
  applyTheme();
});

// --- Админ ---
document.getElementById('admin-clear').addEventListener('click', async () => {
  if (!isAdmin()) return;
  if (!confirm('Удалить ВСЕ метки?')) return;
  const { error } = await db.from('gai_posts').delete().gte('id', 0);
  if (error) { alert('Ошибка удаления: ' + error.message); return; }
  map.geoObjects.each((obj) => {
    if (obj.options && obj.options.get('isGaiMarker')) map.geoObjects.remove(obj);
  });
});

document.getElementById('admin-notify').addEventListener('click', () => {
  if (!isAdmin()) return;
  document.getElementById('notify-text').value = '';
  document.getElementById('notify-modal').classList.remove('hidden');
});

document.getElementById('notify-cancel').addEventListener('click', () => {
  document.getElementById('notify-modal').classList.add('hidden');
});

document.getElementById('notify-send').addEventListener('click', async () => {
  const text = document.getElementById('notify-text').value.trim();
  if (!text) return;
  await db.from('notifications').insert({ text });
  document.getElementById('notify-modal').classList.add('hidden');
});

document.getElementById('admin-zone').addEventListener('click', () => {
  if (!isAdmin()) return;
  drawingMode = true;
  currentPoints = [];
  alert('Кликайте по карте для добавления вершин. Двойной клик — завершить.');
});

document.getElementById('admin-clear-zones').addEventListener('click', async () => {
  if (!isAdmin()) return;
  if (!confirm('Удалить все закрашенные области?')) return;
  await db.from('zones').delete().gte('id', 0);
  zones = [];
  map.geoObjects.each(obj => {
    if (obj.options && obj.options.get('zoneId')) map.geoObjects.remove(obj);
  });
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(err => console.warn(err));
  });
}
