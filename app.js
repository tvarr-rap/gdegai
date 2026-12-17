const STORAGE_KEY = 'gdegai_posts_v1';

// --- Загрузочный экран ---
window.addEventListener('load', () => {
  setTimeout(() => {
    document.getElementById('splash').classList.add('hide');
  }, 1600);
});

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
let map = null;
let tempCoords = null;

// --- Инициализация Яндекс Карт ---
ymaps.ready(() => {
  map = new ymaps.Map('map', {
    center: [55.751244, 37.618423],
    zoom: 12,
    controls: ['zoomControl']
  });

  // Клик по карте → модальное окно с координатами
  map.events.add('click', (e) => {
    const coords = e.get('coords'); // [lat, lng]
    openModal(coords);
  });

  renderMarkers();

  // Геолокация
  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        map.setCenter([latitude, longitude], 14);
        const you = new ymaps.Placemark([latitude, longitude], {
          hintContent: 'Вы здесь'
        }, {
          preset: 'islands#blueCircleIcon'
        });
        map.geoObjects.add(you);
      },
      (err) => console.warn('Геолокация недоступна:', err.message),
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }
});

// --- Отрисовка меток ---
function renderMarkers() {
  if (!map) return;
  // Удаляем старые метки (кроме метки "вы здесь" — она не в этой группе)
  map.geoObjects.each((obj) => {
    if (obj.options && obj.options.get('isGaiMarker')) {
      map.geoObjects.remove(obj);
    }
  });

  posts.forEach((p) => {
    const placemark = new ymaps.Placemark([p.lat, p.lng], {
      balloonContent: p.comment || 'Пост ДПС',
      hintContent: 'Пост ДПС'
    }, {
      preset: 'islands#blueCircleDotIcon',
      isGaiMarker: true
    });
    map.geoObjects.add(placemark);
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

document.getElementById('modal-save').addEventListener('click', () => {
  if (!tempCoords) return;
  posts.push({
    lat: tempCoords[0],
    lng: tempCoords[1],
    comment: commentInput.value.trim(),
    ts: Date.now()
  });
  savePosts(posts);
  renderMarkers();
  modal.classList.add('hidden');
  tempCoords = null;
});

// --- Нижняя навигация (заглушки) ---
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
