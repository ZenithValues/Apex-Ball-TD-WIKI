/**
 * Achievement System — tracks progress, multi-tier chains, and unlocks badges.
 * Progress is functional site state persisted in localStorage only (never sent
 * to the network).
 */

const ACHIEVEMENTS_KEY = 'apex-achievements-v1';
const PROGRESS_KEY = 'apex-achievement-progress-v1';

// All trackable pages for Explorer achievement
const ALL_PAGES = [
  '/', '/wiki', '/wiki/units/Normie', '/wiki/compare',
  '/values', '/values/units/Normie', '/values/calculator',
  '/minigames', '/minigames/ball-knowledge', '/minigames/ballonomics', '/minigames/balling',
  '/minigames/ballinionaire', '/minigames/memory-match',
  '/values/inventory', '/values/card', '/shop', '/search',
  '/achievements', '/credits',
];

export const TIER_NAMES = ['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Master', 'Apex'];

// Multi-tier chains group sequential milestones under unified tiered tracks
// while keeping individual achievement IDs intact for unlock & reward compatibility.
export const TIER_CHAINS = {
  'bk-accuracy': { name: 'Ball Knowledge Mastery', icon: '🧠', category: 'Ball Knowledge', stat: 'bk_correct' },
  'bk-endless': { name: 'Endless Endurance', icon: '♾️', category: 'Ball Knowledge', stat: 'bk_endless_best' },
  'bono-calls': { name: 'Market Analyst', icon: '📈', category: 'Ballonomics', stat: 'bono_correct' },
  'balling-solves': { name: 'Pixel Decoder', icon: '👁️', category: 'Balling', stat: 'balling_solved' },
  // ACHIEVEMENTS V2 — deep progression chains (2026-12-07)
  'memory-pairs': { name: 'Perfect Recall', icon: '🃏', category: 'Memory Match', stat: 'memory_matches' },
  'ballq-wins': { name: 'Ballionaire Contender', icon: '💰', category: "Ballinionaire's Show", stat: 'ballq_correct' },
  'inv-collector': { name: 'Collection Curator', icon: '📦', category: 'Inventory', stat: 'inv_units_added' },
  'tips-earned': { name: 'Tip Magnet', icon: '🪙', category: 'Cosmetics', stat: 'tips_earned' },
  'cards-made': { name: 'Card Artist', icon: '🃏', category: 'Trading Cards', stat: 'cards_generated' },
  'search-savvy': { name: 'Pathfinder', icon: '🔍', category: 'Search', stat: 'searches_made' },
};

// Achievement definitions
export const ACHIEVEMENTS = [
  // Ball Knowledge — Tiered Mastery Chain
  { id: 'bk-beginner', name: 'Beginner', desc: 'Get 1 correct Ball Knowledge answer', icon: '🧠', category: 'Ball Knowledge', goal: 1, stat: 'bk_correct', chainId: 'bk-accuracy', tier: 1, tierLabel: 'Bronze' },
  { id: 'bk-skilled', name: 'Skilled', desc: 'Get 10 correct Ball Knowledge answers', icon: '🧠', category: 'Ball Knowledge', goal: 10, stat: 'bk_correct', chainId: 'bk-accuracy', tier: 2, tierLabel: 'Silver' },
  { id: 'bk-pro', name: 'Pro', desc: 'Get 35 correct Ball Knowledge answers', icon: '🧠', category: 'Ball Knowledge', goal: 35, stat: 'bk_correct', chainId: 'bk-accuracy', tier: 3, tierLabel: 'Gold' },
  { id: 'bk-legend', name: 'Legend', desc: 'Get 50 correct Ball Knowledge answers', icon: '🧠', category: 'Ball Knowledge', goal: 50, stat: 'bk_correct', chainId: 'bk-accuracy', tier: 4, tierLabel: 'Platinum' },
  { id: 'bk-master', name: 'Master', desc: 'Get 75 correct Ball Knowledge answers', icon: '🧠', category: 'Ball Knowledge', goal: 75, stat: 'bk_correct', chainId: 'bk-accuracy', tier: 5, tierLabel: 'Diamond' },
  { id: 'bk-champion', name: 'Champion', desc: 'Get 100 correct Ball Knowledge answers', icon: '🧠', category: 'Ball Knowledge', goal: 100, stat: 'bk_correct', chainId: 'bk-accuracy', tier: 6, tierLabel: 'Master' },
  { id: 'bk-200', name: 'Encyclopedia', desc: 'Get 200 correct Ball Knowledge answers', icon: '📚', category: 'Ball Knowledge', goal: 200, stat: 'bk_correct', chainId: 'bk-accuracy', tier: 7, tierLabel: 'Apex' },

  // Ball Knowledge Special & Endless Chain
  { id: 'bk-speed', name: 'Speed Demon', desc: 'Complete Ball Knowledge in under 10 seconds', icon: '⚡', category: 'Ball Knowledge', goal: 1, stat: 'bk_speed_run' },
  { id: 'bk-perfect', name: 'Perfectionist', desc: 'Get 5 Ball Knowledge answers in a row', icon: '🔥', category: 'Ball Knowledge', goal: 1, stat: 'bk_streak_5' },
  { id: 'bk-impossible-win', name: 'Down to the Wire', desc: 'Solve an Impossible Ball Knowledge puzzle', icon: '💀', category: 'Ball Knowledge', goal: 1, stat: 'bk_impossible_win' },
  { id: 'bk-nightmare-win', name: 'Nightmare Slayer', desc: 'Solve a Nightmare Ball Knowledge puzzle', icon: '☠️', category: 'Ball Knowledge', goal: 1, stat: 'bk_nightmare_win' },
  { id: 'bk-endless-5', name: 'Endless V', desc: 'Reach level 5 in Ball Knowledge Endless', icon: '♾️', category: 'Ball Knowledge', goal: 5, stat: 'bk_endless_best', chainId: 'bk-endless', tier: 1, tierLabel: 'Bronze' },
  { id: 'bk-endless-15', name: 'Endless XV', desc: 'Reach level 15 in Ball Knowledge Endless', icon: '🌀', category: 'Ball Knowledge', goal: 15, stat: 'bk_endless_best', chainId: 'bk-endless', tier: 2, tierLabel: 'Gold' },

  // Ballonomics — Tiered Analyst Chain + Specials
  { id: 'bono-first', name: 'First Call', desc: 'Make your first correct Ballonomics call', icon: '📈', category: 'Ballonomics', goal: 1, stat: 'bono_correct', chainId: 'bono-calls', tier: 1, tierLabel: 'Bronze' },
  { id: 'bono-sense', name: 'Market Sense', desc: 'Make 25 correct Ballonomics calls', icon: '📊', category: 'Ballonomics', goal: 25, stat: 'bono_correct', chainId: 'bono-calls', tier: 2, tierLabel: 'Silver' },
  { id: 'bono-master', name: 'Market Master', desc: 'Make 100 correct Ballonomics calls', icon: '💼', category: 'Ballonomics', goal: 100, stat: 'bono_correct', chainId: 'bono-calls', tier: 3, tierLabel: 'Gold' },
  { id: 'bono-perfect', name: 'Perfect Market', desc: 'Score 9/9 on a Ballonomics daily', icon: '🎯', category: 'Ballonomics', goal: 1, stat: 'bono_daily_perfect' },
  { id: 'bono-streak', name: 'Hot Hand', desc: 'Reach a 10 chain in Ballonomics Endless', icon: '🔥', category: 'Ballonomics', goal: 1, stat: 'bono_endless_streak_10' },

  // Balling — Tiered Decoder Chain + Specials
  { id: 'ball-first', name: 'Sharp Eye', desc: 'Solve your first Balling puzzle', icon: '👁️', category: 'Balling', goal: 1, stat: 'balling_solved', chainId: 'balling-solves', tier: 1, tierLabel: 'Bronze' },
  { id: 'ball-ten', name: 'Blurred Lines', desc: 'Solve 10 Balling puzzles', icon: '🟪', category: 'Balling', goal: 10, stat: 'balling_solved', chainId: 'balling-solves', tier: 2, tierLabel: 'Silver' },
  { id: 'ball-eagle', name: 'Eagle Eye', desc: 'Solve 25 Balling puzzles', icon: '🦅', category: 'Balling', goal: 25, stat: 'balling_solved', chainId: 'balling-solves', tier: 3, tierLabel: 'Gold' },
  { id: 'ball-pixel', name: 'Pixel Perfect', desc: 'Solve a Balling puzzle at the very first pixel stage', icon: '🔎', category: 'Balling', goal: 1, stat: 'balling_pixel_perfect' },
  { id: 'ball-chain-5', name: 'Chain Reaction', desc: 'Solve 5 Balling Quick Play rounds in a row', icon: '⛓️', category: 'Balling', goal: 1, stat: 'balling_quick_streak_5' },

  // Theme
  { id: 'theme-pioneer', name: 'Theme Pioneer', desc: 'Create your first custom theme', icon: '🎨', category: 'Theme', goal: 1, stat: 'themes_created' },
  { id: 'theme-designer', name: 'Theme Designer', desc: 'Create and share a theme', icon: '🎨', category: 'Theme', goal: 1, stat: 'themes_shared' },
  { id: 'theme-collector', name: 'Theme Collector', desc: 'Import/export 5+ themes', icon: '🎨', category: 'Theme', goal: 5, stat: 'themes_imported' },

  // Social
  { id: 'social-butterfly', name: 'Social Butterfly', desc: 'Share 10 trades', icon: '🦋', category: 'Social', goal: 10, stat: 'trades_shared' },
  { id: 'bug-hunter', name: 'Bug Hunter', desc: 'Report 5 bugs', icon: '🐛', category: 'Social', goal: 5, stat: 'bugs_reported' },

  // General
  { id: 'gen-explorer', name: 'Explorer', desc: 'Visit every page on the site', icon: '🗺️', category: 'General', goal: ALL_PAGES.length, stat: 'pages_visited_all' },
  { id: 'gen-veteran', name: 'Veteran', desc: 'Use the site for 30+ days', icon: '🏅', category: 'General', goal: 30, stat: 'days_active' },
  { id: 'gen-devotee', name: 'Daily Devotee', desc: 'Visit 7 days in a row', icon: '📅', category: 'General', goal: 7, stat: 'daily_streak' },
  { id: 'gen-completionist', name: 'Completionist', desc: 'Unlock all achievements to earn Golden Completionist', icon: '🏆', category: 'General', goal: 0, stat: 'achievements_unlocked' },

  // ================= ACHIEVEMENTS V2 (2026-12-07) =================
  // Memory Match — deep progression chain
  { id: 'mm-first', name: 'First Flip', desc: 'Match your first Memory Match pair', icon: '🃏', category: 'Memory Match', goal: 1, stat: 'memory_matches', chainId: 'memory-pairs', tier: 1, tierLabel: 'Bronze' },
  { id: 'mm-ten', name: 'Mind Palace', desc: 'Match 10 pairs across Memory Match runs', icon: '🃏', category: 'Memory Match', goal: 10, stat: 'memory_matches', chainId: 'memory-pairs', tier: 2, tierLabel: 'Silver' },
  { id: 'mm-thirty', name: 'Total Recall', desc: 'Match 30 pairs across Memory Match runs', icon: '🧠', category: 'Memory Match', goal: 30, stat: 'memory_matches', chainId: 'memory-pairs', tier: 3, tierLabel: 'Gold' },
  { id: 'mm-sixty', name: 'Steel Memory', desc: 'Match 60 pairs across Memory Match runs', icon: '🛡️', category: 'Memory Match', goal: 60, stat: 'memory_matches', chainId: 'memory-pairs', tier: 4, tierLabel: 'Platinum' },
  { id: 'mm-120', name: 'Memory Master', desc: 'Match 120 pairs across Memory Match runs', icon: '💎', category: 'Memory Match', goal: 120, stat: 'memory_matches', chainId: 'memory-pairs', tier: 5, tierLabel: 'Diamond' },
  { id: 'mm-250', name: 'Elephant Mind', desc: 'Match 250 pairs across Memory Match runs', icon: '🐘', category: 'Memory Match', goal: 250, stat: 'memory_matches', chainId: 'memory-pairs', tier: 6, tierLabel: 'Master' },
  { id: 'mm-500', name: 'Living Archive', desc: 'Match 500 pairs across Memory Match runs', icon: '🏛️', category: 'Memory Match', goal: 500, stat: 'memory_matches', chainId: 'memory-pairs', tier: 7, tierLabel: 'Apex' },
  { id: 'mm-perfect', name: 'Clean Sweep', desc: 'Finish a Memory Match board in under 20 moves', icon: '⚡', category: 'Memory Match', goal: 1, stat: 'memory_perfect' },

  // Ballinionaire's Show — deep progression chain
  { id: 'bq-first', name: 'Contestant', desc: 'Answer your first Ballinionaire question correctly', icon: '💰', category: "Ballinionaire's Show", goal: 1, stat: 'ballq_correct', chainId: 'ballq-wins', tier: 1, tierLabel: 'Bronze' },
  { id: 'bq-ten', name: 'Warm-Up Act', desc: 'Get 10 Ballinionaire answers right', icon: '🎤', category: "Ballinionaire's Show", goal: 10, stat: 'ballq_correct', chainId: 'ballq-wins', tier: 2, tierLabel: 'Silver' },
  { id: 'bq-thirty', name: 'Crowd Favorite', desc: 'Get 30 Ballinionaire answers right', icon: '🌟', category: "Ballinionaire's Show", goal: 30, stat: 'ballq_correct', chainId: 'ballq-wins', tier: 3, tierLabel: 'Gold' },
  { id: 'bq-seventy', name: 'Trivia Baron', desc: 'Get 70 Ballinionaire answers right', icon: '🎩', category: "Ballinionaire's Show", goal: 70, stat: 'ballq_correct', chainId: 'ballq-wins', tier: 4, tierLabel: 'Platinum' },
  { id: 'bq-150', name: 'Stat Savant', desc: 'Get 150 Ballinionaire answers right', icon: '📊', category: "Ballinionaire's Show", goal: 150, stat: 'ballq_correct', chainId: 'ballq-wins', tier: 5, tierLabel: 'Diamond' },
  { id: 'bq-300', name: 'Showstopper', desc: 'Get 300 Ballinionaire answers right', icon: '🏆', category: "Ballinionaire's Show", goal: 300, stat: 'ballq_correct', chainId: 'ballq-wins', tier: 6, tierLabel: 'Master' },
  { id: 'bq-600', name: 'The Ballionaire', desc: 'Get 600 Ballinionaire answers right', icon: '👑', category: "Ballinionaire's Show", goal: 600, stat: 'ballq_correct', chainId: 'ballq-wins', tier: 7, tierLabel: 'Apex' },
  { id: 'bq-perfect-show', name: 'Perfect Show', desc: 'Score 10/10 in a single Ballinionaire show', icon: '🎭', category: "Ballinionaire's Show", goal: 1, stat: 'ballq_perfect' },

  // Inventory Manager chain
  { id: 'inv-first', name: 'New Arrival', desc: 'Add your first unit to the Inventory Manager', icon: '📦', category: 'Inventory', goal: 1, stat: 'inv_units_added', chainId: 'inv-collector', tier: 1, tierLabel: 'Bronze' },
  { id: 'inv-ten', name: 'Shelf Starter', desc: 'Add 10 units to your inventory', icon: '📦', category: 'Inventory', goal: 10, stat: 'inv_units_added', chainId: 'inv-collector', tier: 2, tierLabel: 'Silver' },
  { id: 'inv-thirty', name: 'Stocked Up', desc: 'Add 30 units to your inventory', icon: '📦', category: 'Inventory', goal: 30, stat: 'inv_units_added', chainId: 'inv-collector', tier: 3, tierLabel: 'Gold' },
  { id: 'inv-seventy', name: 'Warehouse', desc: 'Add 70 units to your inventory', icon: '🏭', category: 'Inventory', goal: 70, stat: 'inv_units_added', chainId: 'inv-collector', tier: 4, tierLabel: 'Platinum' },
  { id: 'inv-150', name: 'Vault Keeper', desc: 'Add 150 units to your inventory', icon: '🏦', category: 'Inventory', goal: 150, stat: 'inv_units_added', chainId: 'inv-collector', tier: 5, tierLabel: 'Diamond' },
  { id: 'inv-export', name: 'Backup Brain', desc: 'Export your inventory as JSON', icon: '💾', category: 'Inventory', goal: 1, stat: 'inv_exported' },

  // Tips / Cosmetics chain
  { id: 'tips-first', name: 'First Tip', desc: 'Earn your first tips', icon: '🪙', category: 'Cosmetics', goal: 1, stat: 'tips_earned', chainId: 'tips-earned', tier: 1, tierLabel: 'Bronze' },
  { id: 'tips-50', name: 'Pocket Change', desc: 'Earn 50 tips', icon: '🪙', category: 'Cosmetics', goal: 50, stat: 'tips_earned', chainId: 'tips-earned', tier: 2, tierLabel: 'Silver' },
  { id: 'tips-150', name: 'Tip Jar', desc: 'Earn 150 tips', icon: '💰', category: 'Cosmetics', goal: 150, stat: 'tips_earned', chainId: 'tips-earned', tier: 3, tierLabel: 'Gold' },
  { id: 'tips-400', name: 'Rainmaker', desc: 'Earn 400 tips', icon: '🌧️', category: 'Cosmetics', goal: 400, stat: 'tips_earned', chainId: 'tips-earned', tier: 4, tierLabel: 'Platinum' },
  { id: 'tips-1000', name: 'Tip Tycoon', desc: 'Earn 1,000 tips', icon: '🏆', category: 'Cosmetics', goal: 1000, stat: 'tips_earned', chainId: 'tips-earned', tier: 5, tierLabel: 'Diamond' },
  { id: 'shop-first', name: 'Treat Yourself', desc: 'Unlock your first cosmetic', icon: '🎁', category: 'Cosmetics', goal: 1, stat: 'cosmetics_owned' },
  { id: 'shop-all', name: 'Full Collection', desc: 'Own every cosmetic in the shop', icon: '🌈', category: 'Cosmetics', goal: 12, stat: 'cosmetics_owned' },

  // Trading Card Generator chain
  { id: 'card-first', name: 'Rookie Printer', desc: 'Generate your first trading card', icon: '🃏', category: 'Trading Cards', goal: 1, stat: 'cards_generated', chainId: 'cards-made', tier: 1, tierLabel: 'Bronze' },
  { id: 'card-five', name: 'Card Shark', desc: 'Generate 5 trading cards', icon: '🦈', category: 'Trading Cards', goal: 5, stat: 'cards_generated', chainId: 'cards-made', tier: 2, tierLabel: 'Silver' },
  { id: 'card-fifteen', name: 'Print Press', desc: 'Generate 15 trading cards', icon: '🖨️', category: 'Trading Cards', goal: 15, stat: 'cards_generated', chainId: 'cards-made', tier: 3, tierLabel: 'Gold' },
  { id: 'card-forty', name: 'Master Illustrator', desc: 'Generate 40 trading cards', icon: '🎨', category: 'Trading Cards', goal: 40, stat: 'cards_generated', chainId: 'cards-made', tier: 4, tierLabel: 'Platinum' },
  { id: 'card-foil', name: 'Foil Finish', desc: 'Generate a foil trading card', icon: '✨', category: 'Trading Cards', goal: 1, stat: 'cards_foil' },

  // Search V2 chain
  { id: 'search-first', name: 'Curious', desc: 'Use the unified search menu', icon: '🔍', category: 'Search', goal: 1, stat: 'searches_made', chainId: 'search-savvy', tier: 1, tierLabel: 'Bronze' },
  { id: 'search-25', name: 'Regular', desc: 'Run 25 searches', icon: '🔍', category: 'Search', goal: 25, stat: 'searches_made', chainId: 'search-savvy', tier: 2, tierLabel: 'Silver' },
  { id: 'search-100', name: 'Power User', desc: 'Run 100 searches', icon: '⚡', category: 'Search', goal: 100, stat: 'searches_made', chainId: 'search-savvy', tier: 3, tierLabel: 'Gold' },
  { id: 'search-typo', name: 'Typo Whisperer', desc: 'Find a result through a misspelled query', icon: '🪄', category: 'Search', goal: 1, stat: 'search_typo_used' },

  // SFX / sound
  { id: 'sfx-on', name: 'Sound On', desc: 'Turn on SFX', icon: '🔊', category: 'Sound', goal: 1, stat: 'sfx_enabled' },
];

// Completionist must always track "every OTHER achievement".
ACHIEVEMENTS.find((a) => a.id === 'gen-completionist').goal = ACHIEVEMENTS.length - 1;

function loadProgress() {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch { return {}; }
}

function saveProgress(progress) {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch { /* ignore */ }
}

function loadUnlocked() {
  try {
    const raw = localStorage.getItem(ACHIEVEMENTS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((a) => a && typeof a === 'object' && a.id) : [];
  } catch { return []; }
}

function saveUnlocked(unlocked) {
  try {
    localStorage.setItem(ACHIEVEMENTS_KEY, JSON.stringify(unlocked));
  } catch { /* ignore */ }
}

export function incrementStat(stat, amount = 1) {
  const progress = loadProgress();
  progress[stat] = (progress[stat] || 0) + amount;
  saveProgress(progress);
  checkUnlocks();
}

export function setStat(stat, value) {
  const progress = loadProgress();
  progress[stat] = value;
  saveProgress(progress);
  checkUnlocks();
}

export function checkUnlocks() {
  const progress = loadProgress();
  const unlocked = loadUnlocked();
  const unlockedIds = new Set(unlocked.map((a) => a.id));
  const newUnlocks = [];

  for (const ach of ACHIEVEMENTS) {
    if (unlockedIds.has(ach.id)) continue;

    if (ach.id === 'gen-completionist') {
      const otherAchs = ACHIEVEMENTS.filter((a) => a.id !== 'gen-completionist');
      if (otherAchs.every((a) => unlockedIds.has(a.id))) {
        newUnlocks.push({ ...ach, unlockedAt: new Date().toISOString() });
      }
      continue;
    }

    if (ach.stat === 'pages_visited_all') {
      const visited = progress.visited_pages || [];
      if (ALL_PAGES.every((p) => visited.includes(p))) {
        newUnlocks.push({ ...ach, unlockedAt: new Date().toISOString() });
      }
      continue;
    }

    const current = progress[ach.stat] || 0;
    if (current >= ach.goal) {
      newUnlocks.push({ ...ach, unlockedAt: new Date().toISOString() });
    }
  }

  if (newUnlocks.length > 0) {
    const updated = [...unlocked, ...newUnlocks];
    saveUnlocked(updated);
    for (const ach of newUnlocks) {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('apex-achievement-unlocked', { detail: ach }));
      }
    }
  }

  return newUnlocks;
}

export function getAchievements() {
  const progress = loadProgress();
  const unlocked = loadUnlocked();
  const unlockedMap = new Map(unlocked.map((a) => [a.id, a]));

  return ACHIEVEMENTS.map((ach) => {
    const isUnlocked = unlockedMap.has(ach.id);
    const unlockedData = unlockedMap.get(ach.id);

    let rawCurrent = 0;
    if (ach.stat === 'pages_visited_all') {
      const visited = new Set(progress.visited_pages || []);
      rawCurrent = ALL_PAGES.filter((page) => visited.has(page)).length;
    } else if (ach.id === 'gen-completionist') {
      rawCurrent = unlocked.length;
    } else {
      rawCurrent = progress[ach.stat] || 0;
    }

    const current = isUnlocked ? ach.goal : Math.min(rawCurrent, ach.goal);
    return {
      ...ach,
      rawCurrent,
      current,
      progress: ach.goal > 0 ? Math.min(1, current / ach.goal) : 1,
      isUnlocked,
      unlockedAt: unlockedData?.unlockedAt || null,
    };
  });
}

/**
 * Group achievements into multi-tier tracks + standalone entries so the
 * Achievements view renders unified tiered cards with next-tier progress bars.
 */
export function getTieredAchievementGroups() {
  const items = getAchievements();
  const chainsById = new Map();
  const standalone = [];

  for (const item of items) {
    if (!item.chainId || !TIER_CHAINS[item.chainId]) {
      standalone.push(item);
      continue;
    }
    if (!chainsById.has(item.chainId)) chainsById.set(item.chainId, []);
    chainsById.get(item.chainId).push(item);
  }

  const tracks = [];
  for (const [chainId, rawTiers] of chainsById.entries()) {
    const meta = TIER_CHAINS[chainId];
    const tiers = [...rawTiers].sort((a, b) => (a.tier || 0) - (b.tier || 0));
    const unlockedTiers = tiers.filter((t) => t.isUnlocked);
    const nextTier = tiers.find((t) => !t.isUnlocked) || null;
    const activeTarget = nextTier || tiers[tiers.length - 1];
    const prevGoal = unlockedTiers.length > 0 ? unlockedTiers[unlockedTiers.length - 1].goal : 0;
    const rawCurrent = tiers[0]?.rawCurrent ?? 0;
    const goal = activeTarget.goal;
    const span = Math.max(1, goal - prevGoal);
    const segmentProgress = nextTier
      ? Math.max(0, Math.min(1, (rawCurrent - prevGoal) / span))
      : 1;

    tracks.push({
      kind: 'tier-track',
      id: chainId,
      name: meta.name,
      icon: meta.icon,
      category: meta.category,
      tiers,
      unlockedCount: unlockedTiers.length,
      totalTiers: tiers.length,
      currentTier: unlockedTiers[unlockedTiers.length - 1] || null,
      nextTier,
      rawCurrent: Math.min(rawCurrent, tiers[tiers.length - 1].goal),
      nextGoal: goal,
      overallProgress: tiers[tiers.length - 1].goal > 0
        ? Math.min(1, rawCurrent / tiers[tiers.length - 1].goal)
        : 1,
      nextTierProgress: segmentProgress,
      completed: !nextTier,
    });
  }

  return { tracks, standalone };
}

export function trackPageVisit(path) {
  const progress = loadProgress();
  if (!progress.visited_pages) progress.visited_pages = [];
  const cleanPath = path.split('?')[0].split('#')[0];
  if (!progress.visited_pages.includes(cleanPath)) {
    progress.visited_pages.push(cleanPath);
  }
  saveProgress(progress);
  checkUnlocks();
}

export function trackDailyVisit() {
  const progress = loadProgress();
  const today = new Date().toISOString().slice(0, 10);

  if (!progress.last_visit_date) {
    progress.last_visit_date = today;
    progress.daily_streak = 1;
    progress.days_active = 1;
    progress.visit_dates = [today];
  } else {
    if (!progress.visit_dates) progress.visit_dates = [];
    if (!progress.visit_dates.includes(today)) {
      progress.visit_dates.push(today);
      progress.days_active = (progress.days_active || 0) + 1;

      const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
      if (progress.last_visit_date === yesterday) {
        progress.daily_streak = (progress.daily_streak || 0) + 1;
      } else if (progress.last_visit_date !== today) {
        progress.daily_streak = 1;
      }
      progress.last_visit_date = today;
    }
  }

  saveProgress(progress);
  checkUnlocks();
}

export function getUnlockedCount() {
  return loadUnlocked().length;
}

export function getTotalCount() {
  return ACHIEVEMENTS.length;
}
