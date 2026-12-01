import React from 'react';
import BlurText from './reactbits/BlurText';

export default function PageHeader({ title, subtitle, right }) {
  return (
    <div
      className="page-header"
      style={{
        flexDirection: 'column',
        alignItems: 'center',
        textAlign: 'center',
        gap: 6,
        marginBottom: 16,
      }}
    >
      <BlurText
        text={title}
        animateBy="words"
        direction="bottom"
        delay={40}
        duration={0.45}
        className="page-title"
        style={{ justifyContent: 'center' }}
      />
      {subtitle && <p className="page-subtitle">{subtitle}</p>}
      {right && <div style={{ marginTop: 4 }}>{right}</div>}
    </div>
  );
}
