const SUPABASE_URL = 'https://srktkgyicbdkqbtiqpvb.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_-2aTMSxVbsdmMt3I2CE_Dw_Tbgq0-k-';

const { createClient } = supabase;
const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// --- Загрузочный экран ---
window.addEventListener('load', () => {
  setTimeout(() => {
    document.getElementById('splash').classList.add('hide'); 
  }, 1600);
});

let map = null;
let tempCoords = null;

// --- Инициализация Яндекс Карт ---
ymaps.ready(() => {
  map = new ymaps.Map('map', {
    center: [55.751244, 37.618423],
    zoom: 12,
    controls: ['zoomControl']
  });

  map.events.add('click', (e) => {
    const coords = e.get('coords');
    openModal(coords);
  });

  loadAndRenderMarkers();
  subscribeRealtime();

  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        map.setCenter([latitude, longitude], 14);
        const you = new ymaps.Placemark([latitude, longitude], {
          hintContent: 'Вы здесь'
        }, { preset: 'islands#blueCircleIcon' });
        map.geoObjects.add(you);
      },
      (err) => console.warn('Геолокация недоступна:', err.message),
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }
});

// --- SVG маркера ---
function getMarkerSvg() {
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

// --- Загрузка и отрисовка ---
async function loadAndRenderMarkers() {
  if (!map) return;

  const { data, error } = await db
    .from('gai_posts')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Ошибка загрузки:', error);
    return;
  }

  data.forEach((p) => addMarkerToMap(p));
}

function addMarkerToMap(p) {
  if (!map) return;

  const placemark = new ymaps.Placemark([p.lat, p.lng], {
    balloonContent: p.comment || 'Пост ДПС',
    hintContent: 'Пост ДПС'
  }, {
    iconLayout: 'default#imageWithContent',
    iconImageHref: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(getMarkerSvg()),
    iconImageSize: [40, 40],
    iconImageOffset: [-20, -20],
    isGaiMarker: true
  });

  map.geoObjects.add(placemark);
}

// --- Realtime подписка ---
function subscribeRealtime() {
  db.channel('gai-posts-changes')
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'gai_posts' },
      (payload) => {
        addMarkerToMap(payload.new);
      }
    )
    .subscribe((status) => {
      console.log('Realtime статус:', status);
    });
}

// --- Модальное окно ---
const modal = document.getElementById('modal');
const coordsEl = document.getElementById('modal-coords');
const commentInput = document.getElementById('modal-comment');

function openModal(coords) {
  tempCoords = coords;
  coordsEl.textContent = `Координаты: ${coords[0].toFixed(5)}, ${coords[1].toFixed(5)}`;
  commentInput.value = '';
  modal.classList.remove('hidden');
}

document.getElementById('modal-cancel').addEventListener('click', () => {
  modal.classList.add('hidden');
  tempCoords = null;
});

document.getElementById('modal-save').addEventListener('click', async () => {
  if (!tempCoords) return;

  const { error } = await db
    .from('gai_posts')
    .insert({
      lat: tempCoords[0],
      lng: tempCoords[1],
      comment: commentInput.value.trim()
    });

  if (error) {
    console.error('Ошибка сохранения:', error);
    alert('Не удалось сохранить пост');
    return;
  }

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

// --- Service Worker ---
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch((err) => {
      console.warn('SW не зарегистрирован:', err);
    });
  });
}
