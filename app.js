const SUPABASE_URL = 'https://srktkgyicbdkqbtiqpvb.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_-2aTMSxVbsdmMt3I2CE_Dw_Tbgq0-k-';

const { createClient } = supabase;
const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const MY_POSTS_KEY = 'gdegai_my_posts';

window.addEventListener('load', () => {
  setTimeout(() => document.getElementById('splash').classList.add('hide'), 1600);
});

let map = null;
let tempCoords = null;
let selectedType = null;
let userPlacemark = null;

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

// --- Инициализация карты ---
ymaps.ready(() => {
  map = new ymaps.Map('map', {
    center: [55.751244, 37.618423],
    zoom: 12,
    controls: ['zoomControl']
  });

  map.events.add('click', (e) => {
    if (!selectedType) return;
    openModal(e.get('coords'));
  });

  loadAndRenderMarkers();
  subscribeRealtime();
  locateUser(false);
});

// --- Геолокация ---
function locateUser(animate) {
  if (!navigator.geolocation) return;
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const { latitude, longitude } = pos.coords;
      if (animate) {
        map.panTo([latitude, longitude], { duration: 400, timingFunction: 'ease-in-out' });
      } else {
        map.setCenter([latitude, longitude], 14);
      }
      if (userPlacemark) {
        userPlacemark.geometry.setCoordinates([latitude, longitude]);
      } else {
        userPlacemark = new ymaps.Placemark([latitude, longitude], { hintContent: 'Вы здесь' }, { preset: 'islands#blueCircleIcon' });
        map.geoObjects.add(userPlacemark);
      }
    },
    (err) => console.warn('Геолокация недоступна:', err.message),
    { enableHighAccuracy: true, timeout: 8000 }
  );
}
document.getElementById('locate-btn').addEventListener('click', () => locateUser(true));

// --- Выбор типа метки ---
document.querySelectorAll('.type-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const type = btn.dataset.type;
    if (selectedType === type) {
      selectedType = null;
      btn.classList.remove('active');
    } else {
      selectedType = type;
      document.querySelectorAll('.type-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
    }
  });
});

// --- SVG маркеров ---
function getGaiSvg() {
  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 100 100">
      <circle cx="50" cy="50" r="46" fill="#e53935" stroke="#fff" stroke-width="6"/>
      <ellipse cx="50" cy="34" rx="20" ry="7" fill="#fff"/>
      <rect x="38" y="30" width="24" height="4" rx="2" fill="#e53935"/>
      <circle cx="50" cy="46" r="11" fill="#fff"/>
      <path d="M32 80 Q32 60 50 58 Q68 60 68 80 Z" fill="#fff"/>
    </svg>
  `;
}
function getGoodSvg() {
  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 100 100">
      <circle cx="50" cy="50" r="46" fill="#2e9e5b" stroke="#fff" stroke-width="6"/>
      <circle cx="38" cy="42" r="6" fill="#fff"/>
      <circle cx="62" cy="42" r="6" fill="#fff"/>
      <path d="M34 62 Q50 76 66 62" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round"/>
    </svg>
  `;
}
function getBadSvg() {
  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 100 100">
      <circle cx="50" cy="50" r="46" fill="#8a5a2b" stroke="#fff" stroke-width="6"/>
      <circle cx="38" cy="44" r="6" fill="#fff"/>
      <circle cx="62" cy="44" r="6" fill="#fff"/>
      <path d="M34 70 Q50 56 66 70" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round"/>
    </svg>
  `;
}
function getSvgByType(type) {
  if (type === 'good') return getGoodSvg();
  if (type === 'bad') return getBadSvg();
  return getGaiSvg();
}

// --- Загрузка и отрисовка ---
async function loadAndRenderMarkers() {
  if (!map) return;
  const { data, error } = await db.from('gai_posts').select('*').order('created_at', { ascending: false });
  if (error) { console.error('Ошибка загрузки:', error); return; }
  data.forEach((p) => addMarkerToMap(p));
}

function addMarkerToMap(p) {
  if (!map) return;
  const isMine = getMyPostIds().includes(p.id);
  const svg = getSvgByType(p.type || 'gai');

  const balloon = `
    <div>
      <div><b>${p.client_name || p.comment || 'Пост ДПС'}</b></div>
      ${p.characteristic ? `<div style="margin-top:4px">${p.characteristic}</div>` : ''}
      ${isMine ? `<button class="balloon-delete" data-id="${p.id}">Удалить мою метку</button>` : ''}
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
      const btn = document.querySelector(`.balloon-delete[data-id="${p.id}"]`);
      if (btn) {
        btn.addEventListener('click', async () => {
          await deletePost(p.id);
          map.geoObjects.remove(placemark);
          placemark.balloon.close();
        });
      }
    }, 0);
  });

  map.geoObjects.add(placemark);
}

// --- Удаление ---
async function deletePost(id) {
  const { error } = await db.from('gai_posts').delete().eq('id', id);
  if (error) {
    console.error('Ошибка удаления:', error);
    alert('Не удалось удалить метку');
    return;
  }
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
    .subscribe((status) => console.log('Realtime статус:', status));
}

// --- Модальное окно ---
const modal = document.getElementById('modal');
const coordsEl = document.getElementById('modal-coords');
const titleEl = document.getElementById('modal-title');
const nameInput = document.getElementById('modal-name');
const charLabel = document.getElementById('modal-char-label');
const charInput = document.getElementById('modal-char');

function openModal(coords) {
  tempCoords = coords;
  coordsEl.textContent = `Координаты: ${coords[0].toFixed(5)}, ${coords[1].toFixed(5)}`;

  if (selectedType === 'good') {
    titleEl.textContent = 'Хороший клиент';
    charLabel.firstChild.textContent = 'Что хорошего сделал клиент?';
  } else if (selectedType === 'bad') {
    titleEl.textContent = 'Плохой клиент';
    charLabel.firstChild.textContent = 'Что плохого сделал клиент?';
  } else {
    titleEl.textContent = 'Новый пост ДПС';
    charLabel.firstChild.textContent = 'Комментарий';
  }

  nameInput.value = '';
  charInput.value = '';
  modal.classList.remove('hidden');
}

document.getElementById('modal-cancel').addEventListener('click', () => {
  modal.classList.add('hidden');
  tempCoords = null;
});

document.getElementById('modal-save').addEventListener('click', async () => {
  if (!tempCoords) return;
  const type = selectedType || 'gai';
  const { data, error } = await db
    .from('gai_posts')
    .insert({
      lat: tempCoords[0],
      lng: tempCoords[1],
      type,
      client_name: nameInput.value.trim(),
      characteristic: charInput.value.trim(),
      comment: type === 'gai' ? nameInput.value.trim() : null
    })
    .select()
    .single();

  if (error) {
    console.error('Ошибка сохранения:', error);
    alert('Не удалось сохранить метку');
    return;
  }
  addMyPostId(data.id);
  modal.classList.add('hidden');
  tempCoords = null;
});

// --- Нижняя навигация ---
document.querySelectorAll('.nav-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const tab = btn.dataset.tab;
    if (tab === 'list') alert('Раздел «Список» — в разработке');
    if (tab === 'profile') alert('Раздел «Профиль» — в разработке');
  });
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(err => console.warn('SW не зарегистрирован:', err));
  });
}
