/**
 * Card Siege HUD: phase banner, clock, both sides' collapse read-outs, the
 * active side's action panel and a compact build toolbar (blueprint, presets,
 * tools, freeze, launch preset) so the battle screen does not need the campaign
 * overlay.
 */

import React, { useMemo } from 'react';
import {
  BlueprintGuideState,
  InteractionMode,
  LaunchPreset,
  PointerMode,
  RotationPreset,
} from '../types';
import {
  COLLAPSE_THRESHOLD,
  MIN_STANDING_CARDS,
  type BattleArena,
  type BattleSide,
  type BattleShotRecord,
  type BattleState,
} from '../battle/types';
import { AMMO_LOAD_LIMIT, isReadyAmmo, phaseDurationMs, totalTurns, turnIndexOf } from '../battle/engine';
import type { BattleBudgetView, PlacementVerdict } from '../hooks/useBattleController';
import type { PlacementRole } from '../battle/engine';
import { BuildControls, type BlueprintDrawer } from './UIOverlay';
import { useInput } from '../input/InputContext';

const SIDE_NAME: Record<BattleSide, Record<'zh' | 'en', string>> = {
  A: { zh: '蓝方', en: 'Blue' },
  B: { zh: '红方', en: 'Red' },
};

const PLACEMENT_REASON: Record<string, Record<'zh' | 'en', string>> = {
  'not-your-turn': { zh: '现在不是这一方的回合', en: 'Not this side’s turn' },
  'wrong-phase': { zh: '当前阶段不能放牌', en: 'Placement is closed in this phase' },
  'action-already-used': { zh: '本回合的工程行动已经用掉了', en: 'The engineering action is already spent' },
  budget: { zh: '这一类的牌已经用完了', en: 'That card budget is empty' },
  'outside-zone': { zh: '只能建在自己的建筑区里', en: 'Build only inside your own zone' },
};

export interface BattleHUDProps {
  lang: 'zh' | 'en';
  state: BattleState;
  arena: BattleArena;
  budgets: Record<BattleSide, BattleBudgetView>;
  pendingRole: PlacementRole;
  placementVerdict: PlacementVerdict | null;
  presets: RotationPreset[];
  currentPresetId: string;
  setPresetId: (id: string) => void;
  pointerMode: PointerMode;
  setPointerMode: (mode: PointerMode) => void;
  launchPreset: LaunchPreset;
  setLaunchPreset: (preset: LaunchPreset) => void;
  isFreezeMode: boolean;
  onToggleFreeze: () => void;
  onSetRole: (role: PlacementRole) => void;
  awaitingReady: boolean;
  onReady: () => void;
  onSkip: () => void;
  onResign: () => void;
  onRequestCamera: (view: 'global' | 'mine' | 'theirs' | 'fire') => void;
  onRematch: () => void;
  onExit: () => void;
  onUndo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onRedo: () => void;
  interactionMode: InteractionMode;
  setInteractionMode: (mode: InteractionMode) => void;
  blueprintDrawer?: BlueprintDrawer;
  onOpenBlueprint: () => void;
  onClearBlueprint: () => void;
  blueprintLabel: string | null;
  blueprintGuide: BlueprintGuideState | null;
  onRotateBlueprint: (direction: -1 | 1) => void;
}

const formatSeconds = (ms: number) => {
  const safe = Math.max(0, ms) / 1000;
  if (safe >= 10) return safe.toFixed(0);
  return safe.toFixed(1);
};

const ShotSummary = ({ shot, lang }: { shot: BattleShotRecord; lang: 'zh' | 'en' }) => (
  <div className="battle-shot">
    <span className="battle-shot-kicker">
      {lang === 'zh'
        ? `第 ${shot.round} 回合 · ${SIDE_NAME[shot.side].zh}出手`
        : `Round ${shot.round} · ${SIDE_NAME[shot.side].en}`}
    </span>
    <div className="battle-shot-row">
      <span>{lang === 'zh' ? '击倒' : 'Knocked'}</span>
      <strong>{shot.knockedCards}</strong>
    </div>
    <div className="battle-shot-row">
      <span>{lang === 'zh' ? '倒塌率' : 'Collapse'}</span>
      <strong>
        {Math.round(shot.collapseAfter.A * 100)}% / {Math.round(shot.collapseAfter.B * 100)}%
      </strong>
    </div>
    <div className="battle-shot-row">
      <span>{lang === 'zh' ? '出手速度' : 'Exit speed'}</span>
      <strong>{shot.targetSpeed.toFixed(1)}</strong>
    </div>
  </div>
);

function TeamScore({side, state, lang}: Pick<BattleHUDProps, 'state' | 'lang'> & {side: BattleSide}) {
  const { standing, fallen, rate } = state.sides[side].collapse;
  const label = lang === 'zh' ? '倒塌率达到 50% 判负' : 'Lose at 50% collapse';
  return (
    <section className={`battle-core team-${side} ${state.activeSide === side ? 'is-current' : ''}`} title={label}>
      <div>
        <strong>{SIDE_NAME[side][lang]}</strong>
        <small>{lang === 'zh' ? '站牌' : 'Standing'} {standing} · {lang === 'zh' ? '已倒' : 'Fallen'} {fallen}</small>
        <b>{lang === 'zh' ? '倒塌' : 'Loss'} {Math.round(rate * 100)}%</b>
      </div>
      <div className="siege-gauge"><i style={{width: Math.min(100, rate / COLLAPSE_THRESHOLD * 100) + '%'}} /></div>
    </section>
  );
}

const BattleHUD: React.FC<BattleHUDProps> = ({
  lang,
  state,
  arena,
  budgets,
  pendingRole,
  placementVerdict,
  presets,
  currentPresetId,
  setPresetId,
  pointerMode,
  setPointerMode,
  launchPreset,
  setLaunchPreset,
  isFreezeMode,
  onToggleFreeze,
  onSetRole,
  awaitingReady,
  onReady,
  onSkip,
  onResign,
  onRequestCamera,
  onRematch,
  onExit,
  onUndo,
  canUndo, canRedo, onRedo, interactionMode, setInteractionMode,
  onOpenBlueprint,
  blueprintDrawer,
  onClearBlueprint,
  blueprintLabel,
  blueprintGuide,
  onRotateBlueprint,
}) => {
  const { formatBinding } = useInput();
  const side = state.activeSide;
  const budget = budgets[side];
  const duration = phaseDurationMs(state);
  const unlimited = !state.config.timed;
  const hasAmmo = state.cards.some(card => isReadyAmmo(card, side));
  const progress = duration > 0 ? Math.max(0, Math.min(1, state.timeLeftMs / duration)) : 0;
  const turn = Math.min(turnIndexOf(state) + 1, totalTurns(state));
  const isBuild = state.phase === 'build';
  const isEngineer = state.phase === 'engineer';
  const isFire = state.phase === 'fire';
  const finished = state.phase === 'finished';
  const standingNow = state.cards.filter(record => record.side === side && record.standing).length;
  const canFinishBuild = standingNow >= MIN_STANDING_CARDS;

  const copy = useMemo(() => (lang === 'zh' ? {
    round: '回合',
    turn: '手',
    buildTitle: '建造阶段',
    settleTitle: '稳定检查',
    inspectTitle: '检查战场',
    engineerTitle: '工程行动',
    fireTitle: '发射阶段',
    resolveTitle: '结算',
    finishedTitle: '对局结束',
    finishBuild: '完成建造',
    skip: '跳过',
    skipFire: '放弃攻击',
    resign: '认输',
    structure: '结构牌',
    ammo: '弹药牌',
    reserve: '储备牌',
    reload: '装填弹药',
    hintBuild: '先搭底座再往上加：每张立着的牌都算进倒塌率，倒掉一半就输。',
    hintEngineer: '装满 5 张自动进入发射，也可提前发射。装填前可改用 1 张储备牌加固。',
    hintFire: '按住金色高亮的弹药牌蓄力，松手打出去。',
    hintWait: '等待结算，双方都不能操作。',
    camera: '视角',
    global: '全局',
    mine: '己方',
    theirs: '对方',
    tools: '工具',
    presets: '预设',
    launchMode: '弹射方式',
    freezeOn: '物理暂停',
    freezeOff: '物理生效',
    undo: '撤销',
    exit: '退出对战',
    rematch: '再来一局',
    winner: '获胜',
    draw: '平局',
    reasonCollapse: '结构倒塌',
    reasonResign: '认输',
    reasonRoundLimit: '回合上限判定',
    collapseSummary: '倒塌状态',
    exitHint: '返回主菜单会放弃这局对战。',
    lastShot: '上一发',
    noShot: '还没有出手记录',
    confirmResign: '确定认输吗？',
    blueprint: '蓝图',
    blueprintClear: '移除投影',
    blueprintActive: '参考中',
    noBlueprint: '没有可用的蓝图',
    blueprintPlacing: '选择蓝图原点',
    blueprintPlaceHint: '移动鼠标预览，点击地面放置',
    rotateLeft: '左转 90°',
    rotateRight: '右转 90°',
    rotateHint: '旋转',
    fineRotateHint: '微调',
    resetRotateHint: '回正',
  } : {
    round: 'Round',
    turn: 'turn',
    buildTitle: 'Build phase',
    settleTitle: 'Settle check',
    inspectTitle: 'Inspect',
    engineerTitle: 'Engineering',
    fireTitle: 'Fire',
    resolveTitle: 'Resolve',
    finishedTitle: 'Match over',
    finishBuild: 'Finish build',
    skip: 'Skip',
    skipFire: 'Hold fire',
    resign: 'Resign',
    structure: 'Structure',
    ammo: 'Ammo',
    reserve: 'Reserve',
    reload: 'Load ammo',
    hintBuild: 'Base first, then stack: every card standing on an edge counts, and half of them falling loses.',
    hintEngineer: 'Load up to 5 cards or reinforce once. Aim early or fill all 5 to aim automatically.',
    hintFire: 'Press and hold a highlighted ammo card, release to fire.',
    hintWait: 'Resolving — neither side may act.',
    camera: 'Camera',
    global: 'Global',
    mine: 'Mine',
    theirs: 'Theirs',
    tools: 'Tools',
    presets: 'Presets',
    launchMode: 'Launch',
    freezeOn: 'Physics paused',
    freezeOff: 'Physics live',
    undo: 'Undo',
    exit: 'Leave battle',
    rematch: 'Rematch',
    winner: 'wins',
    draw: 'Draw',
    reasonCollapse: 'structure collapsed',
    reasonResign: 'resignation',
    reasonRoundLimit: 'round limit',
    collapseSummary: 'Collapse',
    exitHint: 'Leaving returns to the main menu and drops this match.',
    lastShot: 'Last shot',
    noShot: 'No shot fired yet',
    confirmResign: 'Resign this match?',
    blueprint: 'Blueprint',
    blueprintClear: 'Clear guide',
    blueprintActive: 'Guiding',
    noBlueprint: 'No saved blueprints',
    blueprintPlacing: 'Choose blueprint origin',
    blueprintPlaceHint: 'Move to preview, then click the floor to place',
    rotateLeft: 'Left 90°',
    rotateRight: 'Right 90°',
    rotateHint: 'Rotate',
    fineRotateHint: 'Fine',
    resetRotateHint: 'Reset',
  }), [lang]);

  const actionHint = () => {
    if (isBuild) return copy.hintBuild;
    if (isEngineer) return copy.hintEngineer;
    if (!isFire) return copy.hintWait;
    if (!hasAmmo) return lang === 'zh'
      ? '场上没有己方弹药牌。请放弃攻击，下回合选择装填弹药。'
      : 'No ammo on the table. Pass and load ammo next turn.';
    if (launchPreset === 'card-back-half') return lang === 'zh'
      ? '翻滚需要按住弹药牌背面。看不到牌背时，请切换直线或斜抛。'
      : 'Hold the back of the ammo card or switch to another launch mode.';
    return copy.hintFire;
  };

  const phaseTitle = state.phase === 'build' ? copy.buildTitle
    : state.phase === 'settle' ? copy.settleTitle
      : state.phase === 'inspect' ? copy.inspectTitle
        : state.phase === 'engineer' ? copy.engineerTitle
          : state.phase === 'fire' ? copy.fireTitle
            : state.phase === 'resolve' ? copy.resolveTitle
              : copy.finishedTitle;

  const outcomeText = () => {
    if (!state.outcome) return '';
    const { winner, reason } = state.outcome;
    const reasonText = reason === 'collapse' ? copy.reasonCollapse
      : reason === 'resign' ? copy.reasonResign
        : copy.reasonRoundLimit;
    const who = winner === 'draw' ? copy.draw : `${SIDE_NAME[winner][lang]} ${copy.winner}`;
    return `${who} · ${reasonText}`;
  };

  if (awaitingReady) {
    const player = SIDE_NAME[side][lang];
    return (
      <div className="battle-hud ui-scale-surface">
        <div className="result-layer battle-handoff" role="dialog" aria-modal="true" aria-labelledby="handoff-title">
          <section className="result-card">
            <span className="panel-kicker">
              {isBuild ? copy.buildTitle : `${copy.round} ${state.round} / ${state.config.rounds}`}
            </span>
            <h2 id="handoff-title">
              <i className={`battle-side-pip battle-side-${side.toLowerCase()}`} />
              {lang === 'zh' ? `请交给${player}` : `Pass to ${player}`}
            </h2>
            <p>{isBuild
              ? unlimited ? copy.hintBuild : (lang === 'zh' ? `建造 ${state.config.buildSeconds} 秒，至少立起 ${MIN_STANDING_CARDS} 张牌` : `Build for ${state.config.buildSeconds}s. Stand at least ${MIN_STANDING_CARDS} cards.`)
              : (lang === 'zh' ? '先观察战场，再补牌或装填，最后发射。' : 'Inspect the table, reinforce or reload, then fire.')}</p>
            <p>{lang === 'zh' ? '牌桌已暂停，准备好再继续。' : 'Table paused until you are ready.'}</p>
            <button className="primary-button" autoFocus onClick={onReady}>
              {lang === 'zh' ? `${player}准备好了` : `${player} ready`}
            </button>
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className={`game-ui battle-hud ui-scale-surface turn-${side}`}>
      <header className="battle-topbar">
        <div className="siege-round" title={arena.name[lang]}>
          <span>{copy.round} <b>{state.round}</b> / {state.config.rounds}</span>
          <small>{copy.turn} {turn} / {totalTurns(state)}</small>
        </div>
        <div className="siege-score">
          <TeamScore side="A" state={state} lang={lang} />
          <div className="siege-phase">
            <strong className={`battle-phase-name phase-${state.phase}`}>{SIDE_NAME[side][lang]} · {phaseTitle}</strong>
            <span className={`battle-clock ${!unlimited && state.timeLeftMs <= 5000 ? 'is-urgent' : ''}`}>
              <strong>{unlimited ? '∞' : formatSeconds(state.timeLeftMs)}</strong>
            </span>
            {!unlimited && <i style={{width: progress * 100 + '%'}} />}
          </div>
          <TeamScore side="B" state={state} lang={lang} />
        </div>
        <nav className="top-actions">
          {isBuild && <button className="blueprint-action" onClick={onOpenBlueprint}>{copy.blueprint}</button>}
          <button onClick={() => { if (window.confirm(copy.confirmResign)) onResign(); }}>{copy.resign}</button>
        </nav>
      </header>

      {blueprintLabel && (
        <div className={`siege-guide ${blueprintGuide?.placing ? 'is-placing' : ''}`}>
          <div className="siege-guide-heading">
            {blueprintGuide?.placing && <span>{copy.blueprintPlacing}</span>}
            <strong>{blueprintLabel}</strong>
          </div>
          {blueprintGuide?.placing && (
            <>
              <span className="siege-guide-angle" aria-label={lang === 'zh' ? '当前旋转角度' : 'Current rotation'}>
                {((Math.round(blueprintGuide.yaw * 180 / Math.PI) % 360) + 360) % 360}°
              </span>
              <button
                className="siege-guide-rotate"
                onClick={() => onRotateBlueprint(-1)}
                aria-label={copy.rotateLeft}
                title={copy.rotateLeft}
              >
                ↶ 90°
              </button>
              <button
                className="siege-guide-rotate"
                onClick={() => onRotateBlueprint(1)}
                aria-label={copy.rotateRight}
                title={copy.rotateRight}
              >
                ↷ 90°
              </button>
              <div className="siege-guide-hint">
                <span>{copy.blueprintPlaceHint}</span>
                <small>
                  {formatBinding('card.yawLeft')} / {formatBinding('card.yawRight')} {copy.rotateHint}
                  {' · '}{formatBinding('preset.previous')} / {formatBinding('preset.next')} {copy.fineRotateHint}
                  {' · '}{formatBinding('card.resetRotation')} {copy.resetRotateHint}
                </small>
              </div>
            </>
          )}
          <button className="siege-guide-clear" onClick={onClearBlueprint} title={copy.blueprintClear} aria-label={copy.blueprintClear}>
            ×
          </button>
        </div>
      )}
      <aside className="siege-turn">
        <div className="battle-budget">
          <div><span>{copy.structure}</span><strong>{budget.structureLeft}/{state.config.structureCards}</strong></div>
          <div><span>{copy.reserve}</span><strong>{budget.reserveLeft}/{state.config.reserveCards}</strong></div>
          <div><span>{copy.ammo}</span><strong>{(isBuild || isEngineer) && AMMO_LOAD_LIMIT - budget.ammoLeft + '/' + AMMO_LOAD_LIMIT + ' · '}∞</strong></div>
        </div>
        {(isBuild || isEngineer) && (
          <div className="battle-role-row">
            <button
              className={pendingRole === 'structure' ? 'is-active' : ''}
              disabled={isEngineer && state.sides[side].ammoLoadedThisTurn > 0}
              onClick={() => onSetRole('structure')}
            >
              {isEngineer ? (lang === 'zh' ? '储备牌 · 加固' : 'Reinforce') : copy.structure}
            </button>
            <button
              className={pendingRole === 'ammo' ? 'is-active' : ''}
              disabled={budget.ammoLeft === 0 || (isEngineer && state.sides[side].engineerUsedThisTurn)}
              onClick={() => { blueprintDrawer?.toggle(false); onSetRole('ammo'); }}
            >
              {isEngineer ? copy.reload : copy.ammo}
            </button>
          </div>
        )}


        <div className="siege-instruction" aria-live="polite">
          {isBuild && !canFinishBuild
            ? (lang === 'zh' ? `立起至少 ${MIN_STANDING_CARDS} 张牌 · 已立 ${standingNow} 张` : `Stand ${MIN_STANDING_CARDS} cards · ${standingNow} ready`)
            : actionHint()}
        </div>
        {pointerMode === PointerMode.PLACE && placementVerdict && !placementVerdict.ok && placementVerdict.reason && (
          <p className="battle-verdict">
            {PLACEMENT_REASON[placementVerdict.reason]?.[lang] ?? placementVerdict.reason}
            {placementVerdict.reason === 'outside-zone' && placementVerdict.count
              ? `（${lang === 'zh' ? `${placementVerdict.count} 张会出界` : `${placementVerdict.count} cards outside`}）`
              : ''}
            {placementVerdict.reason === 'budget' && placementVerdict.count
              ? `（${lang === 'zh'
                ? `需要 ${placementVerdict.count} 张，只剩 ${placementVerdict.remaining ?? 0} 张`
                : `needs ${placementVerdict.count}, ${placementVerdict.remaining ?? 0} left`}）`
              : ''}
          </p>
        )}


        <div className="siege-advance">
          {isBuild && (
            <button onClick={onSkip} disabled={!canFinishBuild}>
              {copy.finishBuild}
            </button>
          )}
          {isEngineer && <button onClick={onSkip}>{hasAmmo ? (lang === 'zh' ? '进入发射' : 'Aim now') : copy.skip}</button>}
          {isFire && <button onClick={onSkip}>{copy.skipFire}</button>}
        </div>
        {state.lastShot && <details><summary>{copy.lastShot} · {state.lastShot.knockedCards} {lang === 'zh' ? '张击倒' : 'down'}</summary>
          <ShotSummary shot={state.lastShot} lang={lang} />
        </details>}
      </aside>
      <nav className="context-controls siege-camera" aria-label={copy.camera}>
        {isBuild && <>
          <button disabled={!canUndo} onClick={onUndo} title={formatBinding('history.undo')}>{copy.undo}</button>
          <button disabled={!canRedo} onClick={onRedo} title={formatBinding('history.redo')}>{lang === 'zh' ? '重做' : 'Redo'}</button>
        </>}
        <span>{copy.camera}</span>
        <button onClick={() => onRequestCamera('global')}>{copy.global}</button>
        <button onClick={() => onRequestCamera('mine')}>{copy.mine}</button>
        <button onClick={() => onRequestCamera('theirs')}>{copy.theirs}</button>
        {isFire && <button disabled={!hasAmmo} onClick={() => onRequestCamera('fire')}>{lang === 'zh' ? '发射视角' : 'Aim camera'}</button>}
      </nav>
      {(state.phase === 'build' || state.phase === 'engineer' || state.phase === 'fire') && (
        <BuildControls
          {...{presets, currentPresetId, setPresetId, interactionMode, setInteractionMode,
            pointerMode, setPointerMode, launchPreset, setLaunchPreset, isFreezeMode, lang, onUndo, onRedo}}
          blueprintDrawer={blueprintDrawer}
          battlePhase={state.phase}
          interactionEnabled
          setIsFreezeMode={onToggleFreeze}
        />
      )}

      {finished && (
        <div className="result-layer">
          <section className={`result-card ${state.outcome?.winner === 'draw' ? '' : 'is-success'}`}>
            <span className="panel-kicker">{copy.finishedTitle}</span>
            <div className="result-mark">{state.outcome?.winner === 'draw' ? '=' : '✓'}</div>
            <h2>{outcomeText()}</h2>
            <p>{state.outcome?.detail}</p>
            <div className="battle-result-cores">
              {(['A', 'B'] as BattleSide[]).map(item => {
                const itemCollapse = state.sides[item].collapse;
                return (
                  <div key={item}>
                    <span className={`battle-side-pip battle-side-${item.toLowerCase()}`} />
                    <strong>{SIDE_NAME[item][lang]}</strong>
                    <em>
                      {lang === 'zh' ? '站牌' : 'standing'} {itemCollapse.standing} ·
                      {' '}{lang === 'zh' ? '倒' : 'fallen'} {itemCollapse.fallen} ·
                      {' '}{Math.round(itemCollapse.rate * 100)}%
                    </em>
                  </div>
                );
              })}
            </div>
            <div className="result-actions">
              <button className="primary-button" onClick={onRematch}>{copy.rematch}</button>
              <button onClick={onExit}>{copy.exit}</button>
            </div>
            <small className="battle-exit-hint">{copy.exitHint}</small>
          </section>
        </div>
      )}
    </div>
  );
};

export default BattleHUD;
