'use client';

import React, { useState } from 'react';
import { stairsImages, flooringImages, commercialImages } from '@/data/galleryImages';
import PhotoViewer from '@/components/PhotoViewer';
import PhotoTileCue from '@/components/PhotoTileCue';
import { track } from '@/lib/track';

export default function GalleryInteractive() {
  const [activeTab, setActiveTab] = useState('stairs');
  const [openPhoto, setOpenPhoto] = useState(null); // its number inside the tab, or null

  const tabs = [
    { id: 'stairs', label: 'Staircase Projects', count: stairsImages.length },
    { id: 'flooring', label: 'Flooring Installations', count: flooringImages.length },
    { id: 'commercial', label: 'Commercial Projects', count: commercialImages.length },
  ];

  const images = { stairs: stairsImages, flooring: flooringImages, commercial: commercialImages }[activeTab];

  return (
    <>
      <div className="flex justify-center gap-4 mb-10 flex-wrap">
        {tabs.map(tab => (
          <button
            key={tab.id}
            type="button"
            aria-pressed={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`min-h-tap px-5 py-2.5 rounded-full text-sm font-semibold transition-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
              activeTab === tab.id
                ? 'bg-amber-500 text-slate-900 shadow-lg shadow-amber-200'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            {tab.label} ({tab.count})
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
        {images.map((img, idx) => (
          <button
            key={idx}
            type="button"
            aria-haspopup="dialog"
            className="group relative block w-full min-w-0 overflow-hidden rounded-photo cursor-pointer shadow-sm transition-shadow [@media(hover:hover)_and_(pointer:fine)]:hover:shadow-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            onClick={() => { track('photo_open'); setOpenPhoto(idx); }}
          >
            <img
              src={img.url}
              alt={img.alt_text || img.alt || 'BBS Flooring project'}
              className="w-full aspect-square object-cover group-active:brightness-90 motion-safe:[@media(hover:hover)_and_(pointer:fine)]:group-hover:scale-105 motion-safe:transition-transform motion-safe:duration-300"
              loading="lazy"
            />
            <PhotoTileCue />
          </button>
        ))}
      </div>

      {openPhoto != null && (
        <PhotoViewer
          photos={images.map((img) => ({ url: img.url, alt: img.alt_text || img.alt || 'BBS Flooring project', caption: img.caption }))}
          index={openPhoto}
          onIndexChange={setOpenPhoto}
          onClose={() => setOpenPhoto(null)}
        />
      )}
    </>
  );
}
