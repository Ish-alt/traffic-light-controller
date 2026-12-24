// src/App.jsx
import React, { useEffect, useReducer } from 'react';
import {
  LANES,
  createInitialState,
  reducer,
} from './traffic/controller';
import Intersection from './components/Intersection';
import ControlPanel from './components/ControlPanel';
import './App.css';

export default function App() {
  const [state, dispatch] = useReducer(reducer, undefined, () =>
    createInitialState()
  );

  // Main simulation loop: 100 ms ticks -> smooth countdown
  useEffect(() => {
    if (!state.running) return;
    const dt = state.config.tickMs / 1000;
    const id = setInterval(() => dispatch({ type: 'TICK', dt }), state.config.tickMs);
    return () => clearInterval(id);
  }, [state.running, state.config.tickMs]);

  const activeLane = state.phase === 'ALL_RED' ? 'None (clearance)' : LANES[state.current].label;

  return (
    <div className="app">
      <header className="topbar">
        <div>
          <h1>Adaptive Traffic Light Controller</h1>
          <p className="sub">
            Camera-assisted traffic simulation · green-time recommendations from detected demand
          </p>
        </div>
        <div className={`status-pill ${state.running ? 'live' : 'idle'}`}>
          <span className="dot" />
          {state.running ? 'RUNNING' : 'PAUSED'}
        </div>
      </header>

      <main className="layout">
        <section className="stage">
          <Intersection state={state} />
        </section>

        <aside className="panel">
          <ControlPanel state={state} dispatch={dispatch} />
        </aside>
      </main>

      <footer className="foot">
        Active lane: <strong>{activeLane}</strong> · Phase:{' '}
        <strong>{state.phase.replace('_', ' ')}</strong> · Cycles:{' '}
        <strong>{state.cycle}</strong>
      </footer>
    </div>
  );
}