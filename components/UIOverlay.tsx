/// <reference lib="dom" />
import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  AppTheme,
  BlueprintAssistance,
  BlueprintGuideProgress,
  BlueprintGuideState,
  BlueprintRecordingState,
  RotationPreset,
  InteractionMode,
  PointerMode,
  GameMode,
  LevelTutorialCue,
  LevelTutorialHint,
  ChallengePhase,
  ChallengeTestType,
  LaunchPreset,
} from '../types';
import { translations } from '../utils/translations';
import ChallengeHUD from './ChallengeHUD';
import { InputAction, useInput, useInputAction } from '../input/InputContext';

export interface BlueprintDrawer {
  open: boolean;
  toggle: (open: boolean) => void;
  content: React.ReactNode;
}

interface UIOverlayProps {
  blueprintDrawer?: BlueprintDrawer;
  presets: RotationPreset[];
  currentPresetId: string;
  setPresetId: (id: string) => void;
  interactionMode: InteractionMode;
  setInteractionMode: (mode: InteractionMode) => void;
  pointerMode: PointerMode;
  setPointerMode: (mode: PointerMode) => void;
  launchPreset: LaunchPreset;
  setLaunchPreset: (preset: LaunchPreset) => void;
  isFreezeMode: boolean;
  setIsFreezeMode: (val: boolean) => void;
  onClear: () => void;
  onSave: () => void;
  onLoad: () => void;
  onOpenBlueprint: () => void;
  blueprintGuide: BlueprintGuideState | null;
  blueprintProgress: BlueprintGuideProgress;
  onRotateBlueprint: (direction: -1 | 1) => void;
  onRelocateBlueprint: () => void;
  onToggleBlueprint: () => void;
  onStopBlueprint: () => void;
  onRestoreBlueprintStep: () => void;
  onSetBlueprintAssistance: (assistance: BlueprintAssistance) => void;
  blueprintRecording: BlueprintRecordingState | null;
  onFinishBlueprintRecording: () => void;
  onCancelBlueprintRecording: () => void;
  cardCount: number;
  lang: 'en' | 'zh';
  onOpenSettings: () => void;
  onBackToMenu: () => void;
  gameMode: GameMode;
  challengePhase: ChallengePhase;
  maxCards: number;
  minCards: number;
  levelIndex: number;
  levelCount: number;
  levelName: string;
  levelDescription: string;
  testType: ChallengeTestType;
  requiresBlueprintMatch: boolean;
  targetHeight: number;
  liveHeight: number;
  countdown: number;
  testTimeRemaining: number;
  score: number;
  stars: number;
  onStartTest: () => void;
  onAssistPlacement?: () => void;
  onRestoreAttempt: (quick: boolean) => void;
  finalHeight: number;
  onRetryChallenge: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onNextChallenge?: () => void;
  interactionEnabled: boolean;
  theme: AppTheme;
  tutorialEntry: { title: string; subtitle: string } | null;
  tutorialCue: LevelTutorialCue | null;
  tutorialCueIndex: number;
  tutorialCueCount: number;
  tutorialHint: LevelTutorialHint | null;
  tutorialFeedbackActive: boolean;
  tutorialWorldScreenPoint: { x: number; y: number; visible: boolean } | null;
  tutorialAvailable: boolean;
  tutorialSkippable: boolean;
  onDismissTutorialEntry: () => void;
  onAdvanceTutorialCue: () => void;
  onSkipTutorial: () => void;
  onRestartTutorial: () => void;
}

type PresetGroup = 'flat' | 'upright' | 'tilt' | 'custom';

const getPresetGroup = (preset: RotationPreset): PresetGroup => {
  if (preset.id.startsWith('flat_')) return 'flat';
  if (preset.id.includes('upright')) return 'upright';
  if (preset.id.startsWith('short_edge_') || preset.id.startsWith('long_edge_')) return 'tilt';
  return 'custom';
};

const PresetDiagram = ({ preset }: { preset: RotationPreset }) => {
  const scene = useMemo(() => {
    const rotation = new THREE.Quaternion().setFromEuler(new THREE.Euler(...preset.rotation, 'XYZ'));
    const corners = [
      new THREE.Vector3(-0.9, 0, -1.4),
      new THREE.Vector3(0.9, 0, -1.4),
      new THREE.Vector3(0.9, 0, 1.4),
      new THREE.Vector3(-0.9, 0, 1.4),
    ].map(point => point.applyQuaternion(rotation));
    const minY = Math.min(...corners.map(point => point.y));
    corners.forEach(point => { point.y -= minY; });

    const target = new THREE.Vector3(0, 0.75, 0);
    // A small horizontal offset keeps edge-on upright cards readable. The
    // vertical offset equals the ground-plane distance, preserving a 45°
    // viewing angle to the floor.
    const cameraX = 2.4;
    const cameraZ = 5;
    const camera = new THREE.Vector3(
      cameraX,
      target.y + Math.hypot(cameraX, cameraZ),
      cameraZ,
    );
    const cardCenter = corners.reduce(
      (sum, point) => sum.add(point),
      new THREE.Vector3(),
    ).multiplyScalar(1 / corners.length);
    const faceNormal = new THREE.Vector3(0, 1, 0).applyQuaternion(rotation);
    const isBack = faceNormal.dot(camera.clone().sub(cardCenter)) < 0;
    const forward = target.clone().sub(camera).normalize();
    const right = forward.clone().cross(new THREE.Vector3(0, 1, 0)).normalize();
    const up = right.clone().cross(forward).normalize();
    const project = (point: THREE.Vector3) => {
      const relative = point.clone().sub(camera);
      const depth = Math.max(0.1, relative.dot(forward));
      const scale = 48 / depth;
      return [relative.dot(right) * scale, -relative.dot(up) * scale] as [number, number];
    };
    const ground = [
      new THREE.Vector3(-2.2, 0, -2.2),
      new THREE.Vector3(2.2, 0, -2.2),
      new THREE.Vector3(2.2, 0, 2.2),
      new THREE.Vector3(-2.2, 0, 2.2),
    ].map(project);
    const projected = corners.map(project);
    return { ground, projected, isBack };
  }, [preset.rotation]);

  const points = (values: [number, number][]) =>
    values.map(([x, y]) => `${(x + 24).toFixed(2)},${(y + 25).toFixed(2)}`).join(' ');
  return (
    <svg className="preset-diagram" viewBox="0 0 48 48" aria-hidden="true">
      <polygon className="preset-ground" points={points(scene.ground)} />
      <line className="preset-ground-axis" x1="24" y1="25" x2="40" y2="25" />
      <line className="preset-ground-axis" x1="24" y1="25" x2="24" y2="40" />
      <polygon className={`preset-card-face ${scene.isBack ? 'is-back' : ''}`} points={points(scene.projected)} />
      <polyline className="preset-card-outline" points={`${points(scene.projected)} ${points([scene.projected[0]])}`} />
    </svg>
  );
};

const LAUNCH_PRESET_ORDER: LaunchPreset[] = [
  'short-edge',
  'long-edge-quarter',
  'card-back-half',
];

const LaunchPresetIcon = ({ preset }: { preset: LaunchPreset }) => (
  <svg className="launch-preset-icon" viewBox="0 0 56 38" aria-hidden="true">
    <path className="launch-card-shape" d="M13 6.5h30v25H13z" />
    {preset === 'short-edge' && (
      <>
        <circle className="launch-contact-dot" cx="28" cy="31.5" r="2.2" />
        <path className="launch-axis-arrow" d="M28 29V11m0 0-4 5m4-5 4 5" />
      </>
    )}
    {preset === 'long-edge-quarter' && (
      <>
        <circle className="launch-contact-dot" cx="13" cy="13" r="2.2" />
        <path className="launch-axis-arrow" d="M15 13h22m0 0-5-4m5 4-5 4" />
        <path className="launch-spin-mark" d="M20 24c3 4 13 5 17-1m0 0-1 5m1-5-5 1" />
      </>
    )}
    {preset === 'card-back-half' && (
      <>
        <path className="launch-card-back" d="M16 9.5h24v19H16z" />
        <path className="launch-card-divider" d="M16 19h24" />
        <circle className="launch-contact-dot" cx="28" cy="14.2" r="2.2" />
        <path className="launch-lift-arrow" d="M29 13 42 5m0 0-6 .3M42 5l-2 5" />
      </>
    )}
  </svg>
);

const UIOverlay: React.FC<UIOverlayProps> = ({
  presets,
  currentPresetId,
  setPresetId,
  interactionMode,
  setInteractionMode,
  pointerMode,
  setPointerMode,
  launchPreset,
  setLaunchPreset,
  isFreezeMode,
  setIsFreezeMode,
  onClear,
  onSave,
  onLoad,
  onOpenBlueprint,
  blueprintDrawer,
  blueprintGuide,
  blueprintProgress,
  onRotateBlueprint,
  onRelocateBlueprint,
  onToggleBlueprint,
  onStopBlueprint,
  onRestoreBlueprintStep,
  onSetBlueprintAssistance,
  blueprintRecording,
  onFinishBlueprintRecording,
  onCancelBlueprintRecording,
  cardCount,
  lang,
  onOpenSettings,
  onBackToMenu,
  gameMode,
  challengePhase,
  maxCards,
  minCards,
  levelIndex,
  levelCount,
  levelName,
  levelDescription,
  testType,
  requiresBlueprintMatch,
  targetHeight,
  liveHeight,
  countdown,
  testTimeRemaining,
  score,
  stars,
  onStartTest,
  onAssistPlacement, onRestoreAttempt, finalHeight,
  onRetryChallenge,
  onUndo,
  onRedo,
  onNextChallenge,
  interactionEnabled,
  tutorialEntry,
  tutorialCue,
  tutorialCueIndex,
  tutorialCueCount,
  tutorialHint,
  tutorialFeedbackActive,
  tutorialWorldScreenPoint,
  tutorialAvailable,
  tutorialSkippable,
  onDismissTutorialEntry,
  onAdvanceTutorialCue,
  onSkipTutorial,
  onRestartTutorial,
}) => {
  const t = translations[lang];
  const { formatBinding } = useInput();
  const [tutorialTargetRect, setTutorialTargetRect] = useState<DOMRect | null>(null);
  const [showControlCoach, setShowControlCoach] = useState(
    () => localStorage.getItem('hoc_control_coach_seen_v1') !== '1',
  );
  useEffect(() => {
    const resetCoach = () => setShowControlCoach(true);
    window.addEventListener('reset-control-coach', resetCoach);
    return () => window.removeEventListener('reset-control-coach', resetCoach);
  }, []);
  const tutorialTargetKey = useMemo(() => {
    if (!tutorialCue) return null;
    const target = tutorialCue.target;
    if (target.type === 'preset') return `preset:${target.presetId}`;
    if (target.type === 'tool') return `tool:${target.tool}`;
    if (target.type === 'control') return `control:${target.control}`;
    if (target.type === 'blueprint-step') return 'blueprint-step';
    return null;
  }, [tutorialCue]);
  useEffect(() => {
    if (!tutorialTargetKey) {
      setTutorialTargetRect(null);
      return;
    }
    const update = () => {
      const escaped = typeof CSS !== 'undefined' && CSS.escape
        ? CSS.escape(tutorialTargetKey)
        : tutorialTargetKey.replace(/"/g, '\\"');
      const element = document.querySelector<HTMLElement>(`[data-tutorial-target="${escaped}"]`);
      setTutorialTargetRect(element?.getBoundingClientRect() ?? null);
    };
    update();
    const timer = window.setInterval(update, 120);
    window.addEventListener('resize', update);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('resize', update);
    };
  }, [tutorialTargetKey]);
  const labels = useControlLabels(lang);
  const blueprintSteps = blueprintGuide
    ? [...blueprintGuide.blueprint.steps].sort((left, right) => left.order - right.order)
    : [];
  const activeBlueprintStep = blueprintGuide
    ? blueprintSteps[blueprintGuide.currentStepIndex]
    : null;

  const uiScale = Number.parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue('--ui-scale'),
  ) || 1;
  const preferWorldTarget = tutorialCue?.target.type === 'world' || tutorialCue?.target.type === 'blueprint-step';
  const worldGuideSource = tutorialWorldScreenPoint
    ? {
        x: tutorialWorldScreenPoint.x / uiScale,
        y: tutorialWorldScreenPoint.y / uiScale,
        width: 42,
        height: 42,
        visible: tutorialWorldScreenPoint.visible,
      }
    : null;
  const domGuideSource = tutorialTargetRect
    ? {
        x: (tutorialTargetRect.left + tutorialTargetRect.width / 2) / uiScale,
        y: (tutorialTargetRect.top + tutorialTargetRect.height / 2) / uiScale,
        width: tutorialTargetRect.width / uiScale,
        height: tutorialTargetRect.height / uiScale,
        visible: true,
      }
    : null;
  const guideSource = preferWorldTarget
    ? worldGuideSource ?? domGuideSource
    : domGuideSource ?? worldGuideSource;
  const guidePoint = guideSource ? {
    ...guideSource,
    x: Math.max(28, Math.min(window.innerWidth / uiScale - 28, guideSource.x)),
    y: Math.max(28, Math.min(window.innerHeight / uiScale - 28, guideSource.y)),
  } : null;
  const activeHighlight = tutorialHint?.highlight ?? tutorialCue?.highlight ?? 'pulse';
  const hintText = tutorialHint?.text[lang] || tutorialHint?.text.zh || '';
  const tutorialKindLabel = tutorialCue ? ({
    message: lang === 'zh' ? '操作提示' : 'GUIDANCE',
    preset: lang === 'zh' ? '选择预设' : 'SELECT PRESET',
    tool: lang === 'zh' ? '选择工具' : 'SELECT TOOL',
    input: lang === 'zh' ? '按键练习' : 'INPUT PRACTICE',
    'card-place': lang === 'zh' ? '放置卡牌' : 'PLACE CARDS',
    'blueprint-step': lang === 'zh' ? '搭建目标' : 'BUILD TARGET',
    height: lang === 'zh' ? '高度目标' : 'HEIGHT TARGET',
    'test-start': lang === 'zh' ? '开始测试' : 'START TEST',
    'test-success': lang === 'zh' ? '测试通过' : 'TEST PASSED',
    'test-failure': lang === 'zh' ? '失败提示' : 'TEST FAILED',
  } as const)[tutorialCue.kind] : '';

  return (
    <div className="game-ui ui-scale-surface">
      <header className="game-topbar">
        <div className="game-brand">
          <span className="brand-pip" />
          <strong>{labels.project}</strong>
        </div>
        <div className="game-context">
          <span className="mode-chip">{gameMode === GameMode.CHALLENGE ? labels.challenge : labels.free}</span>
          <span className="context-divider" />
          <strong>{gameMode === GameMode.CHALLENGE ? levelName : labels.free}</strong>
          <span className="card-counter">{labels.cards} <b>{cardCount}</b>{gameMode === GameMode.CHALLENGE ? ` / ${maxCards}` : ''}</span>
        </div>
        <nav className="top-actions">
          <button className="blueprint-action" onClick={onOpenBlueprint}>{labels.blueprint}</button>
          <button onClick={onSave}>{t.save}</button>
          <button onClick={onLoad}>{t.load}</button>
          <button onClick={onClear} className="danger-text">{labels.clear}</button>
          <button onClick={onOpenSettings}>{labels.settings}</button>
          {tutorialAvailable && (
            <button onClick={onRestartTutorial} title={lang === 'zh' ? '重新播放教学' : 'Replay tutorial'} aria-label={lang === 'zh' ? '重新播放教学' : 'Replay tutorial'}>↻</button>
          )}
          <button onClick={onBackToMenu}>{labels.menu}</button>
        </nav>
      </header>

      {tutorialEntry && (
        <section className="tutorial-entry-layer">
          <div className="tutorial-entry-card">
            <span className="panel-kicker">{lang === 'zh' ? '教学关卡' : 'TUTORIAL'}</span>
            <h2>{tutorialEntry.title || levelName}</h2>
            {tutorialEntry.subtitle && <p>{tutorialEntry.subtitle}</p>}
            <button className="primary-button" onClick={onDismissTutorialEntry}>
              {lang === 'zh' ? '开始' : 'Begin'}
            </button>
            {tutorialSkippable && <button className="text-button" onClick={onSkipTutorial}>
              {lang === 'zh' ? '跳过教学' : 'Skip tutorial'}
            </button>}
          </div>
        </section>
      )}

      {tutorialCue && (
        <section className={`tutorial-cue tutorial-cue-${tutorialCue.kind}`}>
          <span className="tutorial-cue-progress">
            {tutorialCueIndex + 1} / {tutorialCueCount}
          </span>
          <div>
            <span className="panel-kicker">
              {tutorialKindLabel}
            </span>
            <strong>{hintText || tutorialCue.text[lang] || tutorialCue.text.zh}</strong>
          </div>
          {tutorialCue.kind === 'input' && tutorialCue.inputAction && (
            <kbd>{formatBinding(tutorialCue.inputAction as InputAction)}</kbd>
          )}
          {tutorialCue.kind === 'message' && (
            <button className="primary-button" onClick={onAdvanceTutorialCue}>
              {lang === 'zh' ? '知道了' : 'Continue'}
            </button>
          )}
          {tutorialSkippable && <button className="tutorial-skip" onClick={onSkipTutorial}>
            {lang === 'zh' ? '跳过' : 'Skip'}
          </button>}
        </section>
      )}

      {tutorialCue && guidePoint && (
        <div
          className={`tutorial-target-guide is-${activeHighlight} ${tutorialFeedbackActive ? 'is-complete' : ''} ${guideSource?.visible ? '' : 'is-offscreen'}`}
          style={{
            left: guidePoint.x,
            top: guidePoint.y,
            width: Math.max(42, guidePoint.width + 18),
            height: Math.max(42, guidePoint.height + 18),
          }}
          aria-hidden="true"
        >
          <i />
          {(activeHighlight === 'arrow' || !guideSource?.visible) && <b>➤</b>}
        </div>
      )}

      {showControlCoach && interactionEnabled && !tutorialEntry && !tutorialCue && (
        <section className="control-coach">
          <div>
            <span className="panel-kicker">{lang === 'zh' ? '新的操作方式' : 'NEW CONTROLS'}</span>
            <strong>{lang === 'zh' ? '左手调整纸牌，鼠标控制镜头' : 'Left hand adjusts cards; mouse controls the camera'}</strong>
          </div>
          <p>
            <kbd>W S A D Q E</kbd>{lang === 'zh' ? ' 调整姿态' : ' adjust pose'}
            <kbd>{formatBinding('card.lockHeight')}</kbd>{lang === 'zh' ? ' 锁定高度' : ' lock height'}
            <kbd>{formatBinding('preset.radial')}</kbd>{lang === 'zh' ? ' 姿态轮盘' : ' preset wheel'}
          </p>
          <button
            onClick={() => {
              localStorage.setItem('hoc_control_coach_seen_v1', '1');
              setShowControlCoach(false);
            }}
          >
            {lang === 'zh' ? '知道了' : 'Got it'}
          </button>
        </section>
      )}

      {blueprintRecording && (
        <section className="blueprint-recording-bar">
          <span className="record-dot" />
          <div>
            <strong>{lang === 'zh' ? '正在录制蓝图搭建' : 'Recording blueprint build'}</strong>
            <small>
              {blueprintRecording.recordedCardIds.length}
              {lang === 'zh'
                ? ' 张新牌已记录；步骤和推荐预设将自动生成'
                : ' new cards recorded; steps and recommended presets will be generated automatically'}
            </small>
          </div>
          <button onClick={onCancelBlueprintRecording}>{lang === 'zh' ? '取消' : 'Cancel'}</button>
          <button className="primary-button" onClick={onFinishBlueprintRecording}>{lang === 'zh' ? '完成录制' : 'Finish'}</button>
        </section>
      )}

      <BuildControls blueprintDrawer={blueprintDrawer} {...{presets, currentPresetId, setPresetId, interactionMode, setInteractionMode,
        pointerMode, setPointerMode, launchPreset, setLaunchPreset, isFreezeMode, setIsFreezeMode,
        interactionEnabled, lang, tutorialCue, gameMode, onUndo, onRedo}} />

      {gameMode === GameMode.CHALLENGE && (
        <ChallengeHUD
          lang={lang}
          phase={challengePhase}
          cardCount={cardCount}
          maxCards={maxCards}
          minCards={minCards}
          levelIndex={levelIndex}
          levelCount={levelCount}
          levelName={levelName}
          levelDescription={levelDescription}
          testType={testType}
          blueprintRequired={requiresBlueprintMatch}
          blueprintComplete={blueprintProgress.complete}
          liveHeight={liveHeight}
          targetHeight={targetHeight}
          countdown={countdown}
          testTimeRemaining={testTimeRemaining}
          score={score}
          stars={stars}
          onStartTest={onStartTest}
          onAssistPlacement={onAssistPlacement}
          onRestoreAttempt={onRestoreAttempt} finalHeight={finalHeight}
          onRetry={onRetryChallenge}
          onUndo={onUndo}
          onNext={onNextChallenge}
          hasNext={levelIndex < levelCount - 1}
        />
      )}

      {blueprintGuide && (
        <aside className={`blueprint-guide-panel ${gameMode === GameMode.CHALLENGE ? 'with-challenge' : ''}`} data-tutorial-target="blueprint-step">
          <div className="panel-heading">
            <div>
              <span className="panel-kicker">{labels.blueprintGuide}</span>
              <strong>{blueprintGuide.blueprint.name}</strong>
            </div>
            <button
              className="panel-toggle"
              onClick={onToggleBlueprint}
              aria-label={blueprintGuide.visible
                ? (lang === 'zh' ? '隐藏投影' : 'Hide projection')
                : (lang === 'zh' ? '显示投影' : 'Show projection')}
            >
              {blueprintGuide.visible ? '−' : '+'}
            </button>
          </div>

          {activeBlueprintStep && (
            <div className="blueprint-step-copy">
              <span>
                {lang === 'zh' ? '步骤' : 'Step'} {blueprintGuide.currentStepIndex + 1} / {blueprintSteps.length}
              </span>
              <strong>{activeBlueprintStep.title}</strong>
              {activeBlueprintStep.description && <p>{activeBlueprintStep.description}</p>}
              {activeBlueprintStep.recommendedPresetId && (
                <small>
                  {lang === 'zh' ? '推荐预设：' : 'Recommended preset: '}
                  {t[presets.find(preset => preset.id === activeBlueprintStep.recommendedPresetId)?.name as keyof typeof t]
                    || presets.find(preset => preset.id === activeBlueprintStep.recommendedPresetId)?.name
                    || activeBlueprintStep.recommendedPresetId}
                </small>
              )}
            </div>
          )}

          <div className="blueprint-assistance" aria-label={lang === 'zh' ? '辅助强度' : 'Assistance level'}>
            {([
              ['full', lang === 'zh' ? '完整' : 'Full'],
              ['step', lang === 'zh' ? '当前步' : 'Step'],
              ['minimal', lang === 'zh' ? '关键牌' : 'Minimal'],
            ] as const).map(([value, label]) => (
              <button
                key={value}
                className={blueprintGuide.assistance === value ? 'is-active' : ''}
                onClick={() => onSetBlueprintAssistance(value)}
              >
                {label}
              </button>
            ))}
          </div>

          {blueprintGuide.placing ? (
            <div className="blueprint-placement-callout">
              <span className="blueprint-anchor-symbol">⌖</span>
              <div>
                <strong>{lang === 'zh' ? '选择蓝图原点' : 'Choose blueprint origin'}</strong>
                <p>{lang === 'zh' ? '移动鼠标预览，点击地面确定位置' : 'Move to preview, then click the floor to place'}</p>
              </div>
            </div>
          ) : blueprintProgress.complete ? (
            <div className="blueprint-complete">
              <span>✓</span>
              <div>
                <strong>{lang === 'zh' ? '结构搭建完成' : 'Structure complete'}</strong>
                <p>{lang === 'zh' ? '所有卡牌均已匹配蓝图目标' : 'Every card matches its blueprint target'}</p>
              </div>
            </div>
          ) : (
            <>
              <div className="blueprint-progress-summary">
                <strong>{blueprintProgress.matched}<small> / {blueprintProgress.total}</small></strong>
                <div>
                  <span>{lang === 'zh' ? '已准确放置' : 'Cards matched'}</span>
                  <p>
                    {blueprintProgress.near > 0
                      ? (lang === 'zh' ? `${blueprintProgress.near} 张接近目标，请继续微调` : `${blueprintProgress.near} near target`)
                      : (lang === 'zh' ? '蓝色为当前目标牌' : 'Blue marks the current target')}
                  </p>
                </div>
              </div>
              <div className="progress-track blueprint-progress-track">
                <i style={{ width: `${blueprintProgress.total > 0 ? blueprintProgress.matched / blueprintProgress.total * 100 : 0}%` }} />
              </div>
            </>
          )}

          <div className="blueprint-guide-meta">
            <span>
              {lang === 'zh' ? '方向' : 'Rotation'}
              <b>{((Math.round(blueprintGuide.yaw * 180 / Math.PI) % 360) + 360) % 360}°</b>
            </span>
            <span>
              {lang === 'zh' ? '规格' : 'Size'}
              <b>{blueprintGuide.blueprint.cardSize === 'BRIDGE' ? (lang === 'zh' ? '桥牌' : 'Bridge') : (lang === 'zh' ? '扑克' : 'Poker')}</b>
            </span>
          </div>

          {!blueprintGuide.placing && !blueprintProgress.complete && (
            <div className={`blueprint-feedback is-${blueprintProgress.feedback}`}>
              <span>
                {lang === 'zh'
                  ? ({
                      correct: '本步骤已匹配',
                      missing: '请放置蓝色高亮的目标牌',
                      position: '位置接近，请向目标轮廓微调',
                      height: '高度不正确，请调整放置层级',
                      rotation: '位置正确，请继续调整旋转角度',
                      groundedEdge: '接地边不正确，请切换长边或短边接地',
                    } as const)[blueprintProgress.feedback]
                  : ({
                      correct: 'Step matched',
                      missing: 'Place the blue highlighted target card',
                      position: 'Close: adjust the card toward the target',
                      height: 'Height is outside the target tolerance',
                      rotation: 'Position is good; adjust rotation',
                      groundedEdge: 'Wrong grounded edge; switch long or short edge',
                    } as const)[blueprintProgress.feedback]}
              </span>
              <button onClick={onRestoreBlueprintStep}>
                {lang === 'zh' ? '恢复本步骤' : 'Restore step'}
              </button>
            </div>
          )}

          <div className="blueprint-guide-actions">
            <button onClick={() => onRotateBlueprint(-1)}>↶ <span>{lang === 'zh' ? '左转 90°' : 'Left 90°'}</span></button>
            <button onClick={() => onRotateBlueprint(1)}>↷ <span>{lang === 'zh' ? '右转 90°' : 'Right 90°'}</span></button>
            <button onClick={onRelocateBlueprint}>⌖ <span>{lang === 'zh' ? '重新定位' : 'Relocate'}</span></button>
            <button className="danger-text" onClick={onStopBlueprint}>× <span>{lang === 'zh' ? '结束蓝图' : 'Stop'}</span></button>
          </div>
          {blueprintGuide.placing && (
            <p className="blueprint-rotate-hint">
              <kbd>{formatBinding('card.yawLeft')} / {formatBinding('card.yawRight')}</kbd>
              <span>{lang === 'zh' ? '旋转' : 'Rotate'}</span>
              <kbd>{formatBinding('preset.previous')} / {formatBinding('preset.next')}</kbd>
              <span>{lang === 'zh' ? '微调' : 'Fine'}</span>
              <kbd>{formatBinding('card.resetRotation')}</kbd>
              <span>{lang === 'zh' ? '回正' : 'Reset'}</span>
            </p>
          )}
        </aside>
      )}

    </div>
  );
};

const PresetWheel = ({
  presets,
  currentPresetId,
  setPresetId,
  interactionEnabled,
  lang,
}: {
  presets: RotationPreset[];
  currentPresetId: string;
  setPresetId: (id: string) => void;
  interactionEnabled: boolean;
  lang: 'en' | 'zh';
}) => {
  const t = translations[lang];
  const { formatBinding } = useInput();
  const toUiPoint = (clientX: number, clientY: number) => {
    const uiScale = Number.parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue('--ui-scale'),
    ) || 1;
    return { x: clientX / uiScale, y: clientY / uiScale };
  };
  const pointerRef = useRef(toUiPoint(window.innerWidth / 2, window.innerHeight / 2));
  const [center, setCenter] = useState(pointerRef.current);
  const [isOpen, setIsOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);

  useEffect(() => {
    const trackPointer = (event: PointerEvent) => {
      const pointer = toUiPoint(event.clientX, event.clientY);
      pointerRef.current = pointer;
      if (!isOpen || presets.length === 0) return;
      const dx = pointer.x - center.x;
      const dy = pointer.y - center.y;
      if (Math.hypot(dx, dy) < 30) {
        const current = presets.findIndex(preset => preset.id === currentPresetId);
        setSelectedIndex(Math.max(0, current));
        return;
      }
      const angle = Math.atan2(dy, dx) + Math.PI / 2;
      const normalized = (angle + Math.PI * 2) % (Math.PI * 2);
      setSelectedIndex(Math.round(normalized / (Math.PI * 2 / presets.length)) % presets.length);
    };
    window.addEventListener('pointermove', trackPointer);
    return () => window.removeEventListener('pointermove', trackPointer);
  }, [center, currentPresetId, isOpen, presets]);

  useInputAction('preset.radial', event => {
    if (!interactionEnabled || presets.length === 0) return;
    if (event.phase === 'down') {
      const current = Math.max(0, presets.findIndex(preset => preset.id === currentPresetId));
      setSelectedIndex(current);
      setCenter(pointerRef.current);
      setIsOpen(true);
      return;
    }
    if (isOpen) {
      setPresetId(presets[selectedIndex]?.id ?? currentPresetId);
      setIsOpen(false);
    }
  });

  if (!isOpen) return null;

  const radius = Math.min(190, Math.max(132, presets.length * 10));
  return (
    <div className="preset-wheel-layer">
      <div className="preset-wheel" style={{ left: center.x, top: center.y }}>
        <div className="preset-wheel-center">
          <kbd>{formatBinding('preset.radial')}</kbd>
          <strong>{t[presets[selectedIndex]?.name as keyof typeof t] || presets[selectedIndex]?.name}</strong>
          <span>{lang === 'zh' ? '松开应用' : 'Release to apply'}</span>
        </div>
        {presets.map((preset, index) => {
          const angle = (Math.PI * 2 * index) / presets.length - Math.PI / 2;
          return (
            <button
              key={preset.id}
              className={index === selectedIndex ? 'is-selected' : ''}
              style={{
                transform: `translate(${Math.cos(angle) * radius}px, ${Math.sin(angle) * radius}px) translate(-50%, -50%)`,
              }}
              onPointerEnter={() => setSelectedIndex(index)}
              onClick={() => {
                setPresetId(preset.id);
                setIsOpen(false);
              }}
            >
              <PresetDiagram preset={preset} />
              <small>{t[preset.name as keyof typeof t] || preset.name}</small>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default UIOverlay;

function useControlLabels(lang: UIOverlayProps['lang']) {
  const { formatBinding } = useInput();
  const labels = lang === 'zh'
    ? {
        project: '纸牌建筑师',
        challenge: '挑战',
        free: '自由搭建',
        quick: '快捷放置',
        precision: '精确放置',
        presetTitle: '放置预设',
        collapse: '收起',
        expand: '展开预设',
        flat: '平放',
        upright: '竖直',
        tilt: '倾斜 10°',
        custom: '自定义',
        place: '放置',
        push: '推拨',
        remove: '删除',
        launch: '弹射',
        physics: '物理',
        frozen: '已锁定',
        active: '运行中',
        settings: '设置',
        menu: '主菜单',
        clear: '清空',
        cards: '牌数',
        holdHeight: `按住 ${formatBinding('card.lockHeight')} 锁定高度`,
        precisionHint: `${formatBinding('precision.translate')} 移动 · ${formatBinding('precision.rotate')} 旋转 · ${formatBinding('action.confirm')} 放置`,
        controls: '当前操作',
        camera: '右键旋转镜头 · 中键平移 · 滚轮缩放',
        blueprint: '蓝图',
        blueprintGuide: '蓝图搭建',
      }
    : {
        project: 'CARD ARCHITECT',
        challenge: 'Challenge',
        free: 'Free build',
        quick: 'Quick',
        precision: 'Precision',
        presetTitle: 'PLACEMENT PRESETS',
        collapse: 'Collapse',
        expand: 'Open presets',
        flat: 'Flat',
        upright: 'Upright',
        tilt: 'Tilt 10°',
        custom: 'Custom',
        place: 'Place',
        push: 'Push',
        remove: 'Delete',
        launch: 'Launch',
        physics: 'Physics',
        frozen: 'Locked',
        active: 'Active',
        settings: 'Settings',
        menu: 'Menu',
        clear: 'Clear',
        cards: 'Cards',
        holdHeight: `Hold ${formatBinding('card.lockHeight')} to lock height`,
        precisionHint: `${formatBinding('precision.translate')} translate · ${formatBinding('precision.rotate')} rotate · ${formatBinding('action.confirm')} place`,
        controls: 'CURRENT CONTROLS',
        camera: 'Right drag orbit · Middle drag pan · Wheel zoom',
        blueprint: 'Blueprint',
        blueprintGuide: 'BLUEPRINT BUILD',
      };

  return labels;
}

type BuildControlsProps = Pick<UIOverlayProps,
  'blueprintDrawer' | 'presets' | 'currentPresetId' | 'setPresetId' | 'interactionMode' | 'setInteractionMode' |
  'pointerMode' | 'setPointerMode' | 'launchPreset' | 'setLaunchPreset' | 'isFreezeMode' |
  'setIsFreezeMode' | 'interactionEnabled' | 'lang' | 'onUndo' | 'onRedo'
> & {
  tutorialCue?: UIOverlayProps['tutorialCue'];
  gameMode?: GameMode;
  battlePhase?: 'build' | 'engineer' | 'fire';
};

export function BuildControls({
  presets, currentPresetId, setPresetId, interactionMode, setInteractionMode,
  pointerMode, setPointerMode, launchPreset, setLaunchPreset, isFreezeMode, setIsFreezeMode,
  interactionEnabled, lang, tutorialCue, gameMode, onUndo, onRedo, battlePhase, blueprintDrawer,
}: BuildControlsProps) {
  const browsing = blueprintDrawer?.open;
  const firing = battlePhase === 'fire';
  const building = battlePhase === 'build';
  const t = translations[lang];
  const labels = useControlLabels(lang);
  const { formatBinding, profile } = useInput();
  const [presetOpen, setPresetOpen] = useState(true);
  useEffect(() => {
    if (tutorialCue?.target.type === 'preset') {
      setPresetOpen(true);
      setInteractionMode(InteractionMode.QUICK);
    } else if (tutorialCue?.target.type === 'control' && tutorialCue.target.control === 'height-lock') {
      setPresetOpen(true);
    }
  }, [setInteractionMode, tutorialCue]);
  const groupedPresets = useMemo(() => {
    const groups: Record<PresetGroup, RotationPreset[]> = { flat: [], upright: [], tilt: [], custom: [] };
    presets.forEach(preset => groups[getPresetGroup(preset)].push(preset));
    return groups;
  }, [presets]);
  const cycleLaunchPreset = (direction: -1 | 1) => {
    const currentIndex = LAUNCH_PRESET_ORDER.indexOf(launchPreset);
    const nextIndex = (currentIndex + direction + LAUNCH_PRESET_ORDER.length)
      % LAUNCH_PRESET_ORDER.length;
    setLaunchPreset(LAUNCH_PRESET_ORDER[nextIndex]);
  };
  useInputAction('launch.presetPrevious', event => {
    if (event.phase === 'down' && pointerMode === PointerMode.LAUNCH && interactionEnabled) {
      cycleLaunchPreset(-1);
    }
  });
  useInputAction('launch.presetNext', event => {
    if (event.phase === 'down' && pointerMode === PointerMode.LAUNCH && interactionEnabled) {
      cycleLaunchPreset(1);
    }
  });

  return (
    <>
      {pointerMode !== PointerMode.DELETE && pointerMode !== PointerMode.LAUNCH && (
        <aside className={`preset-drawer ${presetOpen ? '' : 'is-collapsed'}`}>
          <div className="panel-heading">
            {blueprintDrawer && presetOpen ? (
              <div className="build-tabs">
                <button aria-pressed={!browsing} onClick={() => blueprintDrawer.toggle(false)}>{lang === 'zh' ? '单牌姿态' : 'Cards'}</button>
                <button aria-pressed={browsing} onClick={() => blueprintDrawer.toggle(true)}>{lang === 'zh' ? '蓝图建筑' : 'Blueprints'}</button>
              </div>
            ) : browsing ? <strong>{labels.blueprint}</strong> : <div>
              <span className="panel-kicker">{labels.presetTitle}</span>
              <strong>{t[presets.find(p => p.id === currentPresetId)?.name as keyof typeof t] || presets.find(p => p.id === currentPresetId)?.name}</strong>
            </div>}
            <button
              className="panel-toggle"
              onClick={() => setPresetOpen(value => !value)}
              aria-label={presetOpen ? labels.collapse : labels.expand}
            >
              {presetOpen ? '−' : '+'}
            </button>
          </div>

          {presetOpen && browsing && blueprintDrawer.content}
          {presetOpen && !browsing && interactionMode === InteractionMode.QUICK && (
            <div className="preset-scroll">
              {(Object.keys(groupedPresets) as PresetGroup[]).map(group => groupedPresets[group].length > 0 && (
                <section className="preset-group" key={group}>
                  <h3>{labels[group]}</h3>
                  <div className="preset-grid">
                    {groupedPresets[group].map(preset => (
                      <button
                        key={preset.id}
                        className={`preset-item ${currentPresetId === preset.id ? 'is-selected' : ''} ${tutorialCue?.kind === 'preset' && tutorialCue.presetId === preset.id ? 'is-tutorial-target' : ''}`}
                        data-tutorial-target={`preset:${preset.id}`}
                        onClick={() => setPresetId(preset.id)}
                        disabled={!interactionEnabled}
                        title={t[preset.name as keyof typeof t] || preset.name}
                      >
                        <PresetDiagram preset={preset} />
                        <span className="preset-name">{t[preset.name as keyof typeof t] || preset.name}</span>
                        {profile === 'legacy' && preset.shortcut && <kbd>{preset.shortcut}</kbd>}
                        {tutorialCue?.kind === 'preset' && tutorialCue.presetId === preset.id && (
                          <i className="tutorial-preset-arrow" aria-hidden="true">←</i>
                        )}
                      </button>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}

          {presetOpen && !browsing && interactionMode === InteractionMode.PRECISION && (
            <div className="precision-panel">
              <PresetDiagram preset={presets.find(preset => preset.id === currentPresetId) ?? presets[0]} />
              <strong>{labels.precision}</strong>
              <p>{labels.precisionHint}</p>
              <button
                className="primary-button"
                onClick={() => window.dispatchEvent(new CustomEvent('trigger-precision-place'))}
              >
                {t.placeCard}
              </button>
            </div>
          )}

          {presetOpen && !browsing && <div className="height-hint" data-tutorial-target="control:height-lock"><kbd>{formatBinding('card.lockHeight')}</kbd><span>{labels.holdHeight}</span></div>}
        </aside>
      )}

      <PresetWheel
        presets={presets}
        currentPresetId={currentPresetId}
        setPresetId={setPresetId}
        interactionEnabled={
          interactionEnabled && !browsing &&
          interactionMode === InteractionMode.QUICK &&
          pointerMode === PointerMode.PLACE
        }
        lang={lang}
      />

            {!firing && !browsing && <div className="placement-mode">
        <button
          className={interactionMode === InteractionMode.QUICK ? 'is-active' : ''}
          onClick={() => setInteractionMode(InteractionMode.QUICK)}
          disabled={!interactionEnabled}
        >{labels.quick}<kbd>{formatBinding('mode.togglePrecision')}</kbd></button>
        <button
          className={interactionMode === InteractionMode.PRECISION ? 'is-active' : ''}
          onClick={() => setInteractionMode(InteractionMode.PRECISION)}
          disabled={!interactionEnabled}
        >{labels.precision}</button>
      </div>}

      {pointerMode === PointerMode.LAUNCH && (
        <div className={`launch-mode-callout ${isFreezeMode ? 'is-blocked' : ''}`}>
          <div className="launch-mode-heading">
            <strong>{lang === 'zh' ? '弹射模式' : 'LAUNCH MODE'}</strong>
            <span>
              <kbd>{formatBinding('launch.presetPrevious')}</kbd>
              <kbd>{formatBinding('launch.presetNext')}</kbd>
            </span>
          </div>
          <div className="launch-preset-selector" role="radiogroup" aria-label={lang === 'zh' ? '弹射方式' : 'Launch preset'}>
            {LAUNCH_PRESET_ORDER.map(preset => {
              const title = ({
                'short-edge': lang === 'zh' ? '短边弹射' : 'Short edge',
                'long-edge-quarter': lang === 'zh' ? '长边四分点' : 'Long edge quarter',
                'card-back-half': lang === 'zh' ? '卡背半区' : 'Card back half',
              } as const)[preset];
              return (
                <button
                  key={preset}
                  type="button"
                  role="radio"
                  aria-checked={launchPreset === preset}
                  aria-label={title}
                  title={title}
                  className={launchPreset === preset ? 'is-active' : ''}
                  onClick={() => setLaunchPreset(preset)}
                  disabled={!interactionEnabled}
                >
                  <LaunchPresetIcon preset={preset} />
                </button>
              );
            })}
          </div>
          <span className="launch-mode-hint">
            {isFreezeMode
              ? (lang === 'zh' ? '物理已锁定，请先开启物理' : 'Physics is locked. Enable physics first.')
              : (lang === 'zh'
                  ? '按住卡牌蓄力，松开发射'
                  : 'Hold to charge, release to launch')}
          </span>
        </div>
      )}

      <div className="tool-dock">
        <button data-tutorial-target="tool:PLACE" className={pointerMode === PointerMode.PLACE ? 'is-active' : ''} onClick={() => setPointerMode(PointerMode.PLACE)} disabled={!interactionEnabled || firing}>
          <span className="tool-symbol">+</span><strong>{labels.place}</strong><kbd>{formatBinding('tool.place')}</kbd>
        </button>
        <button data-tutorial-target="tool:PUSH" className={pointerMode === PointerMode.PUSH ? 'is-active' : ''} onClick={() => setPointerMode(PointerMode.PUSH)} disabled={!interactionEnabled || !!battlePhase}>
          <span className="tool-symbol push-symbol">↝</span><strong>{labels.push}</strong><kbd>{formatBinding('tool.push')}</kbd>
        </button>
        <button data-tutorial-target="tool:DELETE" className={pointerMode === PointerMode.DELETE ? 'is-danger' : ''} onClick={() => setPointerMode(PointerMode.DELETE)} disabled={!interactionEnabled || !!battlePhase && !building}>
          <span className="tool-symbol">×</span><strong>{labels.remove}</strong><kbd>{formatBinding('tool.delete')}</kbd>
        </button>
        <button
          data-tutorial-target="tool:LAUNCH"
          className={pointerMode === PointerMode.LAUNCH ? 'is-launch' : ''}
          onClick={() => setPointerMode(PointerMode.LAUNCH)}
          disabled={!interactionEnabled || (battlePhase ? !firing : gameMode !== GameMode.FREE)}
          title={!battlePhase && gameMode !== GameMode.FREE
            ? (lang === 'zh' ? '当前仅自由搭建可用' : 'Currently available in free build only')
            : undefined}
        >
          <span className="tool-symbol launch-symbol">➤</span>
          <strong>{labels.launch}</strong>
          <kbd>{formatBinding('tool.launch')}</kbd>
        </button>
        <span className="dock-divider" />
        <button data-tutorial-target="control:physics" className={isFreezeMode ? 'is-locked' : ''} onClick={() => setIsFreezeMode(!isFreezeMode)} disabled={!interactionEnabled || !!battlePhase && !building}>
          <span className="physics-indicator" />
          <strong>{labels.physics}</strong>
          <small>{isFreezeMode ? labels.frozen : labels.active}</small>
          <kbd>{formatBinding('physics.toggle')}</kbd>
        </button>
      </div>

      {!battlePhase && <div className="context-controls" aria-label={labels.controls}>
        <span>{labels.camera}</span>
        {pointerMode === PointerMode.LAUNCH ? (
          <>
            <kbd>{formatBinding('tool.launch')}</kbd><span>{lang === 'zh' ? '弹射工具' : 'Launch tool'}</span>
            <kbd>{formatBinding('launch.presetPrevious')} / {formatBinding('launch.presetNext')}</kbd>
            <span>{lang === 'zh' ? '切换方式' : 'Switch preset'}</span>
          </>
        ) : pointerMode === PointerMode.PLACE && interactionMode === InteractionMode.QUICK ? (
          <>
            <kbd>{formatBinding('preset.radial')}</kbd><span>{lang === 'zh' ? '姿态轮盘' : 'Preset wheel'}</span>
            <kbd>W S A D Q E</kbd><span>{lang === 'zh' ? '调整姿态' : 'Adjust pose'}</span>
            <kbd>{formatBinding('card.lockHeight')}</kbd><span>{lang === 'zh' ? '锁定高度' : 'Lock height'}</span>
            <kbd>{formatBinding('card.snap')}</kbd><span>{lang === 'zh' ? '按住吸附' : 'Hold to snap'}</span>
          </>
        ) : interactionMode === InteractionMode.PRECISION ? (
          <>
            <kbd>{formatBinding('precision.translate')}</kbd><span>{lang === 'zh' ? '移动轴' : 'Translate'}</span>
            <kbd>{formatBinding('precision.rotate')}</kbd><span>{lang === 'zh' ? '旋转轴' : 'Rotate'}</span>
            <kbd>{formatBinding('action.confirm')}</kbd><span>{lang === 'zh' ? '确认' : 'Confirm'}</span>
          </>
        ) : (
          <>
            <kbd>{formatBinding('history.undo')}</kbd><button data-tutorial-target="control:undo" onClick={onUndo}>{lang === 'zh' ? '撤销' : 'Undo'}</button>
            <kbd>{formatBinding('history.redo')}</kbd><button data-tutorial-target="control:redo" onClick={onRedo}>{lang === 'zh' ? '重做' : 'Redo'}</button>
          </>
        )}
      </div>}
    </>
  );
}
