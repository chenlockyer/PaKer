import React from 'react';
import type { Blueprint, CardSize } from '../types';
import { BlueprintPreview } from './BlueprintStudio';

interface ShelfProps {
  lang: 'zh' | 'en';
  items: Blueprint[];
  personalCount: number;
  selected?: Blueprint;
  requiredSize?: CardSize;
  remaining?: number;
  onPick: (item: Blueprint) => void;
  onManage: () => void;
}

const Thumbnail = React.memo(BlueprintPreview);

export default function BlueprintShelf({
  lang, items, personalCount, selected, requiredSize, remaining, onPick, onManage,
}: ShelfProps) {
  const zh = lang === 'zh';
  const [search, setSearch] = React.useState('');
  const query = search.trim().toLowerCase();
  const personal = items.slice(0, personalCount);
  const groups = [
    { title: zh ? '我的对战建筑' : 'My battle builds', items: personal.filter(item => item.category === 'battle') },
    { title: zh ? '我的其他蓝图' : 'My other blueprints', items: personal.filter(item => item.category !== 'battle') },
    { title: zh ? '官方蓝图' : 'Official blueprints', items: items.slice(personalCount) },
  ].map(group => ({ ...group, items: group.items.filter(item => item.name.toLowerCase().includes(query)) }));
  const placeholder = zh ? '搜索蓝图名称' : 'Search blueprints';
  return <>
    {!!items.length && <input type="search" className="shelf-search" placeholder={placeholder}
      aria-label={placeholder} value={search} onChange={event => setSearch(event.target.value)} />}
    <div key={query} className="preset-scroll blueprint-shelf">
      {query && groups.every(group => !group.items.length) && <p>{zh ? '没有匹配的蓝图' : 'No matches'}</p>}
      {!items.length && <p>{zh ? '还没有蓝图。到工作台保存或导入一个建筑。' : 'Save or import a blueprint in the studio to get started.'}</p>}
      {groups.map(group => group.items.length > 0 && (
        <React.Fragment key={group.title}>
          <h3>{group.title} · {group.items.length}</h3>
          {group.items.map(item => {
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
                <small>{[cost, reason].filter(Boolean).join(' · ')}</small>
              </button>
            );
          })}
        </React.Fragment>
      ))}
    </div>
    <button className="shelf-manage" onClick={onManage}>
      {zh ? '打开蓝图工作台' : 'Open blueprint studio'} ↗
    </button>
  </>;
}
