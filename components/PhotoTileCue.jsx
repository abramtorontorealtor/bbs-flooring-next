import { Expand } from 'lucide-react';

/**
 * 'This photo opens': the full-screen sign in the corner of a job photo tile (components/PhotoGrid.jsx,
 * components/GalleryInteractive.jsx). The tile is the button, named by its photo; this is only the picture on it.
 * Touch: always there. Mouse: on hover and on keyboard focus. The tile needs `group relative`.
 */
export default function PhotoTileCue() {
  return (
    <span aria-hidden="true" className="pointer-events-none absolute bottom-[8px] right-[8px] z-10 grid size-[32px] place-items-center rounded-full bg-page/90 shadow-control text-ink group-active:bg-page motion-safe:transition-opacity duration-150 [@media(hover:hover)_and_(pointer:fine)]:opacity-0 [@media(hover:hover)_and_(pointer:fine)]:group-hover:opacity-100 [@media(hover:hover)_and_(pointer:fine)]:group-focus-visible:opacity-100">
      <Expand size={18} strokeWidth={2} />
    </span>
  );
}
