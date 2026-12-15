import {
  CampaignChapter,
  CampaignDefinition,
  CampaignLevelEntry,
  LevelDefinition,
} from '../types';
import { OFFICIAL_LEVELS } from './officialLevels';
import { GENERATED_OFFICIAL_CHAPTERS } from './officialLevelData.generated';
import { validateCampaign } from './campaignService';

const CREATED_AT = '2026-11-15T00:00:00.000Z';

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

const levelById = (levelId: string): LevelDefinition => {
  const level = OFFICIAL_LEVELS.find(item => item.id === levelId);
  if (!level) throw new Error(`Unknown official level: ${levelId}`);
  return level;
};

const entry = (id: string, levelId: string): CampaignLevelEntry => {
  const level = levelById(levelId);
  return {
    id,
    enabled: true,
    sourceLevelId: level.id,
    sourcePublishRevision: level.publishRevision,
    level: clone(level),
  };
};

const chapter = (
  id: string,
  name: CampaignChapter['name'],
  description: CampaignChapter['description'],
  levelIds: string[],
): CampaignChapter => ({
  id,
  name,
  description,
  enabled: true,
  levels: levelIds.map((levelId, index) => entry(`${id.replace('chapter', 'official')}-${index + 1}`, levelId)),
});

/**
 * Entry ids are stable strings rather than generated ids: a saved campaign
 * session references them, and regenerating ids on every launch would invalidate
 * that save. Progress itself is keyed by level id + publish revision.
 */
export const DEFAULT_OFFICIAL_CAMPAIGN: CampaignDefinition = {
  schemaVersion: 1,
  id: 'official-campaign',
  name: { zh: '纸牌建筑师', en: 'PaKer Campaign' },
  description: {
    zh: '从两张牌开始，逐步掌握稳定、高层与抗冲击结构。',
    en: 'Learn stable, tall and impact-resistant card structures.',
  },
  status: 'published',
  publishRevision: 3,
  createdAt: CREATED_AT,
  updatedAt: '2026-12-16T00:00:00.000Z',
  chapters: GENERATED_OFFICIAL_CHAPTERS.map(({ id, name, description, levelIds }) =>
    chapter(id, name, description, levelIds)),
};

export const loadBundledOfficialCampaign = async (): Promise<CampaignDefinition> => {
  try {
    const response = await fetch('./official-campaign.json', { cache: 'no-store' });
    if (response.ok) return validateCampaign(await response.json());
  } catch { /* project resource is optional until the first developer write */ }
  return DEFAULT_OFFICIAL_CAMPAIGN;
};
