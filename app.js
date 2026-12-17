const SUPABASE_URL = 'https://srktkgyicbdkqbtiqpvb.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_-2aTMSxVbsdmMt3I2CE_Dw_Tbgq0-k-';

const { createClient } = supabase;
const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const MY_POSTS_KEY = 'gdegai_my_posts';
const PROFILE_KEY = 'gdegai_profile';

const ADMIN_LOGIN = 'tvarr_rap';
const ADMIN_PASSWORD = 'YouWasLoser228!';

window.addEventListener('load', () => {
  setTimeout(() => document.getElementById('splash').classList.add('hide'), 1600);
});

let map = null;
let tempCoords = null;
let selectedType = 'gai';
let userPlacemark = null;
let currentProfile = null;
let editingPostId = null;

// --- Профиль ---
function loadProfile() {
  try { return JSON.parse(localStorage.getItem(PROFILE_KEY)); }
  catch { return null; }
}
function saveProfile(p) {
  localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
  currentProfile = p;
}
function isAdmin() {
  return currentProfile && currentProfile.nick === ADMIN_LOGIN && currentProfile.pass === ADMIN_PASSWORD;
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

// --- Карта ---
ymaps.ready(() => {
  map = new ymaps.Map('map', {
    center: [55.751244, 37.618423],
    zoom: 12,
    controls: ['zoomControl']
  });

  map.events.add('click', (e) => {
    openModal(e.get('coords'));
  });

  loadAndRenderMarkers();
  subscribeRealtime();
  locateUser(false);
  initProfile();
});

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

// --- Загрузка ---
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
  const svg = getSvgByType(p.type || 'gai');

  const balloon = `
    <div>
      <div><b>${p.client_name || p.comment || 'Пост ДПС'}</b></div>
      ${p.characteristic ? `<div style="margin-top:4px">${p.characteristic}</div>` : ''}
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
 
