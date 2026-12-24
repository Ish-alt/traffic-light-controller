import React from 'react';
import { LANES, computeGreenTime } from '../traffic/controller';
import CameraDetector from './CameraDetector';

function Slider({ label, value, min, max, step = 1, unit = '', onChange, disabled = false }) {
  return (
    <label className="slider">
      <span className="slider-label">
        {label} <em>{value}{unit}</em>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}

export default function ControlPanel({ state, dispatch }) {
  const { config, lanes, sensorMode, running, pendingPriority } = state;

  const patchConfig = (patch) =>
    dispatch({ type: 'SET_CONFIG', patch });

  return (
    <div className="controls">
      {/* ---- Run controls ---- */}
      <div className="card">
        <h2>Operation</h2>
        <div className="btn-row">
          <button
            className={`btn primary ${running ? 'stop' : ''}`}
            onClick={() => dispatch({ type: 'TOGGLE_RUNNING' })}
          >
            {running ? 'Pause' : 'Start'}
          </button>
          <button className="btn" onClick={() => dispatch({ type: 'RESET' })}>
            Reset
          </button>
        </div>

        <div className="segmented">
          <button
            className={sensorMode === 'auto' ? 'active' : ''}
            onClick={() => dispatch({ type: 'SET_SENSOR_MODE', mode: 'auto' })}
          >
            Simulation
          </button>
          <button
            className={sensorMode === 'camera' ? 'active' : ''}
            onClick={() => dispatch({ type: 'SET_SENSOR_MODE', mode: 'camera' })}
          >
            Camera
          </button>
          <button
            className={sensorMode === 'manual' ? 'active' : ''}
            onClick={() => dispatch({ type: 'SET_SENSOR_MODE', mode: 'manual' })}
          >
            Manual
          </button>
        </div>
      </div>

      {sensorMode === 'camera' && (
        <CameraDetector
          onCounts={(counts) => dispatch({ type: 'SET_CAMERA_COUNTS', counts })}
        />
      )}

      {/* ---- Manual traffic input ---- */}
      <div className="card">
        <h2>{sensorMode === 'camera' ? 'Detected vehicles by lane' : 'Queue input'}</h2>
        <p className="hint">
          {sensorMode === 'auto'
            ? 'Simulation mode is on — arrivals are generated automatically.'
            : sensorMode === 'camera'
              ? 'Camera counts update live. Green times are recommendations based on the configured demand.'
              : 'Set the number of waiting vehicles per lane.'}
        </p>
        {LANES.map((lane) => {
          const v = Math.round(lanes[lane.id].vehicles);
          const green = computeGreenTime(v, config);
          return (
            <Slider
              key={lane.id}
              label={`${lane.label}`}
              value={v}
              min={0}
              max={40}
              unit={` veh → ${green}s`}
              disabled={sensorMode !== 'manual'}
              onChange={(value) =>
                dispatch({ type: 'SET_VEHICLES', laneId: lane.id, value })
              }
            />
          );
        })}
      </div>

      {/* ---- Emergency pre-emption ---- */}
      <div className="card">
        <h2>Emergency pre-emption</h2>
        <p className="hint">
          Truncates the current green, runs yellow + all-red, then gives the
          requested lane priority.
        </p>
        <div className="btn-grid">
          {LANES.map((lane) => (
            <button
              key={lane.id}
              className={`btn danger ${
                pendingPriority === LANES.indexOf(lane) ? 'pending' : ''
              }`}
              onClick={() => dispatch({ type: 'EMERGENCY', laneId: lane.id })}
            >
              {lane.label}
            </button>
          ))}
        </div>
      </div>

      {/* ---- Timing parameters ---- */}
      <div className="card">
        <h2>Signal timing</h2>
        <Slider
          label="Min green"
          value={config.minGreen}
          min={4}
          max={Math.min(20, config.maxGreen)}
          unit="s"
          onChange={(v) => patchConfig({ minGreen: v })}
        />
        <Slider
          label="Max green"
          value={config.maxGreen}
          min={Math.max(15, config.minGreen)}
          max={90}
          unit="s"
          onChange={(v) => patchConfig({ maxGreen: v })}
        />
        <Slider
          label="Seconds / vehicle"
          value={config.secondsPerVehicle}
          min={0.5}
          max={5}
          step={0.5}
          unit="s"
          onChange={(v) => patchConfig({ secondsPerVehicle: v })}
        />
        <Slider
          label="Yellow"
          value={config.yellow}
          min={2}
          max={6}
          unit="s"
          onChange={(v) => patchConfig({ yellow: v })}
        />
        <Slider
          label="All-red"
          value={config.allRed}
          min={0}
          max={5}
          unit="s"
          onChange={(v) => patchConfig({ allRed: v })}
        />
      </div>

      {/* ---- Live stats ---- */}
      <div className="card">
        <h2>Lane statistics</h2>
        <table className="stats">
          <thead>
            <tr>
              <th>Lane</th>
              <th>Queue</th>
              <th>Next green</th>
              <th>Served</th>
            </tr>
          </thead>
          <tbody>
            {LANES.map((lane) => (
              <tr key={lane.id}>
                <td>{lane.label}</td>
                <td>{Math.round(lanes[lane.id].vehicles)}</td>
                <td>{computeGreenTime(Math.ceil(lanes[lane.id].vehicles), config)}s</td>
                <td>{Math.round(lanes[lane.id].served)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}