import { icon } from './ui.js';

// Used to centre the map when a student types a city. Other cities still work; the student moves the map.
export const CITIES = {
  Pune: [18.5204, 73.8567], 'Pimpri-Chinchwad': [18.6298, 73.7997], Mumbai: [19.076, 72.8777], 'Navi Mumbai': [19.033, 73.0297],
  Thane: [19.2183, 72.9781], Nagpur: [21.1458, 79.0882], Nashik: [19.9975, 73.7898], 'Chhatrapati Sambhajinagar': [19.8762, 75.3433],
  Kolhapur: [16.705, 74.2433], Sangli: [16.8524, 74.5815], Satara: [17.6805, 74.0183], Solapur: [17.6599, 75.9064],
  Ahilyanagar: [19.0948, 74.748], Amravati: [20.932, 77.7523], Nanded: [19.1383, 77.321], Latur: [18.4088, 76.5604],
  Jalgaon: [21.0077, 75.5626], Akola: [20.7002, 77.0082], Karad: [17.2885, 74.1844], Baramati: [18.1515, 74.5777],
};

let loading;
function leaflet() {
  loading ??= new Promise((resolve, reject) => {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = '/vendor/leaflet/leaflet.css';
    const js = document.createElement('script');
    js.src = '/vendor/leaflet/leaflet.js';
    js.onload = () => resolve(window.L);
    js.onerror = () => { loading = undefined; reject(new Error('The map could not load.')); };
    document.head.append(css, js);
  });
  return loading;
}

export async function showMap(el, { point, onPick }) {
  const L = await leaflet();
  if (!el.isConnected) return null;
  const map = L.map(el, { scrollWheelZoom: false }).setView(point ?? CITIES.Pune, point ? 15 : 11);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  }).addTo(map);
  const pin = L.divIcon({ className: 'pin', html: String(icon('pin')), iconSize: [38, 38], iconAnchor: [19, 36] });
  let marker;
  const place = (p) => {
    if (marker) return marker.setLatLng(p);
    marker = L.marker(p, { icon: pin, draggable: Boolean(onPick), alt: 'Room location' }).addTo(map);
    if (onPick) marker.on('dragend', () => onPick(marker.getLatLng()));
  };
  if (point) place(point);
  if (onPick) map.on('click', (e) => { place(e.latlng); onPick(e.latlng); });
  return {
    centre: (p) => map.setView(p, 12),
    pick: (p) => { map.setView(p, 16); place(p); onPick({ lat: p[0], lng: p[1] }); },
    hasPin: () => Boolean(marker),
  };
}
