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
  } else if (selectedType === 'bad') {
    titleEl.textContent = 'Плохой клиент';
    nameLabel.style.display = 'block';
    charLabel.firstChild.textContent = 'Что плохого сделал клиент?';
  } else {
    titleEl.textContent = 'Новый пост ДПС';
    nameLabel.style.display = 'none'; // у ДПС нет имени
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
    location.reload(); // простой способ обновить карту
    return;
  }

  if (!tempCoords) return;
  const { data, error } = await db.from('gai_posts')
    .insert({ lat: tempCoords[0], lng: tempCoords[1], type, client_name: name, characteristic: char, comment: type === 'gai' ? char : null })
    .select().single();

  if (error) { alert('Не удалось сохранить'); return; }
  addMyPostId(data.id);
  modal.classList.add('hidden');
  tempCoords = null;
});

// --- Профиль ---
const profileModal = document.getElementById('profile-modal');
const profileTitle = document.getElementById('profile-title');
const profileNick = document.getElementById('profile-nick');
const profilePass = document.getElementById('profile-pass');
const profileSave = document.getElementById('profile-save');

function initProfile() {
  currentProfile = loadProfile();
  if (currentProfile) {
    profileTitle.textContent = `Профиль: ${currentProfile.nick}`;
    profileNick.value = currentProfile.nick;
    profilePass.value = currentProfile.pass;
    profileSave.textContent = 'Выйти';
    if (isAdmin()) document.getElementById('admin-panel').classList.remove('hidden');
  } else {
    profileTitle.textContent = 'Регистрация';
    profileSave.textContent = 'Войти';
  }
}

document.getElementById('profile-cancel').addEventListener('click', () => {
  profileModal.classList.add('hidden');
});

profileSave.addEventListener('click', () => {
  if (currentProfile) {
    // Выход
    localStorage.removeItem(PROFILE_KEY);
    currentProfile = null;
    document.getElementById('admin-panel').classList.add('hidden');
    profileModal.classList.add('hidden');
    return;
  }
  const nick = profileNick.value.trim();
  const pass = profilePass.value.trim();
  if (!nick || !pass) { alert('Заполните никнейм и пароль'); return; }
  saveProfile({ nick, pass });
  profileModal.classList.add('hidden');
  if (isAdmin()) document.getElementById('admin-panel').classList.remove('hidden');
});

// --- Админ ---
document.getElementById('admin-clear').addEventListener('click', async () => {
  if (!isAdmin()) return;
  if (!confirm('Удалить ВСЕ метки?')) return;
  const { error } = await db.from('gai_posts').delete().neq('id', 0);
  if (error) { alert('Ошибка'); return; }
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
  // Уведомление через Supabase (таблица notifications) + Realtime
  await db.from('notifications').insert({ text });
  document.getElementById('notify-modal').classList.add('hidden');
});

// Подписка на уведомления
db.channel('notifications-changes')
  .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications' }, (payload) => {
    alert('Уведомление: ' + payload.new.text);
  })
  .subscribe();

// --- Нижняя навигация + капля ---
const navPill = document.getElementById('nav-pill');
const navBtns = document.querySelectorAll('.nav-btn');

function movePill(btn) {
  const rect = btn.getBoundingClientRect();
  const navRect = document.getElementById('bottom-nav').getBoundingClientRect();
  navPill.style.left = (rect.left - navRect.left + 8) + 'px';
  navPill.style.width = (rect.width - 16) + 'px';
}

navBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    navBtns.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    movePill(btn);
    const tab = btn.dataset.tab;
    if (tab === 'profile') {
      initProfile();
      profileModal.classList.remove('hidden');
    }
    if (tab === 'menu') alert('Раздел «Меню» — в разработке');
  });
});

window.addEventListener('load', () => {
  const active = document.querySelector('.nav-btn.active');
  if (active) movePill(active);
});
window.addEventListener('resize', () => {
  const active = document.querySelector('.nav-btn.active');
  if (active) movePill(active);
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(err => console.warn(err));
  });
}
