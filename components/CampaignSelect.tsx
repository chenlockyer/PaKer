import React, { useLayoutEffect, useRef } from 'react';
import { Euler, Quaternion, Vector3 } from 'three';
import { Blueprint, CampaignDefinition, CampaignProgress } from '../types';
import { flattenCampaign, isCampaignEntryUnlocked, levelProgressKey } from '../services/campaignService';

interface Props {
  campaign: CampaignDefinition;
  progress: CampaignProgress;
  lang: 'zh' | 'en';
  onSelect: (entryId: string) => void;
  onClose: () => void;
}

const view = new Euler(0.36, -0.62, 0);
const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];

// A small, static projection of the actual blueprint, with no extra WebGL canvases.
const LevelPreview = React.memo(({ blueprint }: { blueprint: Blueprint }) => {
  const { width, height } = blueprint.cardDimensions;
  const { size } = blueprint.snapshot.bounds;
  const faces = blueprint.snapshot.cards.map(card => {
    const rotation = new Quaternion(...card.quaternion);
    const center = new Vector3(...card.position);
    center.y -= size[1] / 2;
    const points = corners.map(([x, z]) => {
      const point = new Vector3(x * width / 2, 0, z * height / 2)
        .applyQuaternion(rotation).add(center).applyEuler(view);
      return `${point.x},${-point.y}`;
    });
    const normal = new Vector3(0, 1, 0).applyQuaternion(rotation).applyEuler(view);
    const shade = normal.y * Math.sign(normal.z);
    return { id: card.id, points: points.join(' '), depth: center.applyEuler(view).z, shade };
  });
  const w = size[0] * Math.cos(view.y) - size[2] * Math.sin(view.y) + 0.2;
  const d = size[2] * Math.cos(view.y) - size[0] * Math.sin(view.y);
  const h = size[1] * Math.cos(view.x) + d * Math.sin(view.x) + 0.2;
  return (
    <svg aria-hidden="true" viewBox={`${-w / 2} ${-h / 2} ${w} ${h}`}>
      {faces.sort((a, b) => a.depth - b.depth).map(face => (
        <polygon key={face.id} points={face.points} vectorEffect="non-scaling-stroke"
          fill={face.shade > 0.8 ? 'var(--surface)' : face.shade > 0.3 ? 'var(--accent-soft)' : 'var(--line-strong)'} />
      ))}
    </svg>
  );
});

const CampaignSelect: React.FC<Props> = ({ campaign, progress, lang, onSelect, onClose }) => {
  const chapters = campaign.chapters.filter(chapter => chapter.enabled);
  const levels = flattenCampaign(campaign);
  const completed = levels.filter(({ entry }) => progress.results[levelProgressKey(entry.level)]).length;
  const next = levels.find(({ entry }) => !progress.results[levelProgressKey(entry.level)] &&
    isCampaignEntryUnlocked(campaign, progress, entry.id));
  const focusChapter = next?.chapter ?? levels.at(-1)?.chapter;
  const chapterRef = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    chapterRef.current?.scrollIntoView({ block: 'start' });
  }, [focusChapter?.id]);

  return (
    <div className="modal-layer campaign-select-layer ui-scale-surface" role="dialog" aria-modal="true">
      <section className="campaign-select-window">
        <header className="blueprint-header">
          <div>
            <span className="panel-kicker">{lang === 'zh' ? '开始挑战' : 'CHALLENGE'} · {completed} / {levels.length}</span>
            <h2>{campaign.name[lang]}</h2>
            <p>{campaign.description[lang]}</p>
          </div>
          <button className="close-button" aria-label={lang === 'zh' ? '关闭' : 'Close'} onClick={onClose}>×</button>
        </header>
        <div className="campaign-map">
          {chapters.map((chapter, chapterIndex) => {
            const entries = chapter.levels.filter(entry => entry.enabled);
            const count = entries.filter(entry => progress.results[levelProgressKey(entry.level)]).length;
            return (
              <article ref={chapter === focusChapter ? chapterRef : null} className="campaign-map-chapter" key={chapter.id}>
                <header>
                  <div><h3>{chapter.name[lang]}</h3><p>{chapter.description[lang]}</p></div>
                  <strong>{count} / {entries.length}</strong>
                </header>
                <div className="campaign-map-levels">
                  {entries.map((entry, levelIndex) => {
                    const unlocked = isCampaignEntryUnlocked(campaign, progress, entry.id);
                    const result = progress.results[levelProgressKey(entry.level)];
                    const mode = entry.level.requiresBlueprintMatch
                      ? (lang === 'zh' ? '蓝图搭建' : 'Blueprint')
                      : (lang === 'zh' ? '自由搭建' : 'Free build');
                    return (
                      <button key={entry.id} disabled={!unlocked} className={result ? 'is-complete' : ''}
                        onClick={() => onSelect(entry.id)}>
                        <span>{chapterIndex + 1}-{levelIndex + 1} · {mode}</span>
                        <strong>{entry.level.name[lang]}</strong>
                        <small>{result ? '★'.repeat(result.bestStars) : unlocked
                          ? (lang === 'zh' ? '开始挑战 →' : 'Start →')
                          : (lang === 'zh' ? '未解锁' : 'Locked')}</small>
                        <LevelPreview blueprint={entry.level.embeddedBlueprint} />
                      </button>
                    );
                  })}
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
};

export default CampaignSelect;
