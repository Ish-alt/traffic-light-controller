import React, { useEffect, useRef, useState } from 'react';
import { LANES } from '../traffic/controller';

const VEHICLE_CLASSES = new Set(['car', 'truck', 'bus', 'motorcycle']);
const EMPTY_COUNTS = Object.fromEntries(LANES.map((lane) => [lane.id, 0]));
const INITIAL_ZONES = {
  N: { x: 0.34, y: 0.02, width: 0.32, height: 0.3 },
  E: { x: 0.68, y: 0.34, width: 0.3, height: 0.32 },
  S: { x: 0.34, y: 0.68, width: 0.32, height: 0.3 },
  W: { x: 0.02, y: 0.34, width: 0.3, height: 0.32 },
};

const clamp = (value) => Math.min(1, Math.max(0, value));

function containsPoint(zone, x, y) {
  return (
    x >= zone.x &&
    x <= zone.x + zone.width &&
    y >= zone.y &&
    y <= zone.y + zone.height
  );
}

export default function CameraDetector({ onCounts }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const modelRef = useRef(null);
  const modelPromiseRef = useRef(null);
  const timerRef = useRef(null);
  const sessionRef = useRef(0);
  const lastCountsRef = useRef('');
  const drawStartRef = useRef(null);
  const zonesRef = useRef(INITIAL_ZONES);
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');
  const [zones, setZones] = useState(INITIAL_ZONES);
  const [selectedLane, setSelectedLane] = useState('N');
  const [draftZone, setDraftZone] = useState(null);
  const [detections, setDetections] = useState([]);
  const [videoSize, setVideoSize] = useState(null);

  useEffect(() => () => {
    sessionRef.current += 1;
    window.clearTimeout(timerRef.current);
    streamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  const releaseCamera = () => {
    sessionRef.current += 1;
    window.clearTimeout(timerRef.current);
    timerRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  };

  const stopCamera = () => {
    releaseCamera();
    setStatus('idle');
    setError('');
    setDetections([]);
    lastCountsRef.current = '';
    onCounts(EMPTY_COUNTS);
  };

  const startCamera = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Camera access requires HTTPS or localhost in a supported browser.');
      setStatus('error');
      return;
    }

    releaseCamera();
    const session = sessionRef.current;
    setStatus('loading');
    setError('');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
      });

      if (session !== sessionRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      streamRef.current = stream;
      const video = videoRef.current;
      video.srcObject = stream;
      await video.play();
      setVideoSize({ width: video.videoWidth, height: video.videoHeight });

      if (!modelRef.current) {
        if (!modelPromiseRef.current) {
          modelPromiseRef.current = (async () => {
            const [cocoSsd, tf] = await Promise.all([
              import('@tensorflow-models/coco-ssd'),
              import('@tensorflow/tfjs'),
            ]);
            await tf.ready();
            return cocoSsd.load({ base: 'lite_mobilenet_v2' });
          })();
        }
        modelRef.current = await modelPromiseRef.current;
      }

      if (session !== sessionRef.current) return;
      setStatus('running');

      const detectFrame = async () => {
        if (session !== sessionRef.current || !video.videoWidth) return;
        const predictions = await modelRef.current.detect(video, 20, 0.45);
        const vehicles = predictions.filter(
          (prediction) => VEHICLE_CLASSES.has(prediction.class)
        );
        const counts = { ...EMPTY_COUNTS };

        for (const vehicle of vehicles) {
          const [x, y, width, height] = vehicle.bbox;
          const centerX = (x + width / 2) / video.videoWidth;
          const centerY = (y + height / 2) / video.videoHeight;
          const lane = LANES.find((item) => containsPoint(zonesRef.current[item.id], centerX, centerY));
          if (lane) counts[lane.id] = Math.min(40, counts[lane.id] + 1);
        }

        setDetections(vehicles);
        const signature = JSON.stringify(counts);
        if (signature !== lastCountsRef.current) {
          lastCountsRef.current = signature;
          onCounts(counts);
        }
        timerRef.current = window.setTimeout(detectFrame, 450);
      };

      detectFrame().catch((detectionError) => {
        if (session === sessionRef.current) {
          setError(`Vehicle detection stopped: ${detectionError.message}`);
          setStatus('error');
          releaseCamera();
        }
      });
    } catch (cameraError) {
      if (session === sessionRef.current) {
        setError(`Could not start camera detection: ${cameraError.message}`);
        setStatus('error');
        releaseCamera();
      }
    }
  };

  const getPosition = (event) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    return {
      x: clamp((event.clientX - bounds.left) / bounds.width),
      y: clamp((event.clientY - bounds.top) / bounds.height),
    };
  };

  const beginZone = (event) => {
    if (status !== 'running') return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = getPosition(event);
    drawStartRef.current = point;
    setDraftZone({ ...point, width: 0, height: 0 });
  };

  const moveZone = (event) => {
    if (!drawStartRef.current) return;
    const point = getPosition(event);
    const start = drawStartRef.current;
    setDraftZone({
      x: Math.min(start.x, point.x),
      y: Math.min(start.y, point.y),
      width: Math.abs(point.x - start.x),
      height: Math.abs(point.y - start.y),
    });
  };

  const finishZone = (event) => {
    if (!drawStartRef.current) return;
    moveZone(event);
    const point = getPosition(event);
    const start = drawStartRef.current;
    const nextZone = {
      x: Math.min(start.x, point.x),
      y: Math.min(start.y, point.y),
      width: Math.abs(point.x - start.x),
      height: Math.abs(point.y - start.y),
    };
    if (nextZone.width >= 0.025 && nextZone.height >= 0.025    ) {
      const updatedZones = { ...zonesRef.current, [selectedLane]: nextZone };
      zonesRef.current = updatedZones;
      setZones(updatedZones);
    }
    drawStartRef.current = null;
    setDraftZone(null);
  };

  return (
    <div className="card camera-card">
      <h2>Camera vehicle detection</h2>
      <p className="hint">
        Choose a camera, then draw a detection zone for each approach. Vehicle counts
        update the recommended green time automatically.
      </p>

      {status === 'idle' || status === 'error' ? (
        <button className="btn primary camera-start" onClick={startCamera}>
          Start camera detection
        </button>
      ) : (
        <button className="btn camera-stop" onClick={stopCamera}>
          {status === 'loading' ? 'Cancel startup' : 'Stop camera'}
        </button>
      )}

      {error && <p className="camera-error" role="alert">{error}</p>}
      {status === 'loading' && (
        <p className="camera-status" role="status">
          Requesting camera access and loading the vehicle model…
        </p>
      )}
      {status === 'running' && (
        <>
          <div
            className="camera-frame"
            style={{ aspectRatio: videoSize ? `${videoSize.width} / ${videoSize.height}` : '16 / 9' }}
            onPointerDown={beginZone}
            onPointerMove={moveZone}
            onPointerUp={finishZone}
            onPointerCancel={finishZone}
            aria-label="Camera preview. Drag to define the selected lane's detection zone."
          >
            <video ref={videoRef} muted playsInline />
            {LANES.map((lane) => {
              const zone = lane.id === selectedLane && draftZone ? draftZone : zones[lane.id];
              return (
                <div
                  key={lane.id}
                  className={`camera-zone ${lane.id === selectedLane ? 'selected' : ''}`}
                  style={{
                    left: `${zone.x * 100}%`,
                    top: `${zone.y * 100}%`,
                    width: `${zone.width * 100}%`,
                    height: `${zone.height * 100}%`,
                  }}
                >
                  <span>{lane.label}</span>
                </div>
              );
            })}
            {detections.map((detection, index) => {
              const [x, y, width, height] = detection.bbox;
              return (
                <div
                  key={`${detection.class}-${index}`}
                  className="vehicle-box"
                  style={{
                    left: `${(x / (videoSize?.width || 1)) * 100}%`,
                    top: `${(y / (videoSize?.height || 1)) * 100}%`,
                    width: `${(width / (videoSize?.width || 1)) * 100}%`,
                    height: `${(height / (videoSize?.height || 1)) * 100}%`,
                  }}
                />
              );
            })}
          </div>
          <div className="camera-lane-list">
            {LANES.map((lane) => (
              <button
                key={lane.id}
                className={`camera-lane ${selectedLane === lane.id ? 'active' : ''}`}
                onClick={() => setSelectedLane(lane.id)}
              >
                {lane.label}
              </button>
            ))}
          </div>
          <p className="camera-status" role="status">
            Drag on the preview to set the {LANES.find((lane) => lane.id === selectedLane).label}
            {' '}zone. {detections.length} vehicle{detections.length === 1 ? '' : 's'} detected.
          </p>
        </>
      )}

      <p className="camera-privacy">
        Camera frames are analyzed on this device and are not uploaded. The detection model
        downloads from TensorFlow when first started. For demo use only—not for controlling
        real traffic signals.
      </p>
    </div>
  );
}
