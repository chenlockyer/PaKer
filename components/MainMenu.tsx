/// <reference lib="dom" />
import React from 'react';
import { Quaternion, Vector3 } from 'three';
import type { AppTheme, Blueprint } from '../types';
import { OFFICIAL_TUTORIAL_BLUEPRINTS } from '../services/officialBlueprints';

interface MainMenuProps {
  blueprints: Blueprint[];
  onIntro: () => void;
  onStartChallenge: () => void;
  onStartBattle: () => void;
  onStartFree: () => void;
  onLoad: () => void;
  onSettings: () => void;
  onOpenLevelStudio: () => void;
  onOpenPhysicsLab: () => void;
  hasSave: boolean;
  lang: 'en' | 'zh';
  theme: AppTheme;
}


type Mode = 'intro' | 'challenge' | 'battle' | 'free';


const suits = ['♠', '♥', '♣', '♦'];

function Deck() {
  return <defs>
    <linearGradient id="paper" x2=".25" y2="1">
      <stop stopColor="#fffdf8"/><stop offset=".48" stopColor="#fff9e8"/><stop offset="1" stopColor="#dfd5c0"/>
    </linearGradient>
    <linearGradient id="reverse" x2="1" y2=".6">
      <stop stopColor="#5787bb"/><stop offset="1" stopColor="#224979"/>
    </linearGradient>
    <linearGradient id="moon" x2="0" y2="1">
      <stop stopColor="#fff0c7"/><stop offset=".55" stopColor="#ffc988"/><stop offset="1" stopColor="#ed9b62" stopOpacity=".1"/>
    </linearGradient>
    <linearGradient id="reflection" x2="0" y2="1">
      <stop stopColor="white" stopOpacity=".32"/><stop offset="1" stopColor="white" stopOpacity="0"/>
    </linearGradient>
    <mask id="table-fade"><rect x="-250" y="649" width="1450" height="140" fill="url(#reflection)"/></mask>
    <pattern id="weave" width="12" height="16" patternUnits="userSpaceOnUse">
      <path d="M6 0 12 8 6 16 0 8Z" fill="none" stroke="#caa36e" strokeWidth=".65"/>
      <circle cx="6" cy="8" r="1.1" fill="#eec68c"/>
    </pattern>
    {suits.map((suit, i) => <g id={`poker-${i}`} key={suit} fill={i%2 ? '#a62d2c' : '#1a2636'}>
      <rect width="100" height="150" rx="5" fill="url(#paper)" stroke="#ab916c" strokeWidth="1.4"/>
      <rect x="6" y="6" width="88" height="138" rx="3" fill="none" stroke="#795d42" strokeWidth=".7"/>
      {[0,180].map(angle => <g key={angle} transform={`rotate(${angle} 50 75)`}>
        <text x="16" y="23" fontSize="16" textAnchor="middle">{['A','K','Q','J'][i]}</text>
        <text x="16" y="36" fontSize="13" textAnchor="middle">{suit}</text>
        <path d="M32 16H68M50 12l4 4-4 4-4-4Z" stroke="#977346" fill="none"/>
      </g>)}
      <text x="50" y="93" fontSize="53" textAnchor="middle">{suit}</text>
    </g>)}
    <g id="poker-back">
      <rect width="100" height="150" rx="5" fill="url(#reverse)" stroke="#f2cc85" strokeWidth="2"/>
      <rect x="6" y="6" width="88" height="138" fill="url(#weave)" stroke="#be975d"/>
      <path d="M50 18 86 75 50 132 14 75Z" fill="#295889" stroke="#e1b070" strokeWidth="2"/>
      <path d="M50 27 79 75 50 123 21 75Z" fill="none" stroke="#d6b077"/>
      <text x="50" y="88" fill="#ffdb97" fontSize="38" textAnchor="middle">♠</text>
    </g>
  </defs>;
}

// Project the front and receding edges of each card into the title illustration.
function Tower({x, y, rows, scale = 1, gap = 0}: {
  x: number; y: number; rows: number; scale?: number; gap?: number;
}) {
  return <g transform={`translate(${x} ${y}) scale(${scale})`}>
    {Array.from({length: rows}, (_, level) => {
      const count = rows - level;
      return <g key={level} transform={`translate(0 ${-level * 126})`}>
        {Array.from({length: count}, (_, i) => {
          const offset = (i - (count - 1) / 2) * 119;
          if (Math.abs(offset) < gap - level * 60) return null;
          return <g key={i} transform={`translate(${offset - 36} 0)`}>
            <path d="M-55 0H56L134 -21H22Z" fill="#87a1b9"/>
            <use href="#poker-back" transform="matrix(.78 -.21 -.36 .82 0 -123)" />
            <use href={count > 1 && (i+level*2)%5 === 3 ? '#poker-back' : '#poker-'+(i+level)%4}
              transform="matrix(.78 -.21 .36 .82 0 -123)" />
            <path d="M0 -123 54 0" stroke="#ffe3ab" strokeWidth="2"/>
          </g>;
        })}
        {count > 1 && <path d={`M${-count*59-22} -123l78 -21h${count*118-32}l-78 21Z`}
          fill="#d8aa70" stroke="#ffe3b4" strokeWidth="2"/>}
      </g>;
    })}
  </g>;
}

function Skyline() {
  return <>
    {/* A tower of stacked, upright playing cards behind the pyramid. */}
    {[{x: 552, floors: 6}, {x: 694, floors: 8}, {x: 796, floors: 4}].map(({x, floors}) => (
      <g key={x} transform={`translate(${x} 649)`}>
        {Array.from({length: floors}, (_, floor) => (
          <g key={floor} transform={`translate(0 ${-floor*64}) scale(${floor >= floors-2 ? .76 : 1} 1)`}>
            <use href="#poker-back" transform="matrix(.44 .09 0 .42 -59 -72)" />
            <use href="#poker-back" transform="matrix(.44 .09 0 .42 -15 -63)" />
            <use href={floor%3 === 0 ? '#poker-1' : '#poker-0'} transform="matrix(.32 -.19 0 .42 29 -54)" />
            <path d="M-63 -72l32 -19 96 18 -36 19Z" fill="#d4a361" stroke="#ffe2a7" strokeWidth="1.8"/>
          </g>
        ))}
        <g transform={`translate(0 ${-floors*64})`}>
          <path d="M-41 -16 -9 -62 22 8Z" fill="#396b9b" stroke="#fbd695"/>
          <path d="M-9 -62 22 8 48 -8Z" fill="url(#paper)" stroke="#fbd695"/>
          <path d="M-9 -60V-96" stroke="#ffdc99" strokeWidth="2"/>
          <circle cx="-9" cy="-96" r="3" fill="#fff7cc"/>
        </g>
      </g>
    ))}
    <Tower x={344} y={649} rows={7} scale={.555}/>
  </>;
}

// Orthographic view of the saved card planes. Local Y is the face normal.
function BlueprintFort({ blueprint, x, yaw }: { blueprint: Blueprint; x: number; yaw: number }) {
  const { width, height } = blueprint.cardDimensions;
  const view = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), .63)
    .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw));
  const cards = blueprint.snapshot.cards.map(card => {
    const rotation = view.clone().multiply(new Quaternion().fromArray(card.quaternion));
    const center = new Vector3(...card.position).applyQuaternion(view);
    const across = new Vector3(width, 0, 0).applyQuaternion(rotation);
    const down = new Vector3(0, 0, height).applyQuaternion(rotation);
    const back = across.x * down.y - across.y * down.x > 0;
    if (back) across.negate();
    const origin = center.clone().addScaledVector(across, -.5).addScaledVector(down, -.5);
    const transform = [across.x / 100, -across.y / 100, down.x / 150, -down.y / 150, origin.x, -origin.y];
    const suit = ['spades', 'hearts', 'clubs', 'diamonds'].indexOf(card.suit);
    return {
      id: card.id, depth: center.z, transform,
      face: back ? 'back' : Math.max(0, suit),
      right: Math.abs(center.x) + (Math.abs(across.x) + Math.abs(down.x)) / 2,
      bottom: -center.y + (Math.abs(across.y) + Math.abs(down.y)) / 2,
    };
  }).sort((a, b) => a.depth - b.depth);
  const scale = Math.min(183 / Math.max(...cards.map(card => card.right)), 165 / blueprint.snapshot.bounds.size[1]);
  const baseline = 649 - scale * Math.max(...cards.map(card => card.bottom));
  return <g data-fort={blueprint.name} transform={`translate(${x} ${baseline}) scale(${scale})`}>
    {cards.map(card => <use key={card.id} href={`#poker-${card.face}`} transform={`matrix(${card.transform.join(' ')})`} />)}
  </g>;
}

function Siege({ blueprints }: Pick<MainMenuProps, 'blueprints'>) {
  const findFort = (name: string) => blueprints.find(bp => bp.name.trim() === name && bp.snapshot.cards.length)
    ?? OFFICIAL_TUTORIAL_BLUEPRINTS[3];
  return <>
    <BlueprintFort blueprint={findFort('飞镖塔原型')} x={266} yaw={.32} />
    <BlueprintFort blueprint={findFort('炮台')} x={683} yaw={-.45} />
    <g transform="translate(0 82)">
      {/* The ballista and the cannon sit on separate card platforms. */}
      <g stroke="#b27a38" strokeWidth="2" strokeLinejoin="round" fill="url(#reverse)">
        <path d="M157 342l51 -18h151l-53 18v10H157Z"/>
        <path d="M201 342l23 -73h39l27 73Z"/>
        <circle cx="245" cy="285" r="24"/><circle cx="245" cy="285" r="11" fill="#db9e55"/>
        <path d="M146 279l220 -39 5 16 -219 42Z"/>
        <path d="M348 170Q402 245 336 333L355 252Z" fill="#995c2a"/>
        <path d="M348 170 172 277 336 333" fill="none"/>
        <path d="M173 277 386 238l-22 -6 5 16 17 -10" strokeWidth="4"/>
        <path d="M202 325V153l-53 13 53 20" fill="#4782b5"/>
        <g transform="translate(-18 -32)">
          <path d="M597 387l61 -20h168l-62 20v10H597Z"/>
          <path d="M680 381l25 -66h80l15 66Z"/>
          <g transform="rotate(20 737 320)">
            <path d="M580 293h110q99 -17 99 29t-99 29H580Z" fill="url(#reverse)"/>
            <rect x="573" y="284" width="23" height="76" rx="5"/>
            <rect x="651" y="290" width="12" height="65" rx="3" fill="#be8446"/>
            <path d="M603 304h121" strokeWidth="4"/>
          </g>
          <circle cx="736" cy="353" r="38"/><circle cx="736" cy="353" r="27"/>
          <path d="M736 326v54m-27-27h54m-46-19 38 38m0-38-38 38"/>
          <circle cx="736" cy="353" r="9" fill="#c68646"/>
          <path d="M790 343V208l58 16 -58 21" fill="#c44037"/>
        </g>
      </g>
      <path d="M369 242Q525 108 701 300M567 235Q483 380 275 319" fill="none" stroke="#936342" strokeDasharray="5 8" opacity=".7"/>
      <g className="siege-dart">
        <path d="M-100 0H2" stroke="#a6ebff" strokeWidth="4"/>
        <path d="M-42 0 -62 -12 -40 -11 -24 0 -40 11 -62 12Z" fill="#277ec3"/>
        <path d="M10 0 -18 -9 -12 0 -18 9Z" fill="#ecfcff" stroke="#2d6899"/>
      </g>
      <g className="siege-shell">
        <path d="M-74 0 -4 -9V9Z" fill="#ff632c"/>
        <circle r="11" fill="#ffecaa" stroke="#fa7333" strokeWidth="4"/>
      </g>
      <path className="siege-flash" d="m566 236-44 -4 20 -9 -17 -24 29 13 -3 -22Z" fill="#fff8bf"/>
    </g>
  </>;
}

function TitleScene({mode, blueprints}: {mode: Mode; blueprints: Blueprint[]}) {
  return <svg className="title-scene" viewBox="0 0 940 800" aria-hidden="true">
    <Deck />
    <g className="title-orbit" fill="none" stroke="#a07c4e">
      <circle cx="470" cy="370" r="328" opacity=".35"/>
      <circle cx="470" cy="370" r="320" strokeDasharray="1 9" strokeWidth="3" opacity=".6"/>
      <circle cx="470" cy="370" r="272" opacity=".48"/>
      <path d="M470 18v47m-9-23h18M120 370h44m612 0h44"/>
    </g>
    <circle cx="470" cy="370" r="249" fill="url(#moon)"/>
    <path d="M-40 649V546l120-59 60 17 119-81 107 69 187-38 95 25 112-58 126 62 94-14v180" fill="#adc7de" opacity=".74"/>
    <path d="M-80 649V530l208 32 114-46 182 58 73-40 181 7 142-62 200 57v113" fill="#94b2d0"/>
    <g key={mode} className="title-model">
      <g id="card-monument">
        {mode === 'challenge' && <Tower x={470} y={649} rows={5} scale={.86}/>}
        {mode === 'battle' && <Siege blueprints={blueprints} />}
        {mode === 'free' && <Skyline />}
      </g>
      <g mask="url(#table-fade)"><use href="#card-monument" transform="translate(0 1298) scale(1 -1)"/></g>
    </g>
    <path d="M46 650H920" stroke="#6585a9" opacity=".63"/>
    {mode === 'challenge' && <g className="drifting-cards">
      <use href="#poker-3" transform="translate(116 260) rotate(-32) scale(.52)"/>
      <use href="#poker-back" transform="translate(765 155) rotate(24) scale(.64)"/>
      <use href="#poker-0" transform="translate(858 411) rotate(52) scale(.38)"/>
    </g>}
    {Array.from({length: 66}, (_, i) => <circle key={i} cx={(i*293)%926} cy={(i*i*13)%660}
      r={i%4*.55+.45} fill="#ffe2a4" opacity={.25+i%5*.14}/>)}
  </svg>;
}

const MainMenu: React.FC<MainMenuProps> = ({
  blueprints,
  onIntro,
  onStartChallenge,
  onStartBattle,
  onStartFree,
  onLoad,
  onSettings,
  onOpenLevelStudio,
  onOpenPhysicsLab,
  hasSave,
  theme,
  lang,
}) => {
  const zh = lang === 'zh';
  const [active, setActive] = React.useState<Mode>('intro');
  const modes = [
    { id: 'intro', suit: '♣', title: zh ? '三分钟上手' : 'Quick play',
      hint: zh ? '一牌摧城 · 保护国王 · 随时跳关' : 'One shot · Protect the King · Skip anytime', start: onIntro },
    { id: 'challenge', suit: '♠', title: zh ? '开始挑战' : 'Start Challenge',
      hint: zh ? '搭起纸牌塔，迎接风力与重压考验' : 'Build a tower to withstand wind and weight', start: onStartChallenge },
    { id: 'battle', suit: '♥', title: zh ? '纸牌攻城' : 'Card Siege',
      hint: zh ? '本地双人对战，弹射纸牌摧毁敌堡' : 'Local 1v1 · Build your fort and fire back', start: onStartBattle },
    { id: 'free', suit: '♦', title: zh ? '自由搭建' : 'Free Build',
      hint: zh ? '随心搭建，试验你的建筑创意' : 'Explore shapes and build at your own pace', start: onStartFree },
  ] as const;
  return (
    <main className="menu-screen ui-scale-surface" data-palette={theme}>
      <TitleScene mode={active === 'intro' ? 'challenge' : active} blueprints={blueprints} />
      <div className="menu-layout">
        <header className="menu-title">
          <span>HOUSE OF CARDS</span>
          <h1>{zh ? '纸牌建筑师' : 'Card Architect'}</h1>
        </header>
        <section className="menu-modes" aria-label={zh ? '游戏模式' : 'Game modes'}>
          {modes.map((mode, index) => (
            <button key={mode.id} className={`menu-action ${mode.id === 'intro' ? 'intro-entry' : ''} ${active === mode.id ? 'is-current' : ''}`}
              onKeyDown={event => {
                if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
                event.preventDefault();
                const direction = event.key === 'ArrowDown' ? 1 : -1;
                const next = (index + direction + modes.length) % modes.length;
                event.currentTarget.parentElement?.querySelectorAll('button')[next]?.focus();
              }}
              onPointerEnter={() => setActive(mode.id)} onFocus={() => setActive(mode.id)} onClick={mode.start}>
              <span className="mode-rank" aria-hidden="true">{mode.suit}</span>
              <strong>{mode.title}</strong>
              <small>{mode.hint}</small>
              <span className="mode-arrow" aria-hidden="true">
                <svg width="28" height="16" viewBox="0 0 28 16" fill="none" stroke="currentColor" strokeWidth="1.6">
                  <path d="M2 8h23m-7-7 7 7-7 7" />
                </svg>
              </span>
            </button>
          ))}
        </section>
        <nav className="menu-secondary" aria-label={zh ? '其他操作' : 'More options'}>
          <button onClick={onLoad} disabled={!hasSave}>
            <svg viewBox="0 0 24 24"><path d="M3 7v6h6M3 13a9 9 0 1 1 3 6M12 7v6l4 2"/></svg>
            {hasSave ? (zh ? '继续上次搭建' : 'Continue Build') : (zh ? '暂无存档' : 'No saved build')}
          </button>
          <button onClick={onOpenLevelStudio}>
            <svg viewBox="0 0 24 24"><path d="m4 16-1 5 5-1L21 7l-4-4Zm10-10 4 4M13 21h8"/></svg>
            {zh ? '关卡编辑器' : 'Level Studio'}
          </button>
          {import.meta.env.DEV && <button onClick={onOpenPhysicsLab}>
            <svg viewBox="0 0 24 24"><path d="M8 3h8m-6 0v7L4 20q0 1 2 1h12q2 0 2-1l-6-10V3M8 14h8"/></svg>
            {zh ? '物理实验室' : 'Physics Lab'}
          </button>}
          <button onClick={onSettings}>
            <svg viewBox="0 0 24 24"><path d="M3 7h4m4 0h10M3 17h10m4 0h4"/><circle cx="9" cy="7" r="2.5"/><circle cx="15" cy="17" r="2.5"/></svg>
            {zh ? '设置' : 'Settings'}
          </button>
        </nav>
      </div>
    </main>
  );
};

export default MainMenu;
