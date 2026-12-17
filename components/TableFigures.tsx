import React from 'react';
import { Line } from '@react-three/drei';
import { CardSurface } from './Card';
import { CardSize } from '../types';

type Point = [number, number, number];
const gold = '#f5b434',
  red = '#ad2234',
  hair = '#48212a',
  ivory = '#fff0cc';

function Oval({ at, size, color }: { at: Point; size: Point; color: string }) {
  return (
    <mesh position={at} scale={size} castShadow>
      <sphereGeometry args={[1, 20, 14]} />
      <meshStandardMaterial color={color} />
    </mesh>
  );
}

function Drum({ at, radii, color }: { at: Point; radii: Point; color: string }) {
  return (
    <mesh position={at} castShadow receiveShadow>
      <cylinderGeometry args={[...radii, 24]} />
      <meshStandardMaterial color={color} metalness={color === gold ? 0.42 : 0} roughness={0.52} />
    </mesh>
  );
}

// The figurine and the physical base share the same centre, with feet at y = -.55.
export function HeartKing() {
  return (
    <group>
      <Drum at={[0, -0.5, 0]} radii={[0.31, 0.33, 0.1]} color={gold} />
      <Drum at={[0, -0.31, 0]} radii={[0.19, 0.295, 0.32]} color={red} />
      <Drum at={[0, -0.43, 0]} radii={[0.28, 0.3, 0.055]} color={ivory} />
      <Oval at={[0, -0.15, 0]} size={[0.29, 0.09, 0.26]} color={ivory} />
      <Oval at={[0, 0.075, -0.03]} size={[0.29, 0.255, 0.26]} color={hair} />
      <Oval at={[0, 0.075, 0.034]} size={[0.26, 0.23, 0.24]} color="#ffbd85" />
      {[-1, 1].map((side) => (
        <group key={side}>
          <Oval at={[0.23 * side, -0.27, 0]} size={[0.078, 0.12, 0.092]} color={red} />
          <Oval at={[0.246 * side, -0.34, 0.08]} size={[0.065, 0.068, 0.065]} color="#ffbd85" />
          <Oval at={[side * 0.099, 0.105, 0.256]} size={[0.024, 0.042, 0.02]} color="#241625" />
          <Oval at={[side * 0.068, -0.008, 0.265]} size={[0.086, 0.042, 0.039]} color={hair} />
        </group>
      ))}
      <Oval at={[0, 0.029, 0.279]} size={[0.048, 0.041, 0.034]} color="#f49970" />
      <Oval at={[0, -0.182, 0.259]} size={[0.044, 0.052, 0.025]} color={gold} />
      <Drum at={[0, 0.322, 0]} radii={[0.245, 0.22, 0.115]} color={gold} />
      <Oval at={[0, 0.347, 0.242]} size={[0.047, 0.057, 0.036]} color={red} />
      {Array.from({ length: 6 }, (_, i) => (
        <group key={i} rotation={[0, (i * Math.PI) / 3, 0]}>
          <Drum at={[0, 0.434, 0.192]} radii={[0.018, 0.099, 0.16]} color={gold} />
          <Oval at={[0, 0.52, 0.192]} size={[0.03, 0.03, 0.03]} color={gold} />
        </group>
      ))}
    </group>
  );
}

function Rail({ at, size, color }: { at: Point; size: Point; color: string }) {
  return (
    <mesh position={at} castShadow receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} />
    </mesh>
  );
}

// Local -Z is the direction of fire. The string follows the rear of the loaded ace.
export function Crossbow({
  pitch,
  yaw,
  draw,
  loaded,
}: {
  pitch: number;
  yaw: number;
  draw: number;
  loaded: boolean;
}) {
  return (
    <group>
      <Drum at={[0, -1.35, 0]} radii={[0.64, 0.8, 0.2]} color="#29384c" />
      <Drum at={[0, -1.24, 0]} radii={[0.63, 0.63, 0.055]} color={gold} />
      <Drum at={[0, -0.8, 0]} radii={[0.2, 0.4, 0.88]} color="#603325" />
      <Drum at={[0, -0.39, 0]} radii={[0.36, 0.32, 0.18]} color={gold} />
      <group rotation={[pitch, yaw, 0, 'YXZ']}>
        <Rail at={[0, -0.22, 0.28]} size={[0.48, 0.35, 3.5]} color="#6d3522" />
        <Rail at={[0, -0.048, 0.35]} size={[0.32, 0.06, 3.3]} color="#2c3445" />
        {[-1, 1].map((side) => (
          <group key={side}>
            <Rail at={[0.24 * side, -0.12, 0.3]} size={[0.035, 0.05, 3.15]} color={gold} />
            <group rotation={[0, -side * 0.24, 0]} position={[0, -0.125, -1.16]}>
              <Rail at={[1.27 * side, 0, 0]} size={[2.55, 0.15, 0.25]} color="#412633" />
              <Rail at={[1.27 * side, 0.076, 0]} size={[2.54, 0.02, 0.08]} color={gold} />
              <Rail at={[2.5 * side, 0, 0]} size={[0.16, 0.23, 0.32]} color={gold} />
            </group>
            <Line
              points={[
                [side * 2.42, -0.03, -0.56],
                [0, -0.025, loaded ? 1.4 + draw * 0.55 : -0.5],
              ]}
              color="#372430"
              lineWidth={2}
            />
          </group>
        ))}
        {loaded && (
          <mesh position={[0, 0, 0.55 * draw]} castShadow>
            <CardSurface data={{ color: 'red', rank: 'A', role: 'ammo' }} cardSize={CardSize.BRIDGE} />
          </mesh>
        )}
      </group>
    </group>
  );
}
