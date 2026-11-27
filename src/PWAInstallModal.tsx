import { FC, useEffect } from 'react';
import { X, Share, PlusSquare, Monitor, Smartphone, Download } from 'lucide-react';
import GlowCard from './GlowCard';

interface PWAInstallModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PWAInstallModal: FC<PWAInstallModalProps> = ({ isOpen, onClose }) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isIOS = typeof navigator !== 'undefined' && /iPad|iPhone|iPod/.test(navigator.userAgent) && !(window as unknown as { MSStream?: unknown }).MSStream;

  return (
    <div 
      className="modal-overlay" 
      onClick={onClose} 
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.7)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 10000,
        padding: '1rem'
      }}
    >
      <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: '440px' }}>
        <GlowCard className="pwa-modal-card" style={{ position: 'relative', padding: '1.75rem' }}>
          <button 
            onClick={onClose} 
            title="Close modal"
            style={{
              position: 'absolute',
              top: '1rem',
              right: '1rem',
              background: 'transparent',
              border: 'none',
              color: 'var(--color-text-muted)',
              cursor: 'pointer',
              padding: '0.35rem',
              borderRadius: '8px'
            }}
          >
            <X size={20} />
          </button>

          <div style={{ textAlign: 'center', marginBottom: '1.25rem' }}>
            <div style={{
              width: '60px',
              height: '60px',
              borderRadius: '18px',
              background: 'var(--color-primary-light)',
              color: 'var(--color-primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 0.85rem auto',
              boxShadow: '0 4px 14px var(--glow-color-1)'
            }}>
              <Download size={30} />
            </div>
            <h3 style={{ margin: 0, fontSize: '1.3rem', fontFamily: 'var(--font-heading)', color: 'var(--color-heading)', fontWeight: 700 }}>
              Install Streak 7
            </h3>
            <p style={{ margin: '0.35rem 0 0 0', fontSize: '0.9rem', color: 'var(--color-text-muted)' }}>
              Access Streak 7 anytime directly from your mobile home screen or laptop desktop!
            </p>
          </div>

          {isIOS ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', fontSize: '0.9rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', background: 'var(--color-bg)', padding: '0.85rem 1rem', borderRadius: '12px', border: '1px solid var(--color-border)' }}>
                <Share size={22} style={{ color: 'var(--color-primary)', flexShrink: 0 }} />
                <span>1. Tap the <strong>Share</strong> button in Safari's bottom toolbar.</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', background: 'var(--color-bg)', padding: '0.85rem 1rem', borderRadius: '12px', border: '1px solid var(--color-border)' }}>
                <PlusSquare size={22} style={{ color: 'var(--color-primary)', flexShrink: 0 }} />
                <span>2. Scroll down & select <strong>Add to Home Screen</strong>.</span>
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', fontSize: '0.9rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', background: 'var(--color-bg)', padding: '0.85rem 1rem', borderRadius: '12px', border: '1px solid var(--color-border)' }}>
                <Smartphone size={22} style={{ color: 'var(--color-primary)', flexShrink: 0 }} />
                <span><strong>Mobile Chrome / Edge</strong>: Tap menu (⋮) → select <strong>Add to Home screen</strong> or <strong>Install app</strong>.</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', background: 'var(--color-bg)', padding: '0.85rem 1rem', borderRadius: '12px', border: '1px solid var(--color-border)' }}>
                <Monitor size={22} style={{ color: 'var(--color-primary)', flexShrink: 0 }} />
                <span><strong>Laptop Chrome / Edge</strong>: Click the install icon (⊕) in the browser address bar.</span>
              </div>
            </div>
          )}

          <button 
            onClick={onClose}
            style={{
              marginTop: '1.35rem',
              width: '100%',
              backgroundColor: 'var(--color-primary)',
              color: '#FFFFFF',
              border: 'none',
              borderRadius: '10px',
              padding: '0.85rem',
              fontWeight: 700,
              fontSize: '0.95rem',
              cursor: 'pointer',
              transition: 'all 0.2s ease'
            }}
          >
            Got it!
          </button>
        </GlowCard>
      </div>
    </div>
  );
};
