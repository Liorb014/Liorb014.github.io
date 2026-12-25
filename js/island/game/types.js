export const RESOURCES = ['timber', 'clay', 'fiber', 'grain', 'iron'];
export const emptyRes = () => ({ timber: 0, clay: 0, fiber: 0, grain: 0, iron: 0 });
export const RESOURCE_INFO = {
    timber: { label: 'Tree', icon: '🌲', color: '#2f7d4a' },
    clay: { label: 'Clay', icon: '🧱', color: '#c8643b' },
    fiber: { label: 'Sheep', icon: '🐑', color: '#8fc45a' },
    grain: { label: 'Wheat', icon: '🌾', color: '#e3b93f' },
    iron: { label: 'Iron', icon: '⛏️', color: '#7b8798' },
};
export const TERRAINS = ['timber', 'clay', 'fiber', 'grain', 'iron', 'gold', 'wasteland'];
export const TERRAIN_INFO = {
    timber: { label: 'Pinewood', icon: '🌲', color: '#2f7d4a', dark: '#1f5a34' },
    clay: { label: 'Clay Pits', icon: '🧱', color: '#c8643b', dark: '#9a4826' },
    fiber: { label: 'Meadow', icon: '🐑', color: '#8fc45a', dark: '#6b9a3d' },
    grain: { label: 'Fields', icon: '🌾', color: '#e3b93f', dark: '#b8902a' },
    iron: { label: 'Iron Ridge', icon: '⛰️', color: '#7b8798', dark: '#59647a' },
    wasteland: { label: 'Dunes', icon: '🏜️', color: '#dcc9a0', dark: '#b9a57c' },
    gold: { label: 'Gold Vein', icon: '🪙', color: '#b8860b', dark: '#7a5806' },
};
export const isResource = (t) => t !== null && t !== 'wasteland' && t !== 'gold';
export const MAP_IDS = ['classic', 'heartland', 'outer-isles', 'cloudbank', 'shattered', 'weekly', 'custom'];
export const THEME_IDS = ['forest', 'volcano', 'world', 'twins', 'heart', 'crescent', 'boot', 'star'];
export const MAP_SIZES = ['standard', 'large', 'huge'];
export const CUSTOM_TILES = ['timber', 'clay', 'fiber', 'grain', 'iron', 'wasteland', 'gold', 'sea', 'fog', 'random'];
export const TOKEN_NUMBERS = [2, 3, 4, 5, 6, 8, 9, 10, 11, 12];
export const TWO_TWELVE = '2-12';
export const CUSTOM_LIMITS = { cells: 400, coord: 40, name: 24, harbors: 40, pool: 99 };
const HARBOR_TYPES = ['any', ...RESOURCES];
export function cleanCustomMap(input) {
    if (!input || typeof input !== 'object')
        return null;
    const o = input;
    if (!Array.isArray(o.cells) || o.cells.length === 0 || o.cells.length > CUSTOM_LIMITS.cells)
        return null;
    const inRange = (v) => Number.isInteger(v) && Math.abs(v) <= CUSTOM_LIMITS.coord;
    const seen = new Set();
    const cells = [];
    for (const c of o.cells) {
        const x = (c ?? {});
        if (!inRange(x.q) || !inRange(x.r) || !CUSTOM_TILES.includes(x.t))
            return null;
        const key = `${x.q},${x.r}`;
        if (seen.has(key))
            return null;
        seen.add(key);
        const t = x.t;
        const cell = { q: x.q, r: x.r, t };
        const land = t !== 'sea' && t !== 'fog';
        if (x.home === true && land)
            cell.home = true;
        if (t === 'fog' && TERRAINS.includes(x.under))
            cell.under = x.under;
        if ((TOKEN_NUMBERS.includes(x.num) || x.num === TWO_TWELVE) && t !== 'sea' && t !== 'wasteland')
            cell.num = x.num;
        cells.push(cell);
    }
    const out = { name: '', cells };
    if (Array.isArray(o.harbors)) {
        const sides = new Set();
        const harbors = [];
        for (const h of o.harbors.slice(0, CUSTOM_LIMITS.harbors)) {
            const x = (h ?? {});
            const side = x.side;
            if (!inRange(x.q) || !inRange(x.r) || !Number.isInteger(side) || side < 0 || side > 5)
                continue;
            if (x.type !== 'random' && !HARBOR_TYPES.includes(x.type))
                continue;
            const key = `${x.q},${x.r},${side}`;
            if (sides.has(key))
                continue;
            sides.add(key);
            harbors.push({ q: x.q, r: x.r, side, type: x.type });
        }
        if (harbors.length)
            out.harbors = harbors;
    }
    if (o.pool && typeof o.pool === 'object') {
        const pool = {};
        for (const t of TERRAINS) {
            const n = o.pool[t];
            if (Number.isInteger(n) && n > 0 && n <= CUSTOM_LIMITS.pool)
                pool[t] = n;
        }
        if (Object.keys(pool).length)
            out.pool = pool;
    }
    const name = typeof o.name === 'string' ? o.name.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, CUSTOM_LIMITS.name) : '';
    out.name = name || 'My map';
    return out;
}
export const VP_RANGE = { min: 8, max: 25 };
export const DISCARD_RANGE = { min: 7, max: 20 };
export const BANK_RANGE = { min: 5, max: 60 };
export const DECK_MAX = 40;
export const PIECE_KINDS = ['outposts', 'strongholds', 'roads', 'ships', 'guards1', 'guards2', 'guards3'];
export const GUARD_KINDS = ['guards1', 'guards2', 'guards3'];
export const isGuardKind = (k) => GUARD_KINDS.includes(k);
export const DEFAULT_PIECES = { outposts: 5, strongholds: 4, roads: 15, ships: 15, guards1: 2, guards2: 2, guards3: 2 };
export const PIECE_RANGE = {
    outposts: { min: 2, max: 15 },
    strongholds: { min: 1, max: 12 },
    roads: { min: 2, max: 40 },
    ships: { min: 0, max: 40 },
    guards1: { min: 1, max: 6 },
    guards2: { min: 0, max: 6 },
    guards3: { min: 0, max: 6 },
};
export const guardLimit = (pieces, rank) => pieces[GUARD_KINDS[rank - 1]] ?? DEFAULT_PIECES[GUARD_KINDS[rank - 1]];
export const BOT_LEVELS = ['easy', 'normal', 'hard'];
export const isBotLevel = (x) => typeof x === 'string' && BOT_LEVELS.includes(x);
export const RAIDERS_VP = 13;
export const DEFAULT_RULES = {
    map: 'heartland',
    size: 'standard',
    targetVp: 10,
    discardLimit: 7,
    gentleStorm: false,
    dice: 'random',
    luckyDoubles: true,
    twoTwelve: false,
    rushMode: false,
    raiders: false,
    bankCards: 0,
    hideBank: false,
    pieces: DEFAULT_PIECES,
    devDeck: null,
    customMap: null,
};
const intIn = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
const oneOf = (v, list) => typeof v === 'string' && list.includes(v);
export function cleanRules(input, fallback = DEFAULT_RULES) {
    const o = (input && typeof input === 'object' ? input : {});
    return {
        map: oneOf(o.map, MAP_IDS) ? o.map : fallback.map,
        size: oneOf(o.size, MAP_SIZES) ? o.size : fallback.size,
        targetVp: intIn(o.targetVp, VP_RANGE.min, VP_RANGE.max) ? o.targetVp : fallback.targetVp,
        discardLimit: intIn(o.discardLimit, DISCARD_RANGE.min, DISCARD_RANGE.max) ? o.discardLimit : fallback.discardLimit,
        gentleStorm: typeof o.gentleStorm === 'boolean' ? o.gentleStorm : fallback.gentleStorm,
        dice: oneOf(o.dice, ['random', 'balanced', 'physics']) ? o.dice : fallback.dice,
        luckyDoubles: typeof (o.luckyDoubles ?? o.rushRolls) === 'boolean' ? (o.luckyDoubles ?? o.rushRolls) : fallback.luckyDoubles,
        twoTwelve: typeof o.twoTwelve === 'boolean' ? o.twoTwelve : fallback.twoTwelve,
        rushMode: typeof o.rushMode === 'boolean' ? o.rushMode : fallback.rushMode,
        raiders: typeof o.raiders === 'boolean' ? o.raiders : fallback.raiders,
        bankCards: o.bankCards === 0 || intIn(o.bankCards, BANK_RANGE.min, BANK_RANGE.max) ? o.bankCards : fallback.bankCards,
        hideBank: typeof o.hideBank === 'boolean' ? o.hideBank : fallback.hideBank,
        pieces: cleanPieces(o.pieces, fallback.pieces),
        devDeck: o.devDeck === undefined ? fallback.devDeck : cleanDeck(o.devDeck, fallback.devDeck),
        customMap: o.customMap === undefined ? fallback.customMap : cleanCustomMap(o.customMap),
    };
}
function cleanPieces(v, fallback) {
    const o = (v && typeof v === 'object' ? v : {});
    const out = { ...DEFAULT_PIECES, ...fallback };
    for (const k of PIECE_KINDS)
        if (intIn(o[k], PIECE_RANGE[k].min, PIECE_RANGE[k].max))
            out[k] = o[k];
    return out;
}
function cleanDeck(v, fallback) {
    if (v === null)
        return null;
    if (!v || typeof v !== 'object')
        return fallback;
    const o = v;
    const out = {};
    for (const c of CARD_TYPES)
        out[c] = intIn(o[c], 0, DECK_MAX) ? o[c] : 0;
    return out;
}
export const CARD_TYPES = ['scout', 'windfall', 'trailblazer', 'embargo', 'landmark'];
export const CARD_INFO = {
    scout: {
        label: 'Knight',
        icon: '🧭',
        text: 'Move the Robber (or, on sea maps, the Sea Robber) and steal 1 resource. Most Knights played (3+) earns the Warden title (+2 VP).',
    },
    windfall: { label: 'Two Resources', icon: '🎁', text: 'Take any 2 resources from the bank.' },
    trailblazer: { label: 'Two Roads', icon: '🛤️', text: 'Build 2 roads (or ships, on sea maps) for free.' },
    embargo: {
        label: 'Monopoly',
        icon: '⚓',
        text: 'Name a resource. Every opponent hands you up to 2 of it.',
    },
    landmark: { label: 'Victory Point', icon: '🗿', text: 'Worth 1 hidden victory point. Counts automatically.' },
};
export const COSTS = {
    road: { timber: 1, clay: 1 },
    ship: { timber: 1, fiber: 1 },
    outpost: { timber: 1, clay: 1, fiber: 1, grain: 1 },
    stronghold: { grain: 2, iron: 3 },
    card: { fiber: 1, grain: 1, iron: 1 },
    guard: { fiber: 1, iron: 1 },
    promote: { fiber: 1, iron: 1 },
    activate: { grain: 1 },
    palisade: { clay: 2 },
};
export const RAID = {
    track: 7,
    shipFaces: 3,
    palisades: 3,
    palisadeLimit: 2,
};
export const GOODS = ['cloth', 'steel', 'charts'];
export const emptyGoods = () => ({ cloth: 0, steel: 0, charts: 0 });
export const GOOD_INFO = {
    cloth: { label: 'Cloth', icon: '🧵', color: '#d8c39a' },
    steel: { label: 'Steel', icon: '⚙️', color: '#8d9bb0' },
    charts: { label: 'Charts', icon: '📜', color: '#c79a5b' },
};
export const GOOD_FROM = { fiber: 'cloth', iron: 'steel', timber: 'charts' };
export const TRADE_CARDS = [...RESOURCES, ...GOODS];
export const emptyDeal = () => Object.fromEntries(TRADE_CARDS.map((x) => [x, 0]));
export const HALLS = ['harbor', 'watch', 'lore'];
export const emptyHalls = () => ({ harbor: 0, watch: 0, lore: 0 });
export const HALL_INFO = {
    harbor: { label: 'Harbor Hall', icon: '⚖️', good: 'cloth', color: '#e3b93f', ability: 'Bank trades cost 3:1 for resources and 2:1 for goods.' },
    watch: { label: 'Watch Hall', icon: '🗼', good: 'steel', color: '#5b8fd6', ability: 'Your knights can reach rank 3.' },
    lore: { label: 'Lore Hall', icon: '📚', good: 'charts', color: '#4fb07a', ability: 'A roll that brings you nothing (not a 7) lets you pick 1 resource.' },
};
export const HALL = {
    max: 5,
    ability: 3,
    crownAt: 4,
    crownVp: 2,
    hand: 4,
};
export const hallDrawTop = (level) => (level > 0 ? Math.min(6, level + 1) : 0);
export const HALL_CARDS = [
    'peddler',
    'levy',
    'wharf',
    'broker',
    'convoy',
    'bazaar',
    'caravan',
    'tribute',
    'dues',
    'charter',
    'stormcaller',
    'turncoat',
    'envoy',
    'ambush',
    'unrest',
    'informer',
    'rally',
    'feast',
    'muster',
    'drill',
    'signal',
    'banner',
    'omen',
    'scaffold',
    'tinkerer',
    'canals',
    'shafts',
    'blueprints',
    'forge',
    'scholar',
    'masonry',
    'assay',
    'harvest',
    'observatory',
];
export const HALL_CARD_INFO = {
    peddler: {
        hall: 'harbor',
        label: 'Peddler',
        icon: '🛒',
        text: 'Put the peddler on a land tile beside your buildings: you trade its resource 2:1 while it stays (on a gold tile, one resource you pick), and it is worth 1 VP while you hold it.',
        count: 6,
        target: 'hex',
    },
    levy: { hall: 'harbor', label: 'Monopoly', icon: '🧾', text: 'Name a resource: every opponent gives you 2 of it, if they have them.', count: 4, pick: 'resource' },
    wharf: {
        hall: 'harbor',
        label: 'Busy Wharf',
        icon: '📦',
        text: 'Every opponent holding goods swaps with you: you choose 1 of your resources to give each of them, and they give you 1 good (the one they hold most of).',
        count: 2,
        pick: 'swaps',
    },
    broker: { hall: 'harbor', label: 'Broker', icon: '🤝', text: 'Pick an opponent with more points than you: take 2 of their cards (resources or goods) at random.', count: 2, pick: 'player' },
    convoy: { hall: 'harbor', label: 'Convoy', icon: '⛵', text: 'Name a resource or a good: for the rest of your turn the bank takes it 2:1.', count: 2, pick: 'trade' },
    bazaar: { hall: 'harbor', label: 'Bazaar', icon: '🏺', text: 'Name a good: every opponent gives you 1 of it, if they have one.', count: 2, pick: 'good' },
    caravan: { hall: 'harbor', label: 'Caravan', icon: '🐫', text: 'Take 1 of each good.', count: 1 },
    tribute: { hall: 'harbor', label: 'Tribute', icon: '💰', text: 'Every opponent holding more cards than you gives you 1 of them at random.', count: 1 },
    dues: { hall: 'harbor', label: 'Harbor Dues', icon: '🏷️', text: 'Pick 1 resource for each harbor you have settled (at least 1, at most 3).', count: 1 },
    charter: { hall: 'harbor', label: 'Golden Charter', icon: '🏅', text: 'Worth 1 victory point, shown at once.', count: 1, vp: true },
    stormcaller: { hall: 'watch', label: 'Plunder', icon: '💰', text: 'Move the Robber, then take 1 card at random from everyone beside it.', count: 2 },
    turncoat: {
        hall: 'watch',
        label: 'Turncoat',
        icon: '🎭',
        text: 'Pick an opponent’s knight: it leaves them, and a knight of yours of the same rank joins you for free on a corner your roads reach.',
        count: 2,
        target: 'foeGuard',
    },
    envoy: {
        hall: 'watch',
        label: 'Envoy',
        icon: '🕊️',
        text: 'Remove a road with an open end (no building, knight, road or ship of its owner’s at one end). If it is yours, build it again for free.',
        count: 2,
        target: 'openRoad',
    },
    ambush: {
        hall: 'watch',
        label: 'Ambush',
        icon: '🗡️',
        text: 'Drive off an opponent’s knight standing on a corner your roads or ships touch: it flees down its owner’s roads, or goes home.',
        count: 2,
        target: 'foeGuardNear',
    },
    unrest: { hall: 'watch', label: 'Unrest', icon: '🔥', text: 'Every opponent with at least as many points as you discards half of their cards.', count: 2 },
    informer: { hall: 'watch', label: 'Informer', icon: '🕵️', text: 'Pick an opponent and look through their hall cards: take the one you want.', count: 3, pick: 'player' },
    rally: { hall: 'watch', label: 'Rally', icon: '📯', text: 'Ready all your knights for free.', count: 2 },
    feast: { hall: 'watch', label: 'Feast', icon: '🍷', text: 'Every opponent with more points than you gives you 2 cards (the ones they hold most of).', count: 2 },
    muster: { hall: 'watch', label: 'Muster', icon: '🪖', text: 'Recruit a knight for free.', count: 1, target: 'guardSpot' },
    drill: { hall: 'watch', label: 'Drill', icon: '🎖️', text: 'Promote one of your knights for free.', count: 1, target: 'promote' },
    signal: { hall: 'watch', label: 'Signal Fire', icon: '🏮', text: 'The raider fleet falls back 2 steps.', count: 1 },
    banner: { hall: 'watch', label: 'Hero’s Banner', icon: '🚩', text: 'Worth 1 victory point, shown at once.', count: 1, vp: true },
    omen: { hall: 'lore', label: 'Alchemist', icon: '🔮', text: 'Play before you roll: choose what the two dice show. The event die rolls as usual.', count: 2, pick: 'dice', beforeRoll: true },
    scaffold: { hall: 'lore', label: 'Scaffold', icon: '🏗️', text: 'Raise one of your halls a level for 1 good less.', count: 2, pick: 'hall' },
    tinkerer: { hall: 'lore', label: 'Tinkerer', icon: '🔧', text: 'Swap the numbers of 2 tiles (not a 2, 12, 6 or 8).', count: 2, target: 'twoHexes' },
    canals: { hall: 'lore', label: 'Canals', icon: '💧', text: 'Take 2 wheat for each wheat field beside your settlements and cities.', count: 2 },
    shafts: { hall: 'lore', label: 'Deep Shafts', icon: '🪨', text: 'Take 2 iron for each iron ridge beside your settlements and cities.', count: 2 },
    blueprints: { hall: 'lore', label: 'Blueprints', icon: '📘', text: 'Turn one of your settlements into a city for 2 iron and 1 wheat.', count: 2, target: 'outpost' },
    forge: { hall: 'lore', label: 'Forge', icon: '🔨', text: 'Promote 2 of your knights one rank each, for free.', count: 2 },
    scholar: { hall: 'lore', label: 'Surveyors', icon: '📐', text: 'Build 2 roads (or ships, on sea maps) for free.', count: 2 },
    masonry: { hall: 'lore', label: 'Masonry', icon: '⚒️', text: 'Build a wall around one of your cities for free.', count: 1, target: 'wallSpot' },
    assay: { hall: 'lore', label: 'Assay', icon: '⚗️', text: 'Pick 1 resource for each city you own.', count: 1 },
    harvest: { hall: 'lore', label: 'Harvest', icon: '🌻', text: 'Pick one of your cities: every tile around it pays you 1 of its resource.', count: 1, target: 'city' },
    observatory: { hall: 'lore', label: 'Observatory', icon: '🔭', text: 'Worth 1 victory point, shown at once.', count: 1, vp: true },
};
export const emptyStats = () => ({
    produced: emptyRes(),
    received: 0,
    stolen: 0,
    lost: 0,
    discarded: 0,
    bankTrades: 0,
    playerTrades: 0,
    cardsBought: 0,
    cardsPlayed: 0,
    hallCardsPlayed: 0,
    rolls: 0,
    sevens: 0,
    built: { road: 0, ship: 0, outpost: 0, stronghold: 0, guard: 0 },
    goods: 0,
});
