import { useEffect, useRef, useState } from 'react';
import 'leaflet/dist/leaflet.css';

const PIN = '<svg viewBox="0 0 24 24"><path d="M12 22s7-7 7-12a7 7 0 1 0-14 0c0 5 7 12 7 12z"/><circle cx="12" cy="10" r="2.5" fill="#fff"/></svg>';

// point: [lat, lng] or null. approximate: draws a circle instead of a pin. onPick: lets the student place the pin.
export default function RoomMap({ point, centre, approximate, onPick }) {
  const box = useRef(null);
  const live = useRef({});
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const pick = useRef(onPick);
  useEffect(() => { pick.current = onPick; });

  useEffect(() => {
    let map;
    let gone = false;
    import('leaflet').then(({ default: L }) => {
      if (gone) return;
      map = L.map(box.current, { scrollWheelZoom: false }).setView(point ?? centre ?? [18.5204, 73.8567], point ? (approximate ? 14 : 16) : 11);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' }).addTo(map);
      if (pick.current) map.on('click', (e) => pick.current(e.latlng.lat, e.latlng.lng));
      live.current = { L, map };
      setReady(true);
    }).catch(() => setFailed(true));
    return () => { gone = true; map?.remove(); live.current = {}; };
  }, []);

  const [lat, lng] = point ?? [];
  useEffect(() => {
    const { L, map } = live.current;
    if (!ready || !map) return undefined;
    if (lat == null) return undefined;
    const shape = approximate
      ? L.circle([lat, lng], { radius: 700, color: '#075bc8', fillOpacity: 0.15 })
      : L.marker([lat, lng], { icon: L.divIcon({ className: 'pin', html: PIN, iconSize: [38, 38], iconAnchor: [19, 36] }), draggable: Boolean(pick.current), alt: 'Room location' });
    shape.addTo(map);
    if (!approximate) shape.on('dragend', () => { const p = shape.getLatLng(); pick.current?.(p.lat, p.lng); });
    if (!map.getBounds().contains([lat, lng])) map.setView([lat, lng], 16);
    return () => { shape.remove(); };
  }, [ready, lat, lng, approximate]);

  const [cLat, cLng] = centre ?? [];
  useEffect(() => { if (ready && cLat != null && lat == null) live.current.map?.setView([cLat, cLng], 12); }, [ready, cLat, cLng]);

  return failed ? <p className="text-muted">The map could not load.</p> : <div ref={box} className="map" />;
}
