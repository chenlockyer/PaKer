import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import * as THREE from 'three';
import { GameViewport } from './GameScene';
import { TableLights, TableSurface, WindVisual } from './PhysicsWorld';
import { CardSurface } from './Card';
import { HeartKing, Crossbow } from './TableFigures';
import { AppTheme, CardSize } from '../types';
import {
  dt,
  goal,
  initTable,
  layout,
  muzzle,
  roof,
  shield,
  simulate,
  support,
  trajectory,
  valid,
  safetyRadius,
} from '../physics/firstSteps.mjs';
import {
  playCollisionSound,
  playFailureSound,
  playPlaceSound,
  playSuccessSound,
} from '../services/audioService';

type Piece = ReturnType<typeof support>;
type FigureData = {
  kind: string;
  face?: number[];
  upright?: boolean;
  rank?: string;
  color?: 'red' | 'black';
};
type Result = ReturnType<ReturnType<typeof simulate>['step']>;
type Point = [number, number, number];
type Shot = { target: Point; power: number };
type Options = { stage: number; cards: Piece[]; tilt: number; yaw: number; assist: boolean; slow: boolean };
const startAim: Shot = { target: [-2.25, 1, 1], power: 0 };
const charged = (since: number) => Math.min(1, (performance.now() - since) / 850);
const siegeCamera: Point = [7, 6, 18];
const siegeTarget: Point = [0, 3, 2];
const guardCamera: Point = [3.5, 3.7, 8];
const guardTarget: Point = [0, 1.95, 0];

function Figure({ p, ghost = false, blocked = false }: { p: FigureData; ghost?: boolean; blocked?: boolean }) {
  if (p.kind === 'king') return <HeartKing />;
  if (p.kind === 'ball')
    return (
      <mesh castShadow>
        <sphereGeometry args={[0.36, 32, 24]} />
        <meshStandardMaterial color="#ba542e" metalness={0.65} roughness={0.3} />
      </mesh>
    );
  // Flipping the printed face around local axes leaves the thin collider unchanged.
  const front = p.face ?? [0, 1, 0];
  return (
    <mesh
      castShadow={!ghost}
      receiveShadow
      rotation={[0, p.upright ? Math.PI : 0, front[2] < -0.5 ? Math.PI : 0]}
    >
      <CardSurface
        cardSize={CardSize.BRIDGE}
        data={{ color: p.color ?? 'red', rank: p.rank ?? 'A', role: p.kind === 'shot' ? 'ammo' : undefined }}
        opacity={ghost ? 0.46 : 1}
        emissive={blocked ? '#ff1f16' : '#009877'}
        emissiveIntensity={ghost ? 1 : 0}
      />
    </mesh>
  );
}

function Aim({ shot, loaded }: { shot: Shot; loaded: boolean }) {
  const { velocity } = trajectory(shot.target, shot.power);
  const [x, y, z] = velocity;
  const duration = (shot.target[2] - muzzle[2]) / z;
  const arc: Point[] = Array.from({ length: 24 }, (_, i) => {
    const t = (duration * i) / 23;
    return [x * t, muzzle[1] + y * t - 4.905 * t * t, muzzle[2] + z * t];
  });
  return (
    <>
      <group position={muzzle as Point}>
        <Crossbow
          pitch={Math.atan2(y, Math.hypot(x, z))}
          yaw={Math.atan2(-x, -z)}
          loaded={loaded}
          draw={shot.power}
        />
      </group>
      {loaded && (
        <>
          <Line points={arc} color="#cc7519" dashed dashSize={0.17} gapSize={0.1} lineWidth={2} />
          <mesh position={shot.target} renderOrder={10}>
            <sphereGeometry args={[0.102, 16, 12]} />
            <meshBasicMaterial color="#f03819" depthTest={false} />
          </mesh>
        </>
      )}
    </>
  );
}

function Trial({
  options,
  shot,
  running,
  result,
  onShot,
  onPlace,
  onEnd,
}: {
  options: Options;
  shot: Shot;
  running: boolean;
  result: Result | null;
  onShot: (shot: Shot) => void;
  onPlace: (p: Piece | null) => void;
  onEnd: (r: Result) => void;
}) {
  const { stage, cards, tilt, yaw, assist, slow } = options;
  const strike = stage < 2;
  const guides = stage === 2 ? roof : shield;
  const building = !running && !result;
  const initial = useMemo(() => layout(stage, cards), [stage, cards]);
  const models = useRef<THREE.Group[]>([]);
  const endPose = useRef<ReturnType<typeof simulate>['pose']>([]);
  const [preview, setPreview] = useState<Piece | null>(null);
  const [aim, setAim] = useState(shot);
  const charging = useRef<number | null>(null);
  const { gl, camera } = useThree();
  const engine = useRef<ReturnType<typeof simulate> | null>(null);
  const clock = useRef({ elapsed: 0, slowUntil: 0 });
  const active = result
    ? endPose.current
    : running && strike
      ? [...initial, trajectory(shot.target, shot.power).shot]
      : initial;

  useEffect(() => {
    if (!running) return;
    const sim = simulate(stage, cards, shot.target, shot.power);
    clock.current = { elapsed: 0, slowUntil: 0 };
    engine.current = sim;
    return () => {
      engine.current = null;
      sim.dispose();
    };
  }, [running, stage, cards, shot]);

  useFrame((state, delta) => {
    if (charging.current !== null) {
      const power = charged(charging.current);
      if (power !== aim.power) setAim((last) => ({ ...last, power }));
    }
    const sim = engine.current;
    if (!sim) return;
    const time = clock.current;
    const now = state.clock.elapsedTime;
    time.elapsed += Math.min(0.08, delta) * (now < time.slowUntil ? 0.32 : 1);
    while (time.elapsed >= dt) {
      time.elapsed -= dt;
      const r = sim.step();
      if (r.impact > 0.45) playCollisionSound(r.impact);
      if (slow && !time.slowUntil && r.fallen >= 4) time.slowUntil = now + 0.95;
      if (r.done) {
        endPose.current = sim.pose;
        engine.current = null;
        onEnd(r);
        break;
      }
    }
    sim.pose.forEach((p, i) => {
      models.current[i]?.position.fromArray(p.position);
      models.current[i]?.quaternion.fromArray(p.quaternion);
    });
  });

  // Raycast in the actual camera view. Aiming at a side wall targets that face in depth.
  useEffect(() => {
    if (!building) {
      setPreview(null);
      return;
    }
    const el = gl.domElement;
    const ray = new THREE.Raycaster();
    const plane = new THREE.Plane(new THREE.Vector3(0, strike ? 0 : 1, strike ? 1 : 0), 0);
    const locate = (e: PointerEvent) => {
      const rect = el.getBoundingClientRect();
      ray.setFromCamera(
        new THREE.Vector2(
          (2 * (e.clientX - rect.left)) / rect.width - 1,
          1 - (2 * (e.clientY - rect.top)) / rect.height,
        ),
        camera,
      );
      const hit = strike
        ? ray.intersectObjects(models.current.slice(0, initial.length).filter(Boolean), true)[0]?.point
        : null;
      return hit ?? ray.ray.intersectPlane(plane, new THREE.Vector3());
    };
    const choose = (v: THREE.Vector3) => {
      if (assist) {
        // Select the closest projected guide even when looking down from an angle.
        const dist = (p: Piece) =>
          new THREE.Vector3()
            .fromArray(p.position)
            .project(camera)
            .setZ(0)
            .distanceTo(v.clone().project(camera).setZ(0));
        const available = guides.filter((p) => !cards.includes(p));
        const closest = available.sort((a, b) => dist(a) - dist(b))[0];
        if (closest && dist(closest) < 0.52) return closest;
      }
      return support(v.x, v.z, tilt, yaw);
    };
    const aimPoint = (v: THREE.Vector3): Point => [
      THREE.MathUtils.clamp(v.x, -6, 6),
      THREE.MathUtils.clamp(v.y, 0.12, 9),
      v.z,
    ];
    const move = (e: PointerEvent) => {
      if (e.buttons & 6) {
        setPreview(null);
        return;
      }
      const v = locate(e);
      if (!v) return;
      if (strike) setAim((prev) => ({ ...prev, target: aimPoint(v) }));
      else setPreview(choose(v));
    };
    const down = (e: PointerEvent) => {
      if (!e.isPrimary || e.button !== 0) return;
      if (strike) {
        move(e);
        charging.current = performance.now();
        el.setPointerCapture(e.pointerId);
      } else {
        const v = locate(e);
        if (!v) return;
        const p = choose(v);
        onPlace(valid(p, cards) ? p : null);
        setPreview(null);
      }
    };
    const up = (e: PointerEvent) => {
      if (!e.isPrimary || e.button !== 0 || charging.current === null) return;
      const power = charged(charging.current);
      charging.current = null;
      const v = locate(e);
      if (!v) {
        setAim(startAim);
        return;
      }
      const next: Shot = { target: aimPoint(v), power };
      setAim(next);
      onShot(next);
    };
    const cancel = () => {
      charging.current = null;
      setPreview(null);
      setAim((prev) => ({ ...prev, power: 0 }));
    };
    const leave = () => setPreview(null);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', cancel);
    window.addEventListener('blur', cancel);
    el.addEventListener('pointerleave', leave);
    return () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', cancel);
      window.removeEventListener('blur', cancel);
      el.removeEventListener('pointerleave', leave);
    };
  }, [building, camera, gl, initial, assist, cards, tilt, yaw, strike, guides, onShot, onPlace]);

  return (
    <>
      <TableLights />
      <TableSurface cardSize={CardSize.BRIDGE} />
      {active.map((p, i) => (
        <group
          key={i}
          ref={(el) => {
            models.current[i] = el!;
          }}
          position={p.position}
          quaternion={p.quaternion}
        >
          <Figure p={p} />
        </group>
      ))}
      {strike ? (
        <Aim loaded={building} shot={building ? aim : shot} />
      ) : (
        <>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.013, 0]}>
            <ringGeometry args={[safetyRadius - 0.05, safetyRadius, 64]} />
            <meshBasicMaterial color="#ba7519" />
          </mesh>
          {stage === 3 && <WindVisual strength={0.08} />}
          {building &&
            assist &&
            guides.map(
              (p, i) =>
                !cards.includes(p) &&
                p !== preview && (
                  <group
                    key={i}
                    position={p.position as Point}
                    quaternion={p.quaternion as [number, number, number, number]}
                  >
                    <Figure p={p} ghost />
                  </group>
                ),
            )}
          {building && preview && cards.length < (stage === 2 ? 2 : 5) && (
            <group
              position={preview.position as Point}
              quaternion={preview.quaternion as [number, number, number, number]}
            >
              <Figure p={preview} ghost blocked={!valid(preview, cards)} />
            </group>
          )}
        </>
      )}
    </>
  );
}

export default function FirstSteps({
  theme,
  zh,
  onExit,
  onCampaign,
  onFree,
}: {
  theme: AppTheme;
  zh: boolean;
  onExit: () => void;
  onCampaign: () => void;
  onFree: () => void;
}) {
  const t = (cn: string, en: string) => (zh ? cn : en);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(false);
  const [stage, setStage] = useState(0);
  const [cards, setCards] = useState<Piece[]>([]);
  const [assist, setAssist] = useState(true);
  const [tilt, setTilt] = useState(0);
  const [yaw, setYaw] = useState(0);
  const [slow, setSlow] = useState(true);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [shot, setShot] = useState(startAim);
  const [status, setStatus] = useState('');
  const [view, setView] = useState(0);
  const strike = stage < 2;
  const limit = stage === 2 ? 2 : 5;
  const titles = zh
    ? ['一牌摧城', '寻找支点', '保护国王', '风从左边来']
    : ['One shot', 'Weak point', 'Protect the King', 'West wind'];
  const hints = zh
    ? [
        '双翼城门　·　瞄准两侧支柱，按住左键拉弦，松开发射。击倒一张即可。',
        '交错高塔　·　只有一张弹药，试着攻破底座，摧毁至少 90%。',
        '红桃国王　·　用两张斜牌挡开落球。别让球击中国王，也别让他倒下或离开金圈。',
        '西风哨所　·　风从左侧吹来。在国王的迎风侧搭挡板，让他站在金圈内。',
      ]
    : [
        'Winged gate · Aim at a card, hold to draw, release to fire. Topple one card.',
        'Twisted keep · Break the base. Topple at least 90% with one shot.',
        'Shield the King from the ball with two cards. Keep him upright inside the ring.',
        'Build a windbreak to the left. Keep the King upright in the ring.',
      ];
  useEffect(() => {
    let active = true;
    initTable().then(
      () => active && setReady(true),
      () => active && setError(true),
    );
    return () => {
      active = false;
    };
  }, []);
  function reset(i: number) {
    setStage(i);
    setView((n) => n + 1);
    setCards([]);
    setResult(null);
    setShot(i === 1 ? { target: [0, 1, 0], power: 0 } : startAim);
    setStatus('');
    setTilt(0);
    setYaw(0);
    setAssist(true);
  }
  function start() {
    setResult(null);
    setStatus('');
    setRunning(true);
  }
  function place(p: Piece | null) {
    if (!p) {
      setStatus(t('位置重叠，请移开一点', 'Position blocked'));
      return;
    }
    if (cards.length >= limit) return;
    setCards([...cards, p]);
    setStatus('');
    playPlaceSound();
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.repeat || running || !ready || result || strike) return;
      if (e.code === 'KeyF' && cards.length) start();
      if (e.code === 'KeyQ' || e.code === 'KeyE') {
        setAssist(false);
        setYaw((y) => (y + (e.code === 'KeyQ' ? -15 : 15) + 360) % 360);
      }
      if (e.code === 'KeyZ' && e.ctrlKey) {
        setCards((prev) => prev.slice(0, -1));
        setStatus('');
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [running, ready, result, strike, cards.length]);

  return (
    <main className="quick-table">
      <header>
        <button onClick={onExit}>{t('‹ 主菜单', '‹ Menu')}</button>
        <nav>
          {titles.map((title, i) => (
            <button key={i} disabled={running} aria-pressed={stage === i} onClick={() => reset(i)}>
              0{i + 1}　{title}
            </button>
          ))}
        </nav>
        <label>
          <input
            type="checkbox"
            disabled={running}
            checked={slow}
            onChange={(e) => setSlow(e.target.checked)}
          />
          {t('连锁慢动作', 'Slow motion')}
        </label>
      </header>
      <div className="trial-view">
        {ready && (
          <GameViewport
            key={view}
            theme={theme}
            position={strike ? siegeCamera : guardCamera}
            target={strike ? siegeTarget : guardTarget}
          >
            <Trial
              options={{ stage, cards, tilt, yaw, assist, slow }}
              shot={shot}
              running={running}
              result={result}
              onShot={(s) => {
                setShot(s);
                start();
              }}
              onPlace={place}
              onEnd={(r) => {
                setResult(r);
                setRunning(false);
                (r.won ? playSuccessSound : playFailureSound)();
              }}
            />
          </GameViewport>
        )}
        <p>
          {error
            ? t('牌桌加载失败，请返回重试', 'Failed to load')
            : !ready
              ? t('正在布置牌桌…', 'Loading…')
              : hints[stage]}
        </p>
        <small>
          {t(
            '右键旋转视角　·　滚轮缩放　·　中键平移',
            'Right drag to orbit · Scroll to zoom · Middle drag to pan',
          )}
        </small>
      </div>
      <footer aria-live="polite">
        {running ? (
          t('观察结构变化…', 'Watch the structure…')
        ) : result ? (
          <>
            <strong>
              {result.won ? t('过关！', 'Passed!') : t('再试一次', 'Try again')}
              {strike
                ? '　' +
                  result.fallen +
                  '/' +
                  result.total +
                  ' · ' +
                  result.percent +
                  '%' +
                  (!result.won
                    ? t('　还差 ', '　Need ') +
                      ((stage ? Math.ceil((result.total * goal) / 100) : 1) - result.fallen) +
                      t(' 张', ' more')
                    : '')
                : result.reason === 'hit'
                  ? t('　落球击中了国王', '　Ball hit the King')
                  : result.reason === 'outside'
                    ? t('　国王离开金圈', '　Outside the ring')
                    : result.reason
                      ? t('　国王倒下了', '　King toppled')
                      : t('　国王安全', '　King safe')}
            </strong>
            <button onClick={() => setResult(null)}>
              {strike ? t('重新瞄准', 'Aim again') : t('回到测试前', 'Edit')}
            </button>
            <button onClick={start}>{t('立即重测', 'Retest')}</button>
            {stage < 3 ? (
              <button className="gold" onClick={() => reset(stage + 1)}>
                {result.won ? t('下一关 →', 'Next →') : t('跳过', 'Skip')}
              </button>
            ) : (
              <>
                <button className="gold" onClick={onCampaign}>
                  {t('开始战役', 'Campaign')}
                </button>
                <button onClick={onFree}>{t('自由搭建', 'Free build')}</button>
              </>
            )}
          </>
        ) : strike ? (
          <span>
            {t(
              '红点标示瞄准位置　·　弩箭为一张红桃 A　·　按住越久，发射越快',
              'Red dot marks the aim point · Hold longer for more speed',
            )}
          </span>
        ) : (
          <>
            <strong>{status || t('用牌 ', 'Cards ') + cards.length + '/' + limit}</strong>
            <label>
              <input type="checkbox" checked={assist} onChange={(e) => setAssist(e.target.checked)} />
              {t('吸附绿牌', 'Snap guide')}
            </label>
            <label>
              {t('倾角', 'Tilt')} {tilt}°{' '}
              <input
                type="range"
                min="-60"
                max="60"
                step="5"
                value={tilt}
                onChange={(e) => {
                  setTilt(+e.target.value);
                  setAssist(false);
                }}
              />
            </label>
            <label>
              {t('朝向', 'Yaw')} {yaw}°{' '}
              <input
                type="range"
                min="0"
                max="345"
                step="15"
                value={yaw}
                onChange={(e) => {
                  setYaw(+e.target.value);
                  setAssist(false);
                }}
              />
            </label>
            <button
              disabled={!cards.length}
              onClick={() => {
                setStatus('');
                setCards(cards.slice(0, -1));
              }}
            >
              {t('撤销', 'Undo')}
            </button>
            <button className="gold" disabled={!ready || !cards.length} onClick={start}>
              {t('开始测试 · F', 'Test · F')}
            </button>
          </>
        )}
      </footer>
    </main>
  );
}
