import { useState } from 'react';
import { IconButton } from '@mui/material';
import { ImagePlus, Star, X } from 'lucide-react';
import { shrinkPhoto } from '../utils/shrink';

const MAX_PHOTOS = 8;
const VIDEO_MB = 25;

// items: [{ key, src, type, id? , blob? }] in display order. The first photo is the featured one.
export default function MediaPicker({ items, setItems, error }) {
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const count = (type) => items.filter((i) => i.type === type).length;

  const add = async (e) => {
    const files = [...e.target.files];
    e.target.value = '';
    setProblem('');
    setBusy(true);
    let photos = count('image');
    let videos = count('video');
    const added = [];
    for (const file of files) {
      if (file.type.startsWith('video/')) {
        if (videos >= 1) setProblem('Only 1 video can be added.');
        else if (file.size > VIDEO_MB * 1024 * 1024) setProblem(`The video must be under ${VIDEO_MB} MB.`);
        else { videos++; added.push({ key: crypto.randomUUID?.() ?? `${Date.now()}-${added.length}`, type: 'video', blob: file, src: URL.createObjectURL(file) }); }
      } else if (photos >= MAX_PHOTOS) setProblem(`Only ${MAX_PHOTOS} photos can be added.`);
      else {
        try {
          const blob = await shrinkPhoto(file);
          photos++;
          added.push({ key: crypto.randomUUID?.() ?? `${Date.now()}-${added.length}`, type: 'image', blob, src: URL.createObjectURL(blob) });
        } catch { setProblem(`${file.name} could not be opened. Use a JPG or PNG photo.`); }
      }
    }
    setItems((old) => [...old, ...added]);
    setBusy(false);
  };
  const remove = (item) => { if (item.blob) URL.revokeObjectURL(item.src); setItems((old) => old.filter((i) => i !== item)); };
  const feature = (item) => setItems((old) => [item, ...old.filter((i) => i !== item)]);
  const featured = items.find((i) => i.type === 'image');

  return (
    <div>
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
        {items.map((item, i) => (
          <div key={item.key} className="relative aspect-square overflow-hidden rounded-xl bg-sky">
            {item.type === 'video' ? <video src={item.src} muted className="size-full object-cover" /> : <img src={item.src} alt={`Photo ${i + 1}`} className="size-full object-cover" />}
            <IconButton size="small" onClick={() => remove(item)} aria-label={`Remove ${item.type === 'video' ? 'video' : `photo ${i + 1}`}`} sx={{ position: 'absolute', top: 4, right: 4, bgcolor: 'secondary.main', color: '#fff', '&:hover': { bgcolor: 'error.main' } }}><X size={17} /></IconButton>
            {item === featured ? <span className="absolute inset-x-0 bottom-0 bg-navy/85 py-0.5 text-center text-xs font-semibold text-white">Main photo</span>
              : item.type === 'image' && <IconButton size="small" onClick={() => feature(item)} aria-label={`Make photo ${i + 1} the main photo`} title="Make main photo" sx={{ position: 'absolute', bottom: 4, left: 4, bgcolor: '#fff', color: 'primary.main', '&:hover': { bgcolor: '#eaf3ff' } }}><Star size={17} /></IconButton>}
          </div>
        ))}
        <label className="relative grid aspect-square cursor-pointer place-content-center justify-items-center gap-1 rounded-xl border-2 border-dashed border-[#8fb4e8] bg-page p-2 text-center text-sm font-semibold text-primary focus-within:outline-3 focus-within:outline-[#5aa0f2]">
          <ImagePlus size={24} />{busy ? 'Adding…' : 'Add photos'}<input type="file" accept="image/*,video/mp4,video/webm" multiple disabled={busy} onChange={add} className="absolute inset-0 cursor-pointer opacity-0" aria-label="Add photos or a video" />
        </label>
      </div>
      <p className="mt-2 text-sm text-muted">Up to {MAX_PHOTOS} photos and 1 video (MP4, {VIDEO_MB} MB).</p>
      {(problem || error) && <p role="alert" className="mt-1 text-sm font-semibold text-danger">{problem || error}</p>}
    </div>
  );
}
