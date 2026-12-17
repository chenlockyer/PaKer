import React from 'react';
import type { Blueprint, CardSize } from '../types';
import { BlueprintPreview } from './BlueprintStudio';

interface ShelfProps {
  lang: 'zh' | 'en';
  items: Blueprint[];
  selected?: Blueprint;
  requiredSize?: CardSize;
  remaining?: number;
  onPick: (item: Blueprint) => void;
  onManage: () => void;
}

const Thumbnail = React.memo(BlueprintPreview);

export default function BlueprintShelf({
  lang, items, selected, requiredSize, remaining, onPick, onManage,
}: ShelfProps) {
  const zh = lang === 'zh';
  return <>
    <div className="preset-scroll blueprint-shelf">
      {!items.length && <p>{zh ? '还没有蓝图。到工作台保存或导入一个建筑。' : 'Save or import a blueprint in the studio to get started.'}</p>}
      {items.map(item => {
        const count = item.snapshot.cards.length;
        const reason = !count ? (zh ? '空蓝图' : 'Empty')
          : requiredSize && item.cardSize !== requiredSize ? (zh ? '牌型不符' : 'Size mismatch')
          : remaining !== undefined && count > remaining ? (zh ? '牌数不足' : 'Over budget')
          : '';
        const cost = zh ? count + ' 张' : count + ' cards';
        return (
          <button key={item.id} disabled={!!reason} aria-pressed={selected === item}
            title={[item.name, cost, reason].filter(Boolean).join(' · ')}
            onClick={() => onPick(item)}>
            <Thumbnail snapshot={item.snapshot} cardDimensions={item.cardDimensions} compact />
            <strong>{item.name}</strong>
            <small>{reason || cost}</small>
          </button>
        );
      })}
    </div>
    <button className="shelf-manage" onClick={onManage}>
      {zh ? '打开蓝图工作台' : 'Open blueprint studio'} ↗
    </button>
  </>;
}
