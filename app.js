const STORAGE_KEY = 'gdegai_posts_v1';

// --- Загрузочный экран ---
window.addEventListener('load', () => {
  setTimeout(() => {
    document.getElementById('splash').classList.add('hide');
  }, 1600);
});

// --- Карта ---
const map = L.map('map', {
  zoomControl: false,
  attributionControl: false
}).setView([55.751244, 37.618423], 12); // Москва по умолчанию

L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19
}).addTo(map);

// --- Хранилище ---
function loadPosts() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
  } catch {
    return [];
  }
}
function savePosts(posts) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(posts));
}

let posts = loadPosts();
let tempLatLng = null;

// --- Отрисовка маркеров ---
const markersLayer = L.layerGroup().addTo(map);

function renderMarkers() {
  markersLayer.clearLayers();
  posts.forEach(p => {
    const icon = L.divIcon({
      className: '',
      html: '<div class="gai-marker">!</div>',
      iconSize: [28, 28],
      iconAnchor: [14, 14]
    });
    const m = L.marker([p.lat, p.lng], { icon }).addTo(markersLayer);
    if (p.comment) m.bindPopup(p.comment);
    else m.bindPopup('Пост ДПС');
  });
}
renderMarkers();

// --- Геолокация ---
function locateUser() {
  if (!navigator.geolocation) return;
  navigator.geolocation.getCurrentPosition(
    pos => {
      const { latitude, longitude } = pos.coords;
      map.setView([latitude, longitude], 14);
      L.circleMarker([latitude, longitude], {
        radius: 7,
        color: '#2f7bff',
        fillColor: '#2f7bff',
        fillOpacity: 1
      }).addTo(map).bindPopup('Вы здесь');
    },
    err => console.warn('Геолокация недоступна:', err.message),
    { enableHighAccuracy: true, timeout: 8000 }
  );
}
locateUser();

// --- Добавление поста ---
const modal = document.getElementById('modal');
const coordsEl = document.getElementById('modal-coords');
const commentInput = document.getElementById('modal-comment');

document.getElementById('add-btn').addEventListener('click', () => {
  const center = map.getCenter();
  tempLatLng = { lat: center.lat, lng: center.lng };
  coordsEl.textContent = `Координаты: ${center.lat.toFixed(5)}, ${center.lng.toFixed(5)}`;
  commentInput.value = '';
  modal.classList.remove('hidden');
});

document.getElementById('modal-cancel').addEventListener('click', () => {
  modal.classList.add('hidden');
  tempLatLng = null;
});

document.getElementById('modal-save').addEventListener('click', () => {
  if (!tempLatLng) return;
  posts.push({
    lat: tempLatLng.lat,
    lng: tempLatLng.lng,
    comment: commentInput.value.trim(),
    ts: Date.now()
  });
  savePosts(posts);
  renderMarkers();
  modal.classList.add('hidden');
  tempLatLng = null;
});

// --- Нижняя навигация (заглушки) ---
document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const tab = btn.dataset.tab;
    if (tab === 'list') alert('Раздел «Список» — в разработке');
    if (tab === 'profile') alert('Раздел «Профиль» — в разработке');
  });
});

// --- Service Worker ---
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(err => {
      console.warn('SW не зарегистрирован:', err);
    });
  });
}