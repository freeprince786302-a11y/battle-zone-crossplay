import { HeroId, KillEffectId, MatchMode, SkinId, TrailId, WeaponId } from './types';

export interface CosmeticItem<T extends string> {
  id: T;
  name: string;
  cost: number;
  color: string;
  secondary?: string;
}

export const HERO_SKINS: CosmeticItem<SkinId>[] = [
  { id: 'default', name: 'Standard', cost: 0, color: '#64748b' },
  { id: 'gold', name: 'Solar Gold', cost: 150, color: '#facc15', secondary: '#ca8a04' },
  { id: 'shadow_ops', name: 'Stealth Ops', cost: 180, color: '#334155', secondary: '#0ea5e9' },
  { id: 'nova', name: 'Neon Nova', cost: 260, color: '#e879f9', secondary: '#22d3ee' },
  { id: 'crimson', name: 'Crimson Fury', cost: 320, color: '#f43f5e', secondary: '#fb923c' },
];

export const BULLET_TRAILS: CosmeticItem<TrailId>[] = [
  { id: 'default', name: 'Weapon', cost: 0, color: '#94a3b8' },
  { id: 'cyan', name: 'Hyper Cyan', cost: 100, color: '#22d3ee' },
  { id: 'gold', name: 'Liquid Gold', cost: 140, color: '#facc15' },
  { id: 'plasma', name: 'Void Violet', cost: 180, color: '#c084fc' },
  { id: 'emerald', name: 'Viper Green', cost: 160, color: '#34d399' },
  { id: 'rose', name: 'Laser Rose', cost: 200, color: '#fb7185' },
];

export const KILL_EFFECTS: CosmeticItem<KillEffectId>[] = [
  { id: 'default', name: 'Sparks', cost: 0, color: '#94a3b8' },
  { id: 'electric', name: 'Arc Storm', cost: 160, color: '#38bdf8' },
  { id: 'starburst', name: 'Starburst', cost: 220, color: '#facc15' },
  { id: 'nova', name: 'Supernova', cost: 280, color: '#e879f9' },
  { id: 'ember', name: 'Inferno', cost: 200, color: '#f97316' },
];

export interface DailyQuest {
  id: string;
  label: string;
  metric:
    | 'kills'
    | 'wins'
    | 'matches'
    | 'damage'
    | 'railgun'
    | 'koth'
    | 'zombie_wave'
    | 'boss_kills'
    | 'abilities'
    | 'tdm'
    | 'last_stand';
  target: number;
  progress: number;
  reward: number;
  claimed: boolean;
}

export interface AchievementDef {
  id: string;
  name: string;
  desc: string;
  color: string;
  reward: number;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first_win', name: 'Champion', desc: 'Win your first match', color: '#34d399', reward: 100 },
  { id: 'kills_25', name: 'Hunter', desc: 'Reach 25 total kills', color: '#38bdf8', reward: 120 },
  { id: 'kills_100', name: 'Apex Predator', desc: 'Reach 100 total kills', color: '#facc15', reward: 250 },
  { id: 'streak_5', name: 'Rampager', desc: 'Hit a 5 kill streak', color: '#fb923c', reward: 120 },
  { id: 'win_streak_3', name: 'Hot Hand', desc: 'Win 3 matches in a row', color: '#e879f9', reward: 200 },
  { id: 'zombie_5', name: 'Outlast', desc: 'Reach Zombie Wave 5', color: '#a3e635', reward: 150 },
  { id: 'collector', name: 'Style Icon', desc: 'Unlock 3 cosmetics', color: '#22d3ee', reward: 150 },
  { id: 'matches_10', name: 'Veteran', desc: 'Play 10 matches', color: '#94a3b8', reward: 120 },
  { id: 'boss_slayer', name: 'Titan Slayer', desc: 'Defeat a Cyber Titan boss', color: '#f43f5e', reward: 180 },
  { id: 'ability_pro', name: 'Tactician', desc: 'Use hero abilities 15 times', color: '#818cf8', reward: 120 },
  { id: 'level_5', name: 'Rising Star', desc: 'Reach Account Level 5', color: '#38bdf8', reward: 160 },
  { id: 'level_10', name: 'Apex Legend', desc: 'Reach Account Level 10', color: '#facc15', reward: 300 },
];

export interface ProgressionData {
  xp: number;
  level: number;
  coins: number;
  winStreak: number;
  bestWinStreak: number;
  bestKillStreak: number;
  totalKills: number;
  totalDeaths: number;
  totalDamage: number;
  totalWins: number;
  totalMatches: number;
  bestZombieWave: number;
  heroPlays: Partial<Record<HeroId, number>>;
  weaponKills: Partial<Record<WeaponId, number>>;
  unlockedSkins: SkinId[];
  unlockedTrails: TrailId[];
  unlockedKillEffects: KillEffectId[];
  selectedSkin: SkinId;
  selectedTrail: TrailId;
  selectedKillEffect: KillEffectId;
  achievements: string[];
  dailyDate: string;
  dailyQuests: DailyQuest[];
  bossKills?: number;
  totalAbilitiesUsed?: number;
  lastLoginDate?: string;
  loginStreak?: number;
}

const STORAGE_KEY = 'bzm_progression_v2';

function todayKey(): string {
  const d = new Date();
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(
    d.getUTCDate()
  ).padStart(2, '0')}`;
}

export function getAccountXpForLevel(level: number): number {
  return 180 + (level - 1) * 90;
}

export function getRankTitle(level: number): string {
  if (level >= 15) return 'Apex Legend';
  if (level >= 10) return 'Warlord';
  if (level >= 7) return 'Specter';
  if (level >= 5) return 'Vanguard';
  if (level >= 3) return 'Striker';
  if (level >= 2) return 'Operative';
  return 'Recruit';
}

function generateDailyQuests(dateStr: string): DailyQuest[] {
  let seed = 0;
  for (let i = 0; i < dateStr.length; i++) {
    seed = (seed * 31 + dateStr.charCodeAt(i)) >>> 0;
  }
  const pool: Array<Omit<DailyQuest, 'progress' | 'claimed'>> = [
    { id: 'q_kills', label: 'Get 10 eliminations', metric: 'kills', target: 10, reward: 90 },
    { id: 'q_wins', label: 'Win 2 matches', metric: 'wins', target: 2, reward: 120 },
    { id: 'q_matches', label: 'Play 3 matches', metric: 'matches', target: 3, reward: 70 },
    { id: 'q_dmg', label: 'Deal 900 damage', metric: 'damage', target: 900, reward: 85 },
    { id: 'q_rail', label: 'Get 3 Railgun kills', metric: 'railgun', target: 3, reward: 110 },
    { id: 'q_koth', label: 'Play King of the Hill', metric: 'koth', target: 1, reward: 80 },
    { id: 'q_zomb', label: 'Reach Zombie Wave 3', metric: 'zombie_wave', target: 3, reward: 100 },
    { id: 'q_boss', label: 'Defeat 1 Cyber Titan', metric: 'boss_kills', target: 1, reward: 140 },
    { id: 'q_abil', label: 'Use hero abilities 6 times', metric: 'abilities', target: 6, reward: 85 },
    { id: 'q_tdm', label: 'Play a Team 2v2 match', metric: 'tdm', target: 1, reward: 80 },
    { id: 'q_br', label: 'Play a Last Stand match', metric: 'last_stand', target: 1, reward: 85 },
  ];
  const picked: DailyQuest[] = [];
  const used = new Set<number>();
  while (picked.length < 4 && used.size < pool.length) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const idx = seed % pool.length;
    if (used.has(idx)) continue;
    used.add(idx);
    picked.push({ ...pool[idx], progress: 0, claimed: false });
  }
  return picked;
}

function createDefaultProgression(): ProgressionData {
  const date = todayKey();
  return {
    xp: 0,
    level: 1,
    coins: 120,
    winStreak: 0,
    bestWinStreak: 0,
    bestKillStreak: 0,
    totalKills: 0,
    totalDeaths: 0,
    totalDamage: 0,
    totalWins: 0,
    totalMatches: 0,
    bestZombieWave: 0,
    heroPlays: {},
    weaponKills: {},
    unlockedSkins: ['default'],
    unlockedTrails: ['default'],
    unlockedKillEffects: ['default'],
    selectedSkin: 'default',
    selectedTrail: 'default',
    selectedKillEffect: 'default',
    achievements: [],
    dailyDate: date,
    dailyQuests: generateDailyQuests(date),
    bossKills: 0,
    totalAbilitiesUsed: 0,
    lastLoginDate: date,
    loginStreak: 1,
  };
}

export function loadProgression(): ProgressionData {
  const fallback = createDefaultProgression();
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<ProgressionData>;
    const date = todayKey();
    const merged: ProgressionData = {
      ...fallback,
      ...parsed,
      unlockedSkins: Array.isArray(parsed.unlockedSkins)
        ? Array.from(new Set<SkinId>(['default', ...parsed.unlockedSkins]))
        : ['default'],
      unlockedTrails: Array.isArray(parsed.unlockedTrails)
        ? Array.from(new Set<TrailId>(['default', ...parsed.unlockedTrails]))
        : ['default'],
      unlockedKillEffects: Array.isArray(parsed.unlockedKillEffects)
        ? Array.from(new Set<KillEffectId>(['default', ...parsed.unlockedKillEffects]))
        : ['default'],
      achievements: Array.isArray(parsed.achievements) ? parsed.achievements : [],
      heroPlays: parsed.heroPlays && typeof parsed.heroPlays === 'object' ? parsed.heroPlays : {},
      weaponKills:
        parsed.weaponKills && typeof parsed.weaponKills === 'object' ? parsed.weaponKills : {},
      bossKills: typeof parsed.bossKills === 'number' ? parsed.bossKills : 0,
      totalAbilitiesUsed: typeof parsed.totalAbilitiesUsed === 'number' ? parsed.totalAbilitiesUsed : 0,
      lastLoginDate: typeof parsed.lastLoginDate === 'string' ? parsed.lastLoginDate : '',
      loginStreak: typeof parsed.loginStreak === 'number' ? parsed.loginStreak : 0,
    };
    let dirty = false;
    if (merged.dailyDate !== date || !Array.isArray(merged.dailyQuests) || merged.dailyQuests.length === 0) {
      merged.dailyDate = date;
      merged.dailyQuests = generateDailyQuests(date);
      dirty = true;
    }
    if (merged.lastLoginDate !== date) {
      const yesterday = new Date(Date.now() - 86400000);
      const yKey = `${yesterday.getUTCFullYear()}-${String(yesterday.getUTCMonth() + 1).padStart(2, '0')}-${String(
        yesterday.getUTCDate()
      ).padStart(2, '0')}`;
      merged.loginStreak = merged.lastLoginDate === yKey ? (merged.loginStreak ?? 0) + 1 : 1;
      merged.lastLoginDate = date;
      merged.coins += Math.min(75, 20 + merged.loginStreak * 5);
      dirty = true;
    }
    if (dirty) saveProgression(merged);
    return merged;
  } catch {
    return fallback;
  }
}

export function saveProgression(data: ProgressionData): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage errors
  }
}

export interface MatchSummaryInput {
  won: boolean;
  kills: number;
  deaths: number;
  damage: number;
  bestStreak: number;
  heroId: HeroId;
  mode: MatchMode;
  zombieWave: number;
  railgunKills: number;
  bossKills?: number;
  abilitiesUsed?: number;
}

export function recordMatchResult(summary: MatchSummaryInput): {
  data: ProgressionData;
  earnedXp: number;
  earnedCoins: number;
  leveledUp: boolean;
  newAchievements: string[];
} {
  const data = loadProgression();
  data.totalMatches += 1;
  data.totalKills += summary.kills;
  data.totalDeaths += summary.deaths;
  data.totalDamage += Math.round(summary.damage);
  data.bestKillStreak = Math.max(data.bestKillStreak, summary.bestStreak);
  data.bestZombieWave = Math.max(data.bestZombieWave, summary.zombieWave);
  data.heroPlays[summary.heroId] = (data.heroPlays[summary.heroId] ?? 0) + 1;
  data.bossKills = (data.bossKills ?? 0) + (summary.bossKills ?? 0);
  data.totalAbilitiesUsed = (data.totalAbilitiesUsed ?? 0) + (summary.abilitiesUsed ?? 0);
  if (summary.railgunKills > 0) {
    data.weaponKills.railgun = (data.weaponKills.railgun ?? 0) + summary.railgunKills;
  }

  if (summary.won) {
    data.totalWins += 1;
    data.winStreak += 1;
    data.bestWinStreak = Math.max(data.bestWinStreak, data.winStreak);
  } else {
    data.winStreak = 0;
  }

  const streakBonus = summary.won ? Math.min(60, data.winStreak * 15) : 0;
  const earnedXp = Math.max(40, summary.kills * 22 + (summary.won ? 120 : 45) + summary.bestStreak * 10);
  const earnedCoins = Math.max(20, summary.kills * 8 + (summary.won ? 55 : 20) + streakBonus);
  data.xp += earnedXp;
  data.coins += earnedCoins;

  let leveledUp = false;
  while (data.xp >= getAccountXpForLevel(data.level)) {
    data.xp -= getAccountXpForLevel(data.level);
    data.level += 1;
    data.coins += 50;
    leveledUp = true;
  }

  // Advance daily quests
  for (const q of data.dailyQuests) {
    if (q.claimed) continue;
    if (q.metric === 'kills') q.progress = Math.min(q.target, q.progress + summary.kills);
    else if (q.metric === 'wins' && summary.won) q.progress = Math.min(q.target, q.progress + 1);
    else if (q.metric === 'matches') q.progress = Math.min(q.target, q.progress + 1);
    else if (q.metric === 'damage') q.progress = Math.min(q.target, q.progress + Math.round(summary.damage));
    else if (q.metric === 'railgun') q.progress = Math.min(q.target, q.progress + summary.railgunKills);
    else if (q.metric === 'koth' && summary.mode === 'koth') q.progress = Math.min(q.target, q.progress + 1);
    else if (q.metric === 'zombie_wave' && summary.mode === 'zombie') {
      q.progress = Math.min(q.target, Math.max(q.progress, summary.zombieWave));
    } else if (q.metric === 'boss_kills') {
      q.progress = Math.min(q.target, q.progress + (summary.bossKills ?? 0));
    } else if (q.metric === 'abilities') {
      q.progress = Math.min(q.target, q.progress + (summary.abilitiesUsed ?? 0));
    } else if (q.metric === 'tdm' && summary.mode === 'tdm') {
      q.progress = Math.min(q.target, q.progress + 1);
    } else if (q.metric === 'last_stand' && summary.mode === 'last_stand') {
      q.progress = Math.min(q.target, q.progress + 1);
    }
  }

  // Unlock achievements
  const newAchievements: string[] = [];
  const tryUnlock = (id: string, cond: boolean) => {
    if (cond && !data.achievements.includes(id)) {
      data.achievements.push(id);
      const def = ACHIEVEMENTS.find((a) => a.id === id);
      if (def) data.coins += def.reward;
      newAchievements.push(id);
    }
  };
  const unlockedCosmeticCount =
    data.unlockedSkins.length - 1 + (data.unlockedTrails.length - 1) + (data.unlockedKillEffects.length - 1);

  tryUnlock('first_win', data.totalWins >= 1);
  tryUnlock('kills_25', data.totalKills >= 25);
  tryUnlock('kills_100', data.totalKills >= 100);
  tryUnlock('streak_5', data.bestKillStreak >= 5);
  tryUnlock('win_streak_3', data.bestWinStreak >= 3);
  tryUnlock('zombie_5', data.bestZombieWave >= 5);
  tryUnlock('collector', unlockedCosmeticCount >= 3);
  tryUnlock('matches_10', data.totalMatches >= 10);
  tryUnlock('boss_slayer', (data.bossKills ?? 0) >= 1);
  tryUnlock('ability_pro', (data.totalAbilitiesUsed ?? 0) >= 15);
  tryUnlock('level_5', data.level >= 5);
  tryUnlock('level_10', data.level >= 10);

  saveProgression(data);
  return { data, earnedXp, earnedCoins, leveledUp, newAchievements };
}

export function claimDailyQuest(questId: string): ProgressionData {
  const data = loadProgression();
  const q = data.dailyQuests.find((item) => item.id === questId);
  if (q && !q.claimed && q.progress >= q.target) {
    q.claimed = true;
    data.coins += q.reward;
    saveProgression(data);
  }
  return data;
}

export function selectOrBuyCosmetic(
  kind: 'skin' | 'trail' | 'killEffect',
  id: string
): ProgressionData {
  const data = loadProgression();
  if (kind === 'skin') {
    const item = HERO_SKINS.find((c) => c.id === id);
    if (!item) return data;
    if (data.unlockedSkins.includes(item.id)) {
      data.selectedSkin = item.id;
    } else if (data.coins >= item.cost) {
      data.coins -= item.cost;
      data.unlockedSkins.push(item.id);
      data.selectedSkin = item.id;
    }
  } else if (kind === 'trail') {
    const item = BULLET_TRAILS.find((c) => c.id === id);
    if (!item) return data;
    if (data.unlockedTrails.includes(item.id)) {
      data.selectedTrail = item.id;
    } else if (data.coins >= item.cost) {
      data.coins -= item.cost;
      data.unlockedTrails.push(item.id);
      data.selectedTrail = item.id;
    }
  } else {
    const item = KILL_EFFECTS.find((c) => c.id === id);
    if (!item) return data;
    if (data.unlockedKillEffects.includes(item.id)) {
      data.selectedKillEffect = item.id;
    } else if (data.coins >= item.cost) {
      data.coins -= item.cost;
      data.unlockedKillEffects.push(item.id);
      data.selectedKillEffect = item.id;
    }
  }
  const unlockedCosmeticCount =
    data.unlockedSkins.length - 1 + (data.unlockedTrails.length - 1) + (data.unlockedKillEffects.length - 1);
  if (unlockedCosmeticCount >= 3 && !data.achievements.includes('collector')) {
    data.achievements.push('collector');
    data.coins += 150;
  }
  saveProgression(data);
  return data;
}

export function getFavoriteHero(data: ProgressionData): HeroId {
  let best: HeroId = 'commando';
  let bestCount = -1;
  (Object.keys(data.heroPlays) as HeroId[]).forEach((h) => {
    const count = data.heroPlays[h] ?? 0;
    if (count > bestCount) {
      bestCount = count;
      best = h;
    }
  });
  return best;
}
