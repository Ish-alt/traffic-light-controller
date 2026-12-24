// src/components/Intersection.jsx
import React from 'react';
import { computeGreenTime, LANES } from '../traffic/controller';
import SignalHead from './SignalHead';

const PHASE_LABEL = {
  GREEN: 'GREEN',
  YELLOW: 'YELLOW',
  ALL_RED: 'ALL RED',
};

const AREA = {
  N: { gridArea: '1 / 2' },
  W: { gridArea: '2 / 1' },
  E: { gridArea: '2 / 3' },
  S: { gridArea: '3 / 2' },
};

function Approach({ lane, data, isCurrent, phase, config }) {
  const light =
    !isCurrent ? 'red' : phase === 'GREEN' ? 'green' : phase === 'YELLOW' ? 'yellow' : 'red';
  const count = Math.ceil(data.vehicles);
  const recommendedGreen = computeGreenTime(count, config);

  return (
    <div className={`approach ${isCurrent ? 'is-current' : ''}`} style={AREA[lane.id]}>
      <div className="approach-top">
        <span className="approach-name">{lane.label}</span>
        <span className={`approach-count ${count > 0 ? 'has' : ''}`}>
          {count} <small>veh</small>
        </span>
      </div>

      <SignalHead light={light} />

      <div className="queue" aria-hidden="true">
        {Array.from({ length: Math.min(count, 14) }).map((_, i) => (
          <span key={i} className="car" />
        ))}
      </div>

      <div className="approach-foot">
        {recommendedGreen}s recommended
      </div>
    </div>
  );
}

export default function Intersection({ state }) {
  const { lanes, current, phase, remaining, phaseDuration, config } = state;
  const activeId = current >= 0 ? LANES[current].id : null;
  const frac = phaseDuration > 0 ? remaining / phaseDuration : 0;

  const R = 46;
  const C = 2 * Math.PI * R;

  return (
    <div className="intersection">
      {LANES.map((lane) => (
        <Approach
          key={lane.id}
          lane={lane}
          data={lanes[lane.id]}
          isCurrent={phase !== 'ALL_RED' && lane.id === activeId}
          phase={phase}
          config={config}
        />
      ))}

      <div className="hub" style={{ gridArea: '2 / 2' }}>
        <svg className="ring" viewBox="0 0 120 120">
          <circle cx="60" cy="60" r={R} className="ring-track" />
          <circle
            cx="60"
            cy="60"
            r={R}
            className={`ring-progress phase-${phase.toLowerCase()}`}
            strokeDasharray={C}
            strokeDashoffset={C * (1 - frac)}
            transform="rotate(-90 60 60)"
          />
        </svg>
        <div className="hub-inner">
          <span className={`hub-phase phase-${phase.toLowerCase()}`}>
            {PHASE_LABEL[phase]}
          </span>
          <span className="hub-time">{remaining.toFixed(1)}s</span>
          <span className="hub-lane">
            {phase === 'ALL_RED' ? 'CLEARANCE' : LANES[current].label}
          </span>
        </div>
      </div>
    </div>
  );
}