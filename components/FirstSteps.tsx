import React, { useEffect, useRef, useState } from 'react';
import { dt, goal, initTable, layout, roofX, simulate, support } from '../physics/firstSteps.mjs';
import { playCollisionSound, playFailureSound, playPlaceSound, playSuccessSound } from '../services/audioService';

type Piece = ReturnType<typeof support>;
type Result = ReturnType<ReturnType<typeof simulate>['step']>;
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const roof = [support(-roofX, -30), support(roofX, 30)];

// Separating-axis test for the thin rotated cards. Never start a test with embedded colliders.
function overlaps(a: Piece, b: Piece) {
  const radius = (p: Piece, t: number) =>
    (p.w * Math.abs(Math.cos(p.angle - t)) + p.h * Math.abs(Math.sin(p.angle - t))) / 2;
  return [a.angle, b.angle, a.angle + Math.PI / 2, b.angle + Math.PI / 2].every(t =>
    Math.abs((a.x - b.x) * Math.cos(t) + (a.y - b.y) * Math.sin(t)) < radius(a, t) + radius(b, t) - .001);
}

function paintCard(c: CanvasRenderingContext2D, p: Piece, ghost = false, invalid = false) {
  const { kind, x, y, angle, w, h } = p;
  c.save();
  c.translate(x, -y);
  c.rotate(-angle);
  c.shadowColor = '#00191388';
  c.shadowOffsetY = 3;
  c.shadowBlur = ghost ? 0 : 5;
  const horizontal = w > h;
  if (horizontal) c.rotate(Math.PI / 2);
  const width = horizontal ? h : w, height = horizontal ? w : h;
  c.beginPath();
  if (kind === 'ball') c.arc(0, 0, .4, 0, 2 * Math.PI);
  else c.roundRect(-width/2, -height/2, width, height, .045);
  c.fillStyle = ghost ? invalid ? '#fb625d99' : '#9affe080' : kind === 'ball' ? '#efad52' : '#fff3d8';
  c.fill();
  c.shadowColor = 'transparent';
  c.strokeStyle = ghost ? invalid ? '#ff8176' : '#abffde' : '#d9b475';
  c.lineWidth = .018;
  c.stroke();
  if (!ghost) {
    c.fillStyle = kind === 'beam' || kind === 'shot' ? '#23446a' : '#b63738';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    if (kind === 'king') {
      c.font = 'bold .35px Georgia';
      c.fillText('K', 0, -.22);
      c.fillText('♥', 0, .18);
    } else if (kind === 'ball') {
      c.fillStyle = '#fff3ca';
      c.beginPath(); c.arc(-.12,-.14,.09,0,Math.PI*2); c.fill();
    } else {
      c.fillRect(-width*.32, -height*.36, width*.64, height*.72);
      c.fillStyle = '#fff3d8';
      c.font = width + 'px Georgia';
      c.fillText('♦', 0, 0);
    }
  }
  c.restore();
}

export default function FirstSteps({ zh, onExit, onCampaign, onFree }: {
  zh: boolean; onExit: () => void; onCampaign: () => void; onFree: () => void;
}) {
  const t = (cn: string, en: string) => zh ? cn : en;
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(false);
  const [stage, setStage] = useState(0);
  const [supports, setSupports] = useState<Piece[]>([]);
  const [assist, setAssist] = useState(true);
  const [tilt, setTilt] = useState(0);
  const [slow, setSlow] = useState(true);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [status, setStatus] = useState('');
  const cursor = useRef({ x: -roofX, y: .85, down: -1, visible: false });
  const endPose = useRef<Piece[]>([]);
  const shot = useRef({ y: .85, power: .7 });
  const strike = stage < 2;
  const limit = stage === 2 ? 2 : 5;
  const titles = zh ? ['一牌摧城', '寻找支点', '保护国王', '风从左边来'] :
    ['One shot', 'Find the weak spot', 'Protect the King', 'Wind from the left'];
  const hints = zh ? [
    '对准左侧支柱，按住蓄力，松开发射。击倒一张即可。',
    '只有一次机会。试着打地基，让至少 90% 的牌倒下。',
    '点击绿色斜撑搭屋顶。别让球碰到红桃 K，也别让他倒下或离开金线。',
    '点击国王左侧搭挡风墙。金线内站稳就能过关，最多用五张牌。',
  ] : [
    'Aim at a pillar. Hold to charge, release to fire. Topple one card.',
    'Hit the base. Topple at least 90% with one shot.',
    'Click the guides to build a roof. Keep the ball off K and K upright inside the gold lines.',
    'Build a windbreak to the left. Keep K upright inside the gold lines with up to five cards.',
  ];

  useEffect(() => {
    let active = true;
    initTable().then(() => active && setReady(true), () => active && setError(true));
    return () => { active = false; };
  }, []);

  function reset(next: number) {
    setStage(next);
    setSupports([]);
    setTilt(0);
    setAssist(true);
    setResult(null);
    setStatus('');
    cursor.current = { x: -roofX, y: .85, down: -1, visible: false };
  }
  function start() {
    setResult(null);
    setRunning(true);
  }
  function candidate() {
    const x = cursor.current.x;
    const target = roof[x < 0 ? 0 : 1];
    const p = assist && stage === 2 && Math.abs(x - target.x) < .85
      ? target : support(x, tilt);
    return { p, invalid: layout(stage, supports).some(item => overlaps(item, p)) };
  }
  function pointer(e: React.PointerEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const scale = Math.min(rect.width / 16, rect.height / 7);
    cursor.current.x = clamp((e.clientX - rect.left - rect.width/2) / scale, -6, 6);
    cursor.current.y = clamp((rect.bottom - e.clientY) / scale - .65, .28, 6);
    cursor.current.visible = true;
  }

  useEffect(() => {
    if (!ready) return;
    const el = canvas.current!;
    const c = el.getContext('2d')!;
    const simulation = running ? simulate(stage, supports, shot.current.y, shot.current.power) : null;
    const pieces = result ? endPose.current : simulation?.pose ?? layout(stage, supports);
    let last = performance.now(), elapsed = 0, slowUntil = 0, frame = 0;
    function draw(now: number) {
      const width = el.clientWidth, height = el.clientHeight;
      const pixel = Math.min(2, devicePixelRatio);
      if (el.width !== Math.round(width*pixel) || el.height !== Math.round(height*pixel)) {
        el.width = Math.round(width*pixel); el.height = Math.round(height*pixel);
      }
      const unit = Math.min(width/16, height/7) * pixel;
      if (!unit) { frame = requestAnimationFrame(draw); return; }
      c.resetTransform();
      c.clearRect(0, 0, el.width, el.height);
      c.setTransform(unit, 0, 0, unit, el.width/2, el.height - unit*.65);
      const pen = cursor.current;
      let finished = false;
      if (simulation) {
        elapsed += Math.min(.08, (now-last)/1000) * (now < slowUntil ? .32 : 1);
        last = now;
        while (elapsed >= dt) {
          elapsed -= dt;
          const r = simulation.step();
          if (r.impact > .45) playCollisionSound(r.impact);
          if (slow && !slowUntil && r.fallen >= 4) slowUntil = now + 950;
          if (r.done) {
            finished = true;
            endPose.current = simulation.pose;
            setResult(r);
            setRunning(false);
            (r.won ? playSuccessSound : playFailureSound)();
            break;
          }
        }
      }
      c.fillStyle = '#d8bd7c';
      c.fillRect(-40, 0, 80, .035);
      c.fillStyle = '#fff2cb66';
      for (let x=-16; x<=16; x++) c.fillRect(x*.5, .08, .012, x%2 ? .05 : .12);
      if (!strike) {
        c.fillStyle = '#ffd57a';
        c.fillRect(-.9, 0, 1.8, .08);
        for (const x of [-.9,.9]) c.fillRect(x, -.28, .03, .3);
        if (!result && !running && assist && stage === 2) roof.forEach(p => paintCard(c,p,true));
        if (stage === 3) {
          c.font = '.5px Georgia'; c.fillStyle = '#abffde';
          for (let i=0; i<4; i++) c.fillText('⟶  ⟶', -6 + (now/650+i)%2, -1-i*.8);
        }
        if (!result && !running && pen.visible && supports.length < limit) {
          const { p, invalid } = candidate();
          paintCard(c, p, true, invalid);
        }
      } else if (!result && !running) {
        const power = pen.down < 0 ? 0 : clamp((now-pen.down)/850, 0, 1);
        c.strokeStyle = '#fff2c399'; c.lineWidth = .025;
        c.setLineDash([.14,.11]); c.beginPath(); c.moveTo(-6,-pen.y); c.lineTo(6,-pen.y); c.stroke(); c.setLineDash([]);
        paintCard(c, { kind: 'shot', x: -6.7, y: pen.y, angle: 0, w: 1.35, h: .16 });
        c.fillStyle = '#f7bd61'; c.fillRect(-7.35,-pen.y+.2,1.3*power,.07);
      }
      pieces.forEach(p => paintCard(c, p));
      if (now < slowUntil) {
        c.fillStyle = '#ffdfa2'; c.font = '.32px Georgia'; c.fillText('× 0.32', -7, -5.8);
      }
      if (!finished) frame = requestAnimationFrame(draw);
    }
    frame = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(frame); simulation?.dispose(); };
  }, [ready, stage, supports, running, result, slow, tilt, assist]);

  return <main className="quick-table">
    <header>
      <button onClick={onExit}>{t('‹ 主菜单', '‹ Menu')}</button>
      <strong>PaKer　/　{t('三分钟上手', 'Quick play')}</strong>
      <label><input type="checkbox" disabled={running} checked={slow} onChange={e => setSlow(e.target.checked)} /> {t('连锁慢动作','Slow motion')}</label>
    </header>
    <nav>{titles.map((title,i) => <button key={i} disabled={running} aria-pressed={i === stage}
      onClick={() => reset(i)}>0{i+1}　{title}</button>)}</nav>
    <p aria-live="polite">{error ? t('牌桌加载失败，请返回重试','Failed to load') : !ready ? t('正在布置牌桌…','Loading…') : stage === 2 && !assist ? t('调整倾角，点击桌面放置。保护国王免受落球冲击。', 'Choose a tilt and click to place. Keep the ball off K.') : hints[stage]}</p>
    <canvas ref={canvas} aria-label={titles[stage]}
      onPointerLeave={() => { cursor.current.visible = false; }}
      onPointerMove={pointer}
      onPointerCancel={() => { cursor.current.down = -1; }}
      onPointerDown={e => {
        if (!ready || running || result || e.button !== 0 || !e.isPrimary) return;
        pointer(e);
        if (strike) {
          e.currentTarget.setPointerCapture(e.pointerId);
          cursor.current.down = performance.now();
        } else if (supports.length < limit) {
          const { p, invalid } = candidate();
          if (invalid) { setStatus(t('位置重叠，请移开一点','Move away from other cards')); return; }
          setSupports([...supports, p]); setStatus(''); playPlaceSound();
        }
      }}
      onPointerUp={e => {
        if (!e.isPrimary || cursor.current.down < 0 || !strike || running) return;
        pointer(e);
        shot.current = { y: cursor.current.y, power: clamp((performance.now()-cursor.current.down)/850, 0, 1) };
        cursor.current.down = -1;
        start();
      }} />
    <footer>
      {running ? t('观察结构变化…', 'Watch the structure…') : result ? <>
        <strong>{result.won ? t('过关！','Passed!') : t('再试一次','Try again')}
          {strike ? '　' + result.fallen + '/' + result.total + ' · ' + result.percent + '%' +
            (!result.won ? t('　还差 ','　Need ') + ((stage ? Math.ceil(result.total*goal/100) : 1) - result.fallen) + t(' 张',' more') : '')
            : result.reason === 'hit' ? t('　落球击中了国王','　Ball hit K')
              : result.reason === 'outside' ? t('　国王离开金线','　Outside the lines')
              : result.lost ? t('　国王倒下了','　King toppled') : t('　国王安全','　King safe')}</strong>
        <button onClick={() => setResult(null)}>{strike ? t('重新瞄准','Aim again') : t('回到测试前','Edit')}</button>
        <button onClick={start}>{t('立即重测','Retest')}</button>
        {stage < 3 ? <button className="gold" onClick={() => reset(stage+1)}>{result.won ? t('下一关 →','Next →') : t('跳过','Skip')}</button>
          : <><button className="gold" onClick={onCampaign}>{t('开始战役','Campaign')}</button><button onClick={onFree}>{t('自由搭建','Free build')}</button></>}
      </> : strike ? <span>{t('上下移动瞄准　·　按住越久，发射越快','Aim vertically · Hold longer for more speed')}</span> : <>
        <strong>{status || t('用牌 ','Cards ') + supports.length + '/' + limit}</strong>
        {stage === 2 && <label><input type="checkbox" checked={assist} onChange={e => setAssist(e.target.checked)} /> {t('屋顶吸附','Snap roof')}</label>}
        <label>{t('倾角','Tilt')} {tilt}° <input type="range" min="-60" max="60" step="5" value={tilt}
          onChange={e => { setTilt(+e.target.value); setAssist(false); }} /></label>
        <button disabled={!supports.length} onClick={() => { setStatus(''); setSupports(supports.slice(0,-1)); }}>{t('撤销','Undo')}</button>
        <button className="gold" disabled={!ready || !supports.length} onClick={start}>{t('开始测试','Test')}</button>
      </>}
    </footer>
  </main>;
}
