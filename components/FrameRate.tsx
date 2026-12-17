import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';

export default function FrameRate() {
  const meter = useRef<HTMLOutputElement | null>(null);
  const sample = useRef({ frames: 0, seconds: 0 });

  useEffect(() => {
    const element = document.createElement('output');
    element.className = 'fps-meter';
    element.setAttribute('aria-hidden', 'true');
    element.textContent = '–';
    document.body.appendChild(element);
    meter.current = element;
    return () => {
      meter.current = null;
      element.remove();
    };
  }, []);

  useFrame((_, delta) => {
    const interval = sample.current;
    interval.frames++;
    interval.seconds += delta;
    if (interval.seconds < 0.5) return;
    const fps = interval.frames / interval.seconds;
    if (meter.current) meter.current.value = fps < 1 ? '<1' : String(Math.round(fps));
    interval.frames = interval.seconds = 0;
  });
  return null;
}
