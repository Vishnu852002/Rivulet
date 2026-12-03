import React from 'react';
import SpotlightCard from './reactbits/SpotlightCard';

export default function SurfaceCard({ children, className = '', style, padded = true, ...rest }) {
  const isLight = typeof document !== 'undefined' && document.documentElement.classList.contains('light-mode');
  return (
    <SpotlightCard
      theme={isLight ? 'light' : 'dark'}
      spotlightColor="var(--accent-soft)"
      intensity={isLight ? 0.14 : 0.2}
      spotlightSize={300}
      borderGlow={0.55}
      radius={16}
      className={className}
      style={{
        padding: padded ? 16 : 0,
        background: isLight
          ? 'linear-gradient(180deg, rgba(255, 255, 255, 0.88) 0%, rgba(255, 255, 255, 0.68) 100%)'
          : 'linear-gradient(180deg, rgba(255, 255, 255, 0.055) 0%, rgba(16, 18, 24, 0.62) 100%)',
        backdropFilter: 'blur(22px) saturate(1.5)',
        WebkitBackdropFilter: 'blur(22px) saturate(1.5)',
        boxShadow: isLight
          ? 'inset 0 1px 0 rgba(255, 255, 255, 0.95), 0 8px 28px rgba(15, 23, 42, 0.06)'
          : 'inset 0 1px 0 rgba(255, 255, 255, 0.09), 0 12px 32px rgba(0, 0, 0, 0.34)',
        ...style,
      }}
      {...rest}
    >
      {children}
    </SpotlightCard>
  );
}
