import { siGooglemaps, siWhatsapp } from 'simple-icons';

// The official logos, from simple-icons, in the colour each company uses.
const ICONS = { whatsapp: siWhatsapp, maps: siGooglemaps };
export default function BrandIcon({ name, size = 20, color = true }) {
  const icon = ICONS[name];
  return <svg viewBox="0 0 24 24" width={size} height={size} fill={color ? `#${icon.hex}` : 'currentColor'} aria-hidden="true"><path d={icon.path} /></svg>;
}
