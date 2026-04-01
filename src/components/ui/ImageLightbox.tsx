import { useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import type { NasaImage } from '../../services/nasaService';

interface ImageLightboxProps {
  images: NasaImage[];
  currentIndex: number;
  onClose: () => void;
  onNavigate: (index: number) => void;
}

/** Upgrade NASA thumbnail URL — try ~large first, fallback chain in onError */
function toLargeUrl(thumbnailUrl: string): string {
  return thumbnailUrl.replace(/~thumb\b/, '~large');
}

function toOrigUrl(thumbnailUrl: string): string {
  return thumbnailUrl.replace(/~thumb\b/, '~orig');
}

function formatDate(dateStr: string): string {
  try {
    const d = new Date(dateStr);
    return d.toLocaleDateString('bg-BG', { year: 'numeric', month: 'long', day: 'numeric' });
  } catch {
    return dateStr;
  }
}

export function ImageLightbox({ images, currentIndex, onClose, onNavigate }: ImageLightboxProps) {
  const image = images[currentIndex];
  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex < images.length - 1;

  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (e.key === 'Escape') onClose();
    if (e.key === 'ArrowLeft' && hasPrev) onNavigate(currentIndex - 1);
    if (e.key === 'ArrowRight' && hasNext) onNavigate(currentIndex + 1);
  }, [onClose, onNavigate, currentIndex, hasPrev, hasNext]);

  useEffect(() => {
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  if (!image) return null;

  const largeUrl = image.thumbnailUrl ? toLargeUrl(image.thumbnailUrl) : null;
  const origUrl = image.thumbnailUrl ? toOrigUrl(image.thumbnailUrl) : null;
  const thumbUrl = image.thumbnailUrl ?? null;

  return createPortal(
    <AnimatePresence>
      <motion.div
        key="lightbox-overlay"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.25 }}
        onClick={onClose}
        style={{
          position: 'fixed', inset: 0, zIndex: 9999,
          background: 'rgba(0, 0, 0, 0.9)',
          display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center',
          cursor: 'pointer',
        }}
      >
        {/* Image container */}
        <motion.div
          key={`lightbox-img-${currentIndex}`}
          initial={{ opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          transition={{ duration: 0.3 }}
          onClick={(e) => e.stopPropagation()}
          style={{
            position: 'relative', maxWidth: '85vw', maxHeight: '75vh',
            display: 'flex', flexDirection: 'column', alignItems: 'center',
            cursor: 'default',
          }}
        >
          {largeUrl && (
            <img
              src={largeUrl}
              alt={image.title}
              onError={(e) => {
                const img = e.currentTarget;
                if (origUrl && img.src !== origUrl) {
                  img.src = origUrl;
                } else if (thumbUrl && img.src !== thumbUrl) {
                  img.src = thumbUrl;
                }
              }}
              style={{
                maxWidth: '100%', maxHeight: '70vh',
                objectFit: 'contain', borderRadius: 4,
                border: '1px solid rgba(255,255,255,0.08)',
              }}
            />
          )}

          {/* Caption */}
          <div style={{
            marginTop: 12, textAlign: 'center',
            maxWidth: 600, padding: '0 16px',
          }}>
            <div style={{
              fontSize: 13, fontWeight: 600, color: '#e8e8ed',
              letterSpacing: '0.03em', lineHeight: 1.4,
            }}>
              {image.title}
            </div>
            {image.dateCreated && (
              <div style={{
                fontSize: 11, color: 'rgba(255,255,255,0.4)',
                marginTop: 4, letterSpacing: '0.04em',
              }}>
                {formatDate(image.dateCreated)}
              </div>
            )}
          </div>
        </motion.div>

        {/* Navigation arrows */}
        {hasPrev && (
          <button
            onClick={(e) => { e.stopPropagation(); onNavigate(currentIndex - 1); }}
            style={{
              position: 'fixed', left: 20, top: '50%', transform: 'translateY(-50%)',
              background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.12)',
              borderRadius: '50%', width: 44, height: 44,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: 'pointer', color: 'rgba(255,255,255,0.7)',
              fontSize: 20, transition: 'background 0.2s, color 0.2s',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.15)'; e.currentTarget.style.color = '#fff'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.08)'; e.currentTarget.style.color = 'rgba(255,255,255,0.7)'; }}
            aria-label="Previous image"
          >
            &#8249;
          </button>
        )}
        {hasNext && (
          <button
            onClick={(e) => { e.stopPropagation(); onNavigate(currentIndex + 1); }}
            style={{
              position: 'fixed', right: 20, top: '50%', transform: 'translateY(-50%)',
              background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.12)',
              borderRadius: '50%', width: 44, height: 44,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: 'pointer', color: 'rgba(255,255,255,0.7)',
              fontSize: 20, transition: 'background 0.2s, color 0.2s',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.15)'; e.currentTarget.style.color = '#fff'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.08)'; e.currentTarget.style.color = 'rgba(255,255,255,0.7)'; }}
            aria-label="Next image"
          >
            &#8250;
          </button>
        )}

        {/* Close button */}
        <button
          onClick={onClose}
          style={{
            position: 'fixed', top: 20, right: 20,
            background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.12)',
            borderRadius: '50%', width: 40, height: 40,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            cursor: 'pointer', color: 'rgba(255,255,255,0.6)',
            fontSize: 18, transition: 'background 0.2s, color 0.2s',
          }}
          onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.15)'; e.currentTarget.style.color = '#fff'; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.08)'; e.currentTarget.style.color = 'rgba(255,255,255,0.6)'; }}
          aria-label="Close lightbox"
        >
          &#x2715;
        </button>

        {/* Image counter */}
        <div style={{
          position: 'fixed', bottom: 20,
          fontSize: 11, color: 'rgba(255,255,255,0.35)',
          letterSpacing: '0.08em',
        }}>
          {currentIndex + 1} / {images.length}
        </div>
      </motion.div>
    </AnimatePresence>,
    document.body,
  );
}
