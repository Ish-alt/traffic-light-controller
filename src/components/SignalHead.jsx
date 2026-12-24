// src/components/SignalHead.jsx
import React from 'react';

export default function SignalHead({ light }) {
  return (
    <div className="signal" role="img" aria-label={`Signal is ${light}`}>
      <span className={`lamp red ${light === 'red' ? 'on' : ''}`} />
      <span className={`lamp yellow ${light === 'yellow' ? 'on' : ''}`} />
      <span className={`lamp green ${light === 'green' ? 'on' : ''}`} />
    </div>
  );
}