import React from 'react';
import SpotlightCard from './reactbits/SpotlightCard';

export default function SurfaceCard({ children, className = '', style, padded = true, ...rest }) {
  const isLight = typeof document !== 'undefined' && document.documentElement.classList.contains('light-mode');
  return (
    <SpotlightCard
      theme={isLight ? 'light' : 'dark'}
      spotlightColor={isLight ? 'rgba(2, 132, 199, 0.14)' : 'rgba(56, 189, 248, 0.16)'}
      intensity={isLight ? 0.12 : 0.16}
      spotlightSize={280}
      borderGlow={0.45}
      radius={14}
      className={className}
      style={{
        padding: padded ? 16 : 0,
        backgroundColor: isLight ? 'rgba(255, 255, 255, 0.82)' : 'rgba(20, 23, 30, 0.72)',
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
        ...style,
      }}
      {...rest}
    >
      {children}
    </SpotlightCard>
  );
}
