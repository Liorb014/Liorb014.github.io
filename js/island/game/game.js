import { assembleBoard, paysOn, tokenLabel } from './board.js';
import { describeRes, logTextEn } from './log-text.js';
import { buildMap, customProblems, customSpec, effectiveSize } from './maps.js';
import { makeRng, randInt, rngPosition, shuffle } from './rng.js';
import { cleanHand, cleanShake, diceThrown, EVENT_DIE, throwDice } from './dice3d.js';
import { CARD_INFO, CARD_TYPES, COSTS, DEFAULT_RULES, GOODS, GOOD_FROM, GOOD_INFO, GUARD_KINDS, HALL, HALLS, HALL_CARDS, HALL_CARD_INFO, HALL_INFO, RAID, RESOURCES, RESOURCE_INFO, TWO_TWELVE, cleanRules, emptyGoods, emptyHalls, emptyRes, emptyStats, guardLimit, hallDrawTop, isBotLevel, isResource, TRADE_CARDS, emptyDeal, } from './types.js';
export { describeRes };
export const LONGEST_ROAD_MIN = 5;
export const WARDEN_MIN = 3;
export const GENTLE_STORM_VP = 2;
const LOG_SYNC = 120;
const DICE_RESHUFFLE_AT = 5;
export const BLUEPRINT_COST = { iron: 2, grain: 1 };
const FIXED_NUMBERS = [2, 12, 6, 8, TWO_TWELVE];
export function bankSize(players, targetVp) {
    return 19 + (players > 4 ? 5 : 0) + (targetVp > 15 ? 5 : 0);
}
export function deckCounts(players, targetVp) {
    const counts = {};
    for (const c of CARD_TYPES)
        counts[c] = 0;
    for (const c of buildDeck(players, targetVp))
        counts[c]++;
    return counts;
}
function buildDeck(players, targetVp) {
    const big = players > 4;
    const set = [
        ...Array(big ? 20 : 14).fill('scout'),
        ...Array(big ? 3 : 2).fill('windfall'),
        ...Array(big ? 3 : 2).fill('trailblazer'),
        ...Array(big ? 3 : 2).fill('embargo'),
        ...Array(5).fill('landmark'),
    ];
    return targetVp > 15 ? [...set, ...set] : set;
}
export class GameError extends Error {
}
const RUSH_ACTIONS = new Set([
    'buildRoad',
    'buildShip',
    'buildOutpost',
    'buildStronghold',
    'buyCard',
    'bankTrade',
    'offerTrade',
    'confirmTrade',
    'cancelTrade',
    'playCard',
    'recruitGuard',
    'promoteGuard',
    'activateGuard',
    'buildPalisade',
    'raiseHall',
    'playHallCard',
    'chaseStorm',
]);
const STEP_HALL_CARDS = new Set(['stormcaller', 'envoy', 'unrest', 'informer', 'scholar', 'omen']);
const OFF_TURN_CARDS = new Set(['windfall', 'embargo']);
function check(cond, msg) {
    if (!cond)
        throw new GameError(msg);
}
export const resCount = (m) => RESOURCES.reduce((s, r) => s + (m[r] ?? 0), 0);
export const handSize = (p) => p.handCount ?? resCount(p.hand) + goodsCount(p.goods);
export const cardTotal = (p) => p.cardCount ?? p.cards.length + p.freshCards.length;
export const landmarks = (p) => [...p.cards, ...p.freshCards].filter((c) => c === 'landmark').length;
export const goodsCount = (m) => GOODS.reduce((s, g) => s + (m[g] ?? 0), 0);
export const isGood = (x) => typeof x === 'string' && GOODS.includes(x);
export const hallCardTotal = (p) => p.hallCardCount ?? p.hallCards.length;
export function hallDeck(hall) {
    return HALL_CARDS.filter((c) => HALL_CARD_INFO[c].hall === hall).flatMap((c) => Array(HALL_CARD_INFO[c].count).fill(c));
}
const noCrowns = () => ({ harbor: null, watch: null, lore: null });
function revealOnBoard(board, r) {
    const h = board.hexes[r.hex];
    if (!h || h.kind !== 'fog')
        return;
    h.kind = r.terrain ? 'land' : 'sea';
    h.terrain = r.terrain;
    h.number = r.number;
}
const isInt = (n) => typeof n === 'number' && Number.isInteger(n);
function indexArg(n, length, what) {
    check(isInt(n) && n >= 0 && n < length, `Unknown ${what}`);
    return n;
}
function resArg(r) {
    check(typeof r === 'string' && RESOURCES.includes(r), 'Unknown resource');
    return r;
}
function cardArg(c) {
    check(typeof c === 'string' && Object.hasOwn(CARD_INFO, c), 'Unknown card');
    return c;
}
function dealArg(m) {
    const out = emptyDeal();
    if (!m || typeof m !== 'object')
        return out;
    for (const x of TRADE_CARDS) {
        const v = m[x];
        if (v === undefined)
            continue;
        check(isInt(v) && v >= 0 && v <= 99, 'Bad resource amount');
        out[x] = v;
    }
    return out;
}
export const dealCount = (m) => TRADE_CARDS.reduce((s, x) => s + (m[x] ?? 0), 0);
const held = (p, x) => (isGood(x) ? p.goods[x] : p.hand[x]);
function resMapArg(m) {
    const out = emptyRes();
    if (!m || typeof m !== 'object')
        return out;
    for (const r of RESOURCES) {
        const v = m[r];
        if (v === undefined)
            continue;
        check(isInt(v) && v >= 0 && v <= 99, 'Bad resource amount');
        out[r] = v;
    }
    return out;
}
function hallArg(h) {
    check(typeof h === 'string' && HALLS.includes(h), 'Unknown hall');
    return h;
}
function hallCardArg(c) {
    check(typeof c === 'string' && Object.hasOwn(HALL_CARD_INFO, c), 'Unknown card');
    return c;
}
function paramsArg(p) {
    if (!p || typeof p !== 'object')
        return {};
    const o = p;
    const out = {};
    if (o.resources !== undefined) {
        check(Array.isArray(o.resources) && o.resources.length === 2, 'Choose two resources');
        out.resources = [resArg(o.resources[0]), resArg(o.resources[1])];
    }
    if (o.resource !== undefined)
        out.resource = resArg(o.resource);
    return out;
}
function goodsMapArg(m) {
    const out = emptyGoods();
    if (!m || typeof m !== 'object')
        return out;
    for (const g of GOODS) {
        const v = m[g];
        if (v === undefined)
            continue;
        check(isInt(v) && v >= 0 && v <= 99, 'Bad amount');
        out[g] = v;
    }
    return out;
}
function hallParamsArg(p, size) {
    if (p === undefined || p === null)
        return {};
    check(typeof p === 'object', 'Bad card choice');
    const o = p;
    const out = {};
    if (o.vertex2 !== undefined)
        out.vertex2 = indexArg(o.vertex2, size.vertices, 'corner');
    if (o.edge !== undefined)
        out.edge = indexArg(o.edge, size.edges, 'edge');
    if (o.hexes !== undefined) {
        check(Array.isArray(o.hexes) && o.hexes.length >= 1 && o.hexes.length <= 2, 'Bad tiles');
        out.hexes = o.hexes.map((h) => indexArg(h, size.hexes, 'tile'));
    }
    if (o.player !== undefined)
        out.player = indexArg(o.player, size.players, 'player');
    if (o.res !== undefined)
        out.res = resArg(o.res);
    if (o.good !== undefined) {
        check(isGood(o.good), 'Unknown good');
        out.good = o.good;
    }
    if (o.trade !== undefined) {
        check(isGood(o.trade) || RESOURCES.includes(o.trade), 'Unknown card');
        out.trade = o.trade;
    }
    if (o.hall !== undefined)
        out.hall = hallArg(o.hall);
    if (o.gives !== undefined) {
        const gv = o.gives;
        check(Array.isArray(gv) && gv.length === size.players, 'Bad swaps');
        out.gives = gv.map((r) => (r === null ? null : resArg(r)));
    }
    if (o.dice !== undefined) {
        const d = o.dice;
        check(Array.isArray(d) && d.length === 2 && d.every((x) => isInt(x) && x >= 1 && x <= 6), 'Bad dice');
        out.dice = [d[0], d[1]];
    }
    return out;
}
function mostOf(keys, m) {
    return keys.reduce((best, k) => (m[k] > 0 && (best === null || m[k] > m[best]) ? k : best), null);
}
export class Game {
    board;
    players;
    rules;
    seed;
    bankStart;
    buildings;
    roads;
    ships;
    guards;
    palisades;
    raidTrack = 0;
    raids = 0;
    eventShip = null;
    eventHall = null;
    crowns = noCrowns();
    hallDecks = { harbor: [], watch: [], lore: [] };
    peddler = null;
    convoy = null;
    sweep = false;
    discardFor = 'storm';
    numbers = [];
    freeRoadsBy = null;
    informerFrom = null;
    revealed = [];
    storm;
    maelstrom = null;
    raider = 'storm';
    chasing = false;
    stormBy = null;
    stepBy = null;
    phase = 'setup';
    current;
    turn = 0;
    setupOrder;
    setupIndex = 0;
    setupStage = 'outpost';
    setupVertex = null;
    dice = null;
    lastThrow = null;
    lastRoller = null;
    hasRolled = false;
    cardPlayed = false;
    offTurnPlayed = [];
    pendingDiscard;
    freeRoads = 0;
    deck;
    bank;
    longestRoadHolder = null;
    wardenHolder = null;
    winner = null;
    log = [];
    rollCounts = Array(13).fill(0);
    lastGains;
    tradeOffer = null;
    stats;
    rng;
    listeners = new Set();
    logSeq = 0;
    tradeSeq = 0;
    hiddenDeckCount = null;
    hiddenHallCounts = null;
    fogHidden;
    diceDeck = [];
    hexAdj;
    constructor(opts, board) {
        check(opts.players.length >= 2 && opts.players.length <= 6, 'A game needs 2 to 6 players');
        const n = opts.players.length;
        this.rules = cleanRules(opts, DEFAULT_RULES);
        this.seed = opts.seed ?? Math.floor(Math.random() * 2 ** 31);
        this.rng = makeRng(this.seed);
        if (board) {
            this.board = board;
            this.fogHidden = new Map();
        }
        else {
            let built;
            if (this.rules.map === 'custom') {
                const problems = customProblems(this.rules.customMap, n);
                check(problems.length === 0, problems[0]);
                built = assembleBoard(customSpec(this.rules.customMap, this.rng), this.rng, { twoTwelve: this.rules.twoTwelve });
            }
            else {
                built = buildMap(this.rules.map, effectiveSize(this.rules.size, n), this.rng, { twoTwelve: this.rules.twoTwelve });
            }
            this.board = built.board;
            this.fogHidden = built.fog;
        }
        this.hexAdj = this.board.hexes.map(() => []);
        for (const e of this.board.edges) {
            if (e.hexes.length !== 2)
                continue;
            const [a, b] = e.hexes;
            this.hexAdj[a].push(b);
            this.hexAdj[b].push(a);
        }
        const pieces = this.rules.pieces;
        const raiders = this.rules.raiders;
        this.players = opts.players.map((p, id) => ({
            id,
            name: p.name,
            color: p.color,
            isBot: p.isBot,
            ...(isBotLevel(p.level) ? { level: p.level } : {}),
            hand: emptyRes(),
            cards: [],
            freshCards: [],
            scoutsPlayed: 0,
            roadsLeft: pieces.roads,
            shipsLeft: this.board.seafaring ? pieces.ships : 0,
            outpostsLeft: pieces.outposts,
            strongholdsLeft: pieces.strongholds,
            guardsLeft: raiders ? GUARD_KINDS.reduce((n, k) => n + pieces[k], 0) : 0,
            palisadesLeft: raiders ? RAID.palisades : 0,
            defender: 0,
            longestRoad: 0,
            homeHexes: [],
            landfalls: [],
            goldOwed: 0,
            pickFrom: null,
            hallDrop: 0,
            goods: emptyGoods(),
            halls: emptyHalls(),
            hallCards: [],
            honors: 0,
        }));
        this.buildings = Array(this.board.vertices.length).fill(null);
        this.guards = Array(this.board.vertices.length).fill(null);
        this.palisades = Array(this.board.vertices.length).fill(false);
        this.roads = Array(this.board.edges.length).fill(null);
        this.ships = Array(this.board.edges.length).fill(null);
        const land = this.board.hexes.filter((h) => h.kind === 'land');
        this.storm = (land.find((h) => h.terrain === 'wasteland') ?? land[0]).id;
        this.pendingDiscard = Array(n).fill(0);
        this.lastGains = this.players.map(() => emptyRes());
        this.stats = this.players.map(() => emptyStats());
        const deck = this.rules.devDeck;
        const devCards = shuffle(deck ? CARD_TYPES.flatMap((c) => Array(deck[c]).fill(c)) : buildDeck(n, this.rules.targetVp), this.rng);
        this.deck = raiders ? [] : devCards;
        this.bankStart = this.rules.bankCards || bankSize(n, this.rules.targetVp);
        this.bank = { timber: this.bankStart, clay: this.bankStart, fiber: this.bankStart, grain: this.bankStart, iron: this.bankStart };
        const first = randInt(this.rng, n);
        const order = Array.from({ length: n }, (_, i) => (first + i) % n);
        this.setupOrder = [...order, ...[...order].reverse()];
        this.current = this.setupOrder[0];
        if (raiders)
            for (const h of HALLS)
                this.hallDecks[h] = shuffle(hallDeck(h), this.rng);
        this.addLog('info', 'placesFirst', { name: this.players[first].name });
    }
    get targetVp() {
        return this.rules.targetVp;
    }
    get luckyDoubles() {
        return this.rules.luckyDoubles;
    }
    subscribe(fn) {
        this.listeners.add(fn);
        return () => this.listeners.delete(fn);
    }
    emit() {
        if (this.phase === 'steal' && !this.stealTargets().some((o) => handSize(this.players[o]) > 0))
            this.robberDone();
        for (const fn of this.listeners)
            fn();
    }
    addLog(kind, k, p = {}, player, secret) {
        const turn = this.phase === 'setup' ? 0 : this.turn;
        this.log.push({ id: ++this.logSeq, text: logTextEn(k, p), kind, player, k, p, ...(secret ? { secret } : {}), turn, turnOf: this.current });
        if (this.log.length > 300)
            this.log.shift();
    }
    announce(k, p = {}, player) {
        this.addLog('info', k, p, player);
        this.emit();
    }
    snapshot(viewer) {
        const reveal = viewer === null || this.phase === 'over';
        return {
            rules: { ...this.rules, customMap: null },
            players: this.players.map((p) => reveal || p.id === viewer
                ? p
                : {
                    ...p,
                    hand: emptyRes(),
                    goods: emptyGoods(),
                    cards: [],
                    freshCards: [],
                    hallCards: this.phase === 'informer' && p.id === this.informerFrom && viewer === this.mover ? p.hallCards : [],
                    handCount: resCount(p.hand) + goodsCount(p.goods),
                    cardCount: p.cards.length + p.freshCards.length,
                    hallCardCount: p.hallCards.length,
                }),
            buildings: this.buildings,
            roads: this.roads,
            ships: this.ships,
            guards: this.guards,
            palisades: this.palisades,
            raidTrack: this.raidTrack,
            raids: this.raids,
            eventShip: this.eventShip,
            eventHall: this.eventHall,
            crowns: this.crowns,
            hallDeckCounts: { harbor: this.hallDeckSize('harbor'), watch: this.hallDeckSize('watch'), lore: this.hallDeckSize('lore') },
            peddler: this.peddler,
            convoy: this.convoy,
            sweep: this.sweep,
            discardFor: this.discardFor,
            numbers: this.numbers,
            freeRoadsBy: this.freeRoadsBy,
            informerFrom: this.informerFrom,
            revealed: this.revealed,
            storm: this.storm,
            maelstrom: this.maelstrom,
            raider: this.raider,
            chasing: this.chasing,
            stormBy: this.stormBy,
            stepBy: this.stepBy,
            phase: this.phase,
            current: this.current,
            turn: this.turn,
            setupOrder: this.setupOrder,
            setupIndex: this.setupIndex,
            setupStage: this.setupStage,
            setupVertex: this.setupVertex,
            dice: this.dice,
            lastRoller: this.lastRoller,
            hasRolled: this.hasRolled,
            cardPlayed: this.cardPlayed,
            offTurnPlayed: this.offTurnPlayed,
            pendingDiscard: this.pendingDiscard,
            freeRoads: this.freeRoads,
            deckCount: this.deckSize,
            bank: this.bank,
            longestRoadHolder: this.longestRoadHolder,
            wardenHolder: this.wardenHolder,
            winner: this.winner,
            log: this.log.slice(-LOG_SYNC).map((e) => {
                if (!e.secret || viewer === null || e.secret.to.includes(viewer))
                    return e;
                const { secret: _hidden, ...rest } = e;
                return rest;
            }),
            rollCounts: this.rollCounts,
            lastGains: this.lastGains,
            tradeOffer: this.tradeOffer,
            stats: this.stats,
        };
    }
    applySnapshot(s) {
        this.rules = s.rules;
        this.players.splice(0, this.players.length, ...s.players);
        this.buildings = s.buildings;
        this.roads = s.roads;
        this.ships = s.ships;
        this.guards = s.guards ?? this.guards;
        this.palisades = s.palisades ?? this.palisades;
        this.raidTrack = s.raidTrack ?? 0;
        this.raids = s.raids ?? 0;
        this.eventShip = s.eventShip ?? null;
        this.eventHall = s.eventHall ?? null;
        this.crowns = s.crowns ?? noCrowns();
        this.hallDecks = { harbor: [], watch: [], lore: [] };
        this.hiddenHallCounts = s.hallDeckCounts ?? { harbor: 0, watch: 0, lore: 0 };
        this.peddler = s.peddler ?? null;
        this.convoy = s.convoy ?? null;
        this.sweep = s.sweep ?? false;
        this.discardFor = s.discardFor ?? 'storm';
        this.freeRoadsBy = s.freeRoadsBy ?? null;
        this.informerFrom = s.informerFrom ?? null;
        this.numbers = s.numbers ?? [];
        for (const [h, n] of this.numbers)
            this.board.hexes[h].number = n;
        for (const r of s.revealed)
            revealOnBoard(this.board, r);
        this.revealed = s.revealed;
        this.storm = s.storm;
        this.maelstrom = s.maelstrom;
        this.raider = s.raider;
        this.chasing = s.chasing ?? false;
        this.stormBy = s.stormBy ?? null;
        this.stepBy = s.stepBy ?? null;
        this.phase = s.phase;
        this.current = s.current;
        this.turn = s.turn;
        this.setupOrder = s.setupOrder;
        this.setupIndex = s.setupIndex;
        this.setupStage = s.setupStage;
        this.setupVertex = s.setupVertex;
        this.dice = s.dice;
        this.lastRoller = s.lastRoller;
        this.hasRolled = s.hasRolled;
        this.cardPlayed = s.cardPlayed;
        this.offTurnPlayed = s.offTurnPlayed ?? [];
        this.pendingDiscard = s.pendingDiscard;
        this.freeRoads = s.freeRoads;
        this.deck = [];
        this.hiddenDeckCount = s.deckCount;
        this.bank = s.bank;
        this.longestRoadHolder = s.longestRoadHolder;
        this.wardenHolder = s.wardenHolder;
        this.winner = s.winner;
        this.log = s.log;
        this.rollCounts = s.rollCounts;
        this.lastGains = s.lastGains;
        this.tradeOffer = s.tradeOffer;
        this.stats = s.stats ?? this.stats;
        this.emit();
    }
    static fromSnapshot(board, s) {
        const players = s.players.map((p) => ({ name: p.name, color: p.color, isBot: p.isBot }));
        const g = new Game({ ...s.rules, players, seed: 1 }, board);
        g.applySnapshot(s);
        return g;
    }
    save() {
        const { listeners: _listeners, rng: _rng, fogHidden: _fog, hexAdj: _adj, lastThrow: _throw, ...state } = this;
        return { state, fog: [...this.fogHidden], rng: rngPosition(this.rng) };
    }
    static restore(save) {
        const s = save.state;
        const players = s.players.map((p) => ({ name: p.name, color: p.color, isBot: p.isBot }));
        const g = new Game({ ...s.rules, players, seed: s.seed }, s.board);
        const fresh = { players: g.players, stats: g.stats };
        Object.assign(g, save.state, {
            players: s.players.map((p, i) => ({ ...fresh.players[i], ...p })),
            stats: s.stats ? s.stats.map((st, i) => ({ ...fresh.stats[i], ...st })) : fresh.stats,
        });
        g.fogHidden = new Map(save.fog);
        g.rng = makeRng(save.rng ?? Math.floor(Math.random() * 2 ** 31));
        return g;
    }
    apply(pid, a) {
        indexArg(pid, this.players.length, 'player');
        check(a && typeof a === 'object' && typeof a.type === 'string', 'Bad action');
        const anyTime = a.type === 'discard' || a.type === 'respondTrade' || a.type === 'takeGold' || a.type === 'dropHallCard';
        const rush = this.rules.rushMode && RUSH_ACTIONS.has(a.type);
        if (a.type === 'moveStorm' || a.type === 'steal' || a.type === 'takeInformerCard' || a.type === 'endFreeRoads')
            check(pid === this.mover, 'Wait for your turn');
        else if (!anyTime && !rush)
            check(pid === this.current, 'Wait for your turn');
        const { vertices, edges, hexes } = this.board;
        const n = this.players.length;
        const corner = (v) => indexArg(v, vertices.length, 'corner');
        switch (a.type) {
            case 'placeSetupOutpost':
                return this.placeSetupOutpost(corner(a.vertex));
            case 'placeSetupRoad':
                return this.placeSetupRoad(indexArg(a.edge, edges.length, 'edge'));
            case 'placeSetupShip':
                return this.placeSetupShip(indexArg(a.edge, edges.length, 'edge'));
            case 'roll':
                this.roll(undefined, cleanShake(a.shake), cleanHand(a.hand, diceThrown(this.rules.raiders)));
                return;
            case 'discard':
                return this.discard(pid, resMapArg(a.resources), goodsMapArg(a.goods));
            case 'moveStorm':
                return this.moveStorm(indexArg(a.hex, hexes.length, 'tile'));
            case 'steal':
                return this.steal(indexArg(a.target, n, 'player'));
            case 'buildRoad':
                return this.buildRoad(indexArg(a.edge, edges.length, 'edge'), pid);
            case 'buildShip':
                return this.buildShip(indexArg(a.edge, edges.length, 'edge'), pid);
            case 'buildOutpost':
                return this.buildOutpost(corner(a.vertex), pid);
            case 'buildStronghold':
                return this.buildStronghold(corner(a.vertex), pid);
            case 'buyCard':
                this.buyCard(pid);
                return;
            case 'takeGold':
                return this.takeGold(pid, resMapArg(a.resources));
            case 'playCard':
                return this.playCard(cardArg(a.card), paramsArg(a.params), pid);
            case 'bankTrade':
                return this.bankTrade(this.tradeArg(a.give), this.tradeArg(a.get), pid);
            case 'offerTrade':
                return this.offerTrade(dealArg(a.give), dealArg(a.get), pid);
            case 'respondTrade':
                return this.respondTrade(pid, a.accept === true);
            case 'confirmTrade':
                return this.confirmTrade(indexArg(a.with, n, 'player'), pid);
            case 'cancelTrade':
                return this.cancelTrade(pid);
            case 'recruitGuard':
                return this.recruitGuard(corner(a.vertex), pid);
            case 'promoteGuard':
                return this.promoteGuard(corner(a.vertex), pid);
            case 'activateGuard':
                return this.activateGuard(corner(a.vertex), pid);
            case 'chaseStorm':
                return this.chaseStorm(corner(a.vertex), pid);
            case 'buildPalisade':
                return this.buildPalisade(corner(a.vertex), pid);
            case 'raiseHall':
                return this.raiseHall(hallArg(a.hall), pid);
            case 'playHallCard':
                return this.playHallCard(hallCardArg(a.card), a.vertex === undefined ? undefined : corner(a.vertex), hallParamsArg(a.params, { vertices: vertices.length, edges: edges.length, hexes: hexes.length, players: n }), pid);
            case 'takeInformerCard':
                return this.takeInformerCard(hallCardArg(a.card));
            case 'dropHallCard':
                return this.dropHallCard(pid, hallCardArg(a.card));
            case 'endFreeRoads':
                return this.endFreeRoads();
            case 'endTurn':
                return this.endTurn();
            default:
                throw new GameError('Unknown action');
        }
    }
    get currentPlayer() {
        return this.players[this.current];
    }
    get deckSize() {
        return this.hiddenDeckCount ?? this.deck.length;
    }
    hallDeckSize(hall) {
        return this.hiddenHallCounts?.[hall] ?? this.hallDecks[hall].length;
    }
    tradeArg(x) {
        if (this.rules.raiders && isGood(x))
            return x;
        return resArg(x);
    }
    crownsOf(pid) {
        return HALLS.filter((h) => this.crowns[h] === pid).length;
    }
    publicVp(pid) {
        let vp = 0;
        for (const b of this.buildings)
            if (b && b.owner === pid)
                vp += b.type === 'stronghold' ? 2 : 1;
        if (this.longestRoadHolder === pid)
            vp += 2;
        if (this.wardenHolder === pid)
            vp += 2;
        const p = this.players[pid];
        return vp + p.landfalls.length + p.defender + p.honors + this.crownsOf(pid) * HALL.crownVp + (this.peddler?.owner === pid ? 1 : 0);
    }
    vp(pid) {
        return this.publicVp(pid) + landmarks(this.players[pid]);
    }
    vpBreakdown(pid) {
        let outposts = 0;
        let strongholds = 0;
        for (const b of this.buildings) {
            if (!b || b.owner !== pid)
                continue;
            if (b.type === 'stronghold')
                strongholds += 2;
            else
                outposts += 1;
        }
        const p = this.players[pid];
        return {
            outposts,
            strongholds,
            landmarks: landmarks(p),
            longestRoad: this.longestRoadHolder === pid ? 2 : 0,
            warden: this.wardenHolder === pid ? 2 : 0,
            landfalls: p.landfalls.length,
            defender: p.defender,
            crowns: this.crownsOf(pid) * HALL.crownVp,
            honors: p.honors,
            peddler: this.peddler?.owner === pid ? 1 : 0,
            total: this.vp(pid),
        };
    }
    mayBuild(pid) {
        if (this.rules.rushMode)
            return this.phase !== 'setup' && this.phase !== 'over' && !(this.phase === 'discard' && this.pendingDiscard[pid] > 0);
        return pid === this.current && this.phase === 'main';
    }
    rollsAlone() {
        const p = this.currentPlayer;
        if (this.rules.raiders && p.hallCards.some((c) => HALL_CARD_INFO[c].beforeRoll))
            return false;
        return this.rules.rushMode && (this.rules.dice !== 'physics' || p.isBot);
    }
    tradeOpen() {
        if (this.phase === 'main')
            return true;
        return this.rules.rushMode && this.phase !== 'setup' && this.phase !== 'over' && this.phase !== 'discard';
    }
    mayOffer(pid) {
        return this.mayBuild(pid);
    }
    canAfford(pid, kind) {
        const hand = this.players[pid].hand;
        const cost = COSTS[kind];
        return RESOURCES.every((r) => hand[r] >= (cost[r] ?? 0));
    }
    discardLimitFor(pid) {
        let walls = 0;
        this.palisades.forEach((w, v) => {
            if (w && this.buildings[v]?.owner === pid)
                walls++;
        });
        return this.rules.discardLimit + walls * RAID.palisadeLimit;
    }
    isLand(h) {
        return this.board.hexes[h].kind === 'land';
    }
    vertexOnLand(v) {
        return this.board.vertices[v].hexes.some((h) => this.isLand(h));
    }
    edgeOnLand(e) {
        return this.board.edges[e].hexes.some((h) => this.isLand(h));
    }
    edgeOnSea(e) {
        return this.board.edges[e].hexes.some((h) => this.board.hexes[h].kind === 'sea');
    }
    edgeTaken(e) {
        return this.roads[e] !== null || this.ships[e] !== null;
    }
    blockedFor(pid, v) {
        const b = this.buildings[v];
        const g = this.guards[v];
        return (!!b && b.owner !== pid) || (!!g && g.owner !== pid);
    }
    isOpenCorner(v) {
        if (this.buildings[v] || this.guards[v] || !this.vertexOnLand(v))
            return false;
        return this.board.vertices[v].neighbors.every((n) => !this.buildings[n]);
    }
    setupSpots() {
        const open = this.board.vertices.filter((v) => this.isOpenCorner(v.id));
        const home = open.filter((v) => v.hexes.some((h) => this.isLand(h) && this.board.hexes[h].home));
        return (home.length ? home : open).map((v) => v.id);
    }
    reaches(pid, v) {
        return this.board.vertices[v].edges.some((e) => this.roads[e] === pid || this.ships[e] === pid);
    }
    canPlaceOutpost(pid, v, setup = this.phase === 'setup') {
        if (setup)
            return this.setupSpots().includes(v);
        if (!this.isOpenCorner(v))
            return false;
        return this.reaches(pid, v);
    }
    canPlaceRoad(pid, e) {
        if (this.edgeTaken(e) || !this.edgeOnLand(e))
            return false;
        const edge = this.board.edges[e];
        if (this.phase === 'setup')
            return edge.a === this.setupVertex || edge.b === this.setupVertex;
        for (const v of [edge.a, edge.b]) {
            const b = this.buildings[v];
            if (b && b.owner === pid)
                return true;
            if (this.blockedFor(pid, v))
                continue;
            if (this.board.vertices[v].edges.some((o) => o !== e && this.roads[o] === pid))
                return true;
        }
        return false;
    }
    canPlaceShip(pid, e) {
        if (!this.board.seafaring || this.edgeTaken(e) || !this.edgeOnSea(e))
            return false;
        const edge = this.board.edges[e];
        if (this.maelstrom !== null && edge.hexes.includes(this.maelstrom))
            return false;
        if (this.phase === 'setup')
            return edge.a === this.setupVertex || edge.b === this.setupVertex;
        for (const v of [edge.a, edge.b]) {
            const b = this.buildings[v];
            if (b && b.owner === pid)
                return true;
            if (this.blockedFor(pid, v))
                continue;
            if (this.board.vertices[v].edges.some((o) => o !== e && this.ships[o] === pid))
                return true;
        }
        return false;
    }
    validOutpostSpots(pid) {
        if (this.players[pid].outpostsLeft <= 0)
            return [];
        if (this.phase === 'setup')
            return this.setupSpots();
        return this.board.vertices.filter((v) => this.canPlaceOutpost(pid, v.id)).map((v) => v.id);
    }
    validRoadSpots(pid) {
        if (this.players[pid].roadsLeft <= 0)
            return [];
        return this.board.edges.filter((e) => this.canPlaceRoad(pid, e.id)).map((e) => e.id);
    }
    validShipSpots(pid) {
        if (this.players[pid].shipsLeft <= 0 || !this.board.seafaring)
            return [];
        return this.board.edges.filter((e) => this.canPlaceShip(pid, e.id)).map((e) => e.id);
    }
    validStrongholdSpots(pid) {
        if (this.players[pid].strongholdsLeft <= 0)
            return [];
        return this.buildings.flatMap((b, v) => (b && b.owner === pid && b.type === 'outpost' ? [v] : []));
    }
    validGuardSpots(pid) {
        if (!this.rules.raiders || this.players[pid].guardsLeft <= 0 || this.guardRoom(pid, 1) <= 0)
            return [];
        return this.guardCorners(pid);
    }
    guardRoom(pid, rank) {
        let have = 0;
        for (const g of this.guards)
            if (g && g.owner === pid && g.rank === rank)
                have++;
        return guardLimit(this.rules.pieces, rank) - have;
    }
    guardCorners(pid) {
        return this.board.vertices
            .filter((v) => !this.buildings[v.id] && !this.guards[v.id] && this.vertexOnLand(v.id) && this.reaches(pid, v.id))
            .map((v) => v.id);
    }
    maxGuardRank(pid) {
        return this.players[pid].halls.watch >= HALL.ability ? 3 : 2;
    }
    validPromoteSpots(pid) {
        const max = this.maxGuardRank(pid);
        return this.guards.flatMap((g, v) => (g && g.owner === pid && g.rank < max && this.guardRoom(pid, g.rank + 1) > 0 ? [v] : []));
    }
    validActivateSpots(pid) {
        return this.guards.flatMap((g, v) => (g && g.owner === pid && !g.active ? [v] : []));
    }
    validChaseSpots(pid) {
        const turn = pid === this.current && this.phase === 'main';
        const rush = this.rules.rushMode && (this.phase === 'roll' || this.phase === 'main') && this.mayBuild(pid);
        if (!this.rules.raiders || (!turn && !rush))
            return [];
        const near = new Set(this.board.hexes[this.storm].vertices);
        return this.guards.flatMap((g, v) => (g && g.owner === pid && g.active && near.has(v) ? [v] : []));
    }
    validPalisadeSpots(pid) {
        if (!this.rules.raiders || this.players[pid].palisadesLeft <= 0)
            return [];
        return this.buildings.flatMap((b, v) => (b && b.owner === pid && b.type === 'stronghold' && !this.palisades[v] ? [v] : []));
    }
    raidStrength() {
        return this.buildings.filter((b) => b?.type === 'stronghold').length;
    }
    defenseOf(pid) {
        return this.guards.reduce((s, g) => s + (g && g.owner === pid && g.active ? g.rank : 0), 0);
    }
    harborRatio(pid, res) {
        let ratio = 4;
        this.board.vertices.forEach((v, id) => {
            if (!v.harbor || this.buildings[id]?.owner !== pid)
                return;
            if (v.harbor === res)
                ratio = Math.min(ratio, 2);
            else if (v.harbor === 'any')
                ratio = Math.min(ratio, 3);
        });
        return ratio;
    }
    tradeRatio(pid, card) {
        const hall = this.rules.raiders && this.players[pid].halls.harbor >= HALL.ability;
        const deal = (this.convoy?.pid === pid && this.convoy.card === card) || (this.peddler?.owner === pid && this.peddlerRes() === card);
        if (deal)
            return 2;
        if (isGood(card))
            return hall ? 2 : 4;
        return Math.min(this.harborRatio(pid, card), hall ? 3 : 4);
    }
    cityCount(pid) {
        return this.buildings.filter((b) => b?.owner === pid && b.type === 'stronghold').length;
    }
    canRaiseHall(pid, hall, discount = 0) {
        const p = this.players[pid];
        const level = p.halls[hall];
        return this.rules.raiders && level < HALL.max && p.goods[HALL_INFO[hall].good] >= level + 1 - discount;
    }
    mayPlayHallCards(pid) {
        return this.rules.raiders && ((pid === this.current && this.phase === 'main') || (this.rules.rushMode && this.mayBuild(pid)));
    }
    mayPlayHallCard(pid, card) {
        if (!this.rules.raiders)
            return false;
        const mine = pid === this.current;
        if (mine && (this.phase === 'main' || (this.phase === 'roll' && HALL_CARD_INFO[card].beforeRoll)))
            return true;
        if (!this.rules.rushMode || !this.mayBuild(pid))
            return false;
        if (HALL_CARD_INFO[card].beforeRoll)
            return this.phase === 'roll';
        return STEP_HALL_CARDS.has(card) ? this.phase === 'roll' || this.phase === 'main' : true;
    }
    hallCardWait(pid, card) {
        if (!this.rules.rushMode || !this.mayBuild(pid))
            return 'Hall cards are played on your turn, after the roll';
        return HALL_CARD_INFO[card].beforeRoll ? 'This card is played before a roll' : 'Wait for the step under way to finish';
    }
    cardsHeld(p) {
        return resCount(p.hand) + goodsCount(p.goods);
    }
    openRoads() {
        const { edges, vertices } = this.board;
        const open = (e, v, owner) => this.buildings[v]?.owner !== owner &&
            this.guards[v]?.owner !== owner &&
            !vertices[v].edges.some((x) => x !== e && (this.roads[x] === owner || this.ships[x] === owner));
        return this.roads.flatMap((owner, e) => (owner !== null && (open(e, edges[e].a, owner) || open(e, edges[e].b, owner)) ? [e] : []));
    }
    peddlerRes() {
        if (!this.peddler)
            return null;
        const t = this.board.hexes[this.peddler.hex].terrain;
        if (isResource(t))
            return t;
        return t === 'gold' ? (this.peddler.res ?? null) : null;
    }
    peddlerSpots(pid) {
        const here = this.peddler?.owner === pid ? this.peddler.hex : null;
        return this.board.hexes
            .filter((h) => h.kind === 'land' && h.terrain && h.id !== here && h.vertices.some((v) => this.buildings[v]?.owner === pid))
            .map((h) => h.id);
    }
    tinkerSpots() {
        return this.board.hexes.filter((h) => h.kind === 'land' && h.number !== null && !FIXED_NUMBERS.includes(h.number)).map((h) => h.id);
    }
    turncoatSpots(pid, foe) {
        const g = this.guards[foe];
        if (!this.rules.raiders || !g || this.players[pid].guardsLeft <= 0 || !this.turncoatRank(pid, g.rank))
            return [];
        this.guards[foe] = null;
        const spots = this.guardCorners(pid);
        this.guards[foe] = g;
        return spots;
    }
    turncoatRank(pid, rank) {
        for (let r = Math.min(rank, this.maxGuardRank(pid)); r >= 1; r--)
            if (this.guardRoom(pid, r) > 0)
                return r;
        return 0;
    }
    hallVictims(pid, card) {
        const mine = this.publicVp(pid);
        return this.players
            .filter((o) => o.id !== pid && (card === 'informer' ? hallCardTotal(o) > 0 : this.publicVp(o.id) > mine && handSize(o) > 0))
            .map((o) => o.id);
    }
    takeInformerCard(card) {
        check(this.phase === 'informer' && this.informerFrom !== null, 'There is no Informer card in play');
        const p = this.players[this.mover];
        const o = this.players[this.informerFrom];
        check(o.hallCards.includes(card), 'They do not have that card');
        o.hallCards.splice(o.hallCards.indexOf(card), 1);
        p.hallCards.push(card);
        this.fixHallDrop(o);
        this.fixHallDrop(p);
        this.addLog('card', 'informer', { name: p.name, card: 'informer', victim: o.name, vid: o.id }, p.id, { to: [p.id, o.id], p: { took: card } });
        this.informerFrom = null;
        this.stepDone();
        this.emit();
    }
    canPayBlueprints(pid) {
        const hand = this.players[pid].hand;
        return RESOURCES.every((r) => hand[r] >= (BLUEPRINT_COST[r] ?? 0));
    }
    hallCardSpots(pid, card) {
        switch (HALL_CARD_INFO[card].target) {
            case 'guardSpot':
                return this.validGuardSpots(pid);
            case 'promote':
                return this.validPromoteSpots(pid);
            case 'city':
                return this.buildings.flatMap((b, v) => (b && b.owner === pid && b.type === 'stronghold' ? [v] : []));
            case 'wallSpot':
                return this.validPalisadeSpots(pid);
            case 'outpost':
                return this.canPayBlueprints(pid) ? this.validStrongholdSpots(pid) : [];
            case 'foeGuard':
                return this.guards.flatMap((g, v) => (g && g.owner !== pid ? [v] : []));
            case 'foeGuardNear':
                return this.guards.flatMap((g, v) => (g && g.owner !== pid && this.reaches(pid, v) ? [v] : []));
            case 'openRoad':
                return this.openRoads();
            case 'hex':
                return this.peddlerSpots(pid);
            case 'twoHexes': {
                const spots = this.tinkerSpots();
                return spots.length >= 2 ? spots : [];
            }
            default:
                return [];
        }
    }
    hallCardUseful(pid, card) {
        const p = this.players[pid];
        if (HALL_CARD_INFO[card].target)
            return this.hallCardSpots(pid, card).length > 0;
        const others = this.players.filter((o) => o.id !== pid);
        const mayHoldGoods = (o) => (o.handCount !== undefined ? o.handCount > 0 : goodsCount(o.goods) > 0);
        const mine = this.publicVp(pid);
        switch (card) {
            case 'tribute':
                return others.some((o) => handSize(o) > handSize(p));
            case 'bazaar':
                return others.some(mayHoldGoods);
            case 'levy':
                return others.some((o) => handSize(o) > 0);
            case 'wharf':
                return resCount(p.hand) > 0 && others.some(mayHoldGoods);
            case 'broker':
            case 'informer':
                return this.hallVictims(pid, card).length > 0;
            case 'convoy':
                return RESOURCES.some((r) => p.hand[r] >= 2) || GOODS.some((g) => p.goods[g] >= 2);
            case 'stormcaller':
                return !this.robberSparesAll && this.stormSpots().length > 0;
            case 'unrest':
                return others.some((o) => this.publicVp(o.id) >= mine && handSize(o) >= 2);
            case 'feast':
                return others.some((o) => this.publicVp(o.id) > mine && handSize(o) > 0);
            case 'omen':
                return this.phase === 'roll';
            case 'scaffold':
                return HALLS.some((h) => this.canRaiseHall(pid, h, 1));
            case 'canals':
            case 'shafts': {
                const r = card === 'canals' ? 'grain' : 'iron';
                return this.bank[r] > 0 && this.board.hexes.some((h) => h.terrain === r && h.vertices.some((v) => this.buildings[v]?.owner === pid));
            }
            case 'forge':
                return this.validPromoteSpots(pid).length > 0;
            case 'caravan':
                return true;
            case 'dues':
                return this.bankTotal() > 0;
            case 'assay':
                return this.cityCount(pid) > 0 && this.bankTotal() > 0;
            case 'rally':
                return this.validActivateSpots(pid).length > 0;
            case 'signal':
                return this.raidTrack > 0;
            case 'scholar':
                return this.validRoadSpots(pid).length > 0 || this.validShipSpots(pid).length > 0;
            default:
                return true;
        }
    }
    harborCount(pid) {
        return this.board.vertices.filter((v, id) => v.harbor && this.buildings[id]?.owner === pid).length;
    }
    get robberSparesAll() {
        return this.rules.raiders && this.raids === 0;
    }
    get sevensRerolled() {
        return this.rules.raiders && this.raids === 0;
    }
    get niceRobber() {
        return this.rules.gentleStorm && !this.rules.raiders;
    }
    sheltered(pid) {
        if (pid === this.mover)
            return false;
        return this.robberSparesAll || (this.niceRobber && this.publicVp(pid) <= GENTLE_STORM_VP);
    }
    stormSpots() {
        const land = this.board.hexes.filter((h) => h.kind === 'land' && h.id !== this.storm);
        const allowed = land.filter((h) => !h.vertices.some((v) => {
            const b = this.buildings[v];
            return b && this.sheltered(b.owner);
        }));
        return (allowed.length ? allowed : land).map((h) => h.id);
    }
    maelstromSpots() {
        if (!this.board.seafaring || this.chasing)
            return [];
        const sea = this.board.hexes.filter((h) => h.kind === 'sea' && h.id !== this.maelstrom);
        const allowed = sea.filter((h) => !h.edges.some((e) => this.ships[e] !== null && this.sheltered(this.ships[e])));
        return (allowed.length ? allowed : sea).map((h) => h.id);
    }
    stealTargets() {
        const owners = new Set();
        if (this.raider === 'maelstrom' && this.maelstrom !== null) {
            for (const e of this.board.hexes[this.maelstrom].edges) {
                const o = this.ships[e];
                if (o !== null)
                    owners.add(o);
            }
        }
        else {
            for (const v of this.board.hexes[this.storm].vertices) {
                const b = this.buildings[v];
                if (b)
                    owners.add(b.owner);
            }
        }
        return [...owners].filter((o) => o !== this.mover && !this.sheltered(o));
    }
    playableCards(pid) {
        const p = this.players[pid];
        if (pid !== this.current) {
            if (!this.rules.rushMode || this.offTurnPlayed.includes(pid) || !this.mayBuild(pid))
                return [];
            return [...new Set(p.cards)].filter((c) => OFF_TURN_CARDS.has(c));
        }
        if (this.cardPlayed)
            return [];
        return [...new Set(p.cards)].filter((c) => {
            if (c === 'landmark')
                return false;
            if (c === 'scout')
                return this.phase === 'roll' || this.phase === 'main';
            if (c === 'trailblazer')
                return this.phase === 'main' && (this.validRoadSpots(pid).length > 0 || this.validShipSpots(pid).length > 0);
            return this.phase === 'main';
        });
    }
    get mover() {
        return this.stormBy ?? this.stepBy ?? this.current;
    }
    waitingOn() {
        if (this.phase === 'over')
            return [];
        const choosing = this.players.filter((p) => p.goldOwed > 0 || p.hallDrop > 0).map((p) => p.id);
        if (this.phase === 'discard')
            return [...new Set([...this.pendingDiscard.flatMap((n, i) => (n > 0 ? [i] : [])), ...choosing])];
        return [...new Set([...choosing, this.mover])];
    }
    islandOf(hex) {
        const seen = new Set([hex]);
        const queue = [hex];
        while (queue.length) {
            for (const n of this.hexAdj[queue.pop()]) {
                if (!seen.has(n) && this.isLand(n)) {
                    seen.add(n);
                    queue.push(n);
                }
            }
        }
        return seen;
    }
    isLandfall(pid, v) {
        if (!this.board.seafaring)
            return false;
        const shore = this.board.vertices[v].hexes.find((h) => this.isLand(h));
        if (shore === undefined)
            return false;
        const isle = this.islandOf(shore);
        const p = this.players[pid];
        return ![...p.homeHexes, ...p.landfalls].some((h) => isle.has(h));
    }
    placeSetupOutpost(v) {
        check(this.phase === 'setup' && this.setupStage === 'outpost', 'Not time to place a settlement');
        check(this.canPlaceOutpost(this.current, v, true), 'Pick an open corner on a starting island, two steps from any building');
        const p = this.currentPlayer;
        const secondRound = this.setupIndex >= this.players.length;
        const city = secondRound && this.isCitySetup();
        this.buildings[v] = { owner: p.id, type: city ? 'stronghold' : 'outpost' };
        if (city)
            p.strongholdsLeft--;
        else
            p.outpostsLeft--;
        p.homeHexes.push(this.board.vertices[v].hexes.find((h) => this.isLand(h)));
        this.setupVertex = v;
        this.setupStage = 'road';
        if (secondRound) {
            const gained = emptyRes();
            let gold = 0;
            for (const h of this.board.vertices[v].hexes) {
                const t = this.board.hexes[h].terrain;
                if (t === 'gold')
                    gold++;
                else if (isResource(t) && this.bank[t] > 0) {
                    gained[t]++;
                    this.bank[t]--;
                    p.hand[t]++;
                }
            }
            this.stats[p.id].received += resCount(gained);
            this.addLog('build', city ? 'setupCity' : 'setupOutpost2', { name: p.name, res: gained }, p.id);
            if (gold)
                this.owesPicks(p, gold, 'gold');
        }
        else {
            this.addLog('build', 'outpost', { name: p.name }, p.id);
        }
        this.emit();
    }
    isCitySetup() {
        return this.rules.raiders;
    }
    placeSetupRoad(e) {
        check(this.phase === 'setup' && this.setupStage === 'road', 'Not time to place a road');
        check(this.canPlaceRoad(this.current, e), 'The road must touch the settlement you just placed');
        const p = this.currentPlayer;
        this.roads[e] = p.id;
        p.roadsLeft--;
        this.endSetupPlacement(e, p);
    }
    placeSetupShip(e) {
        check(this.phase === 'setup' && this.setupStage === 'road', 'Not time to place a ship');
        check(this.board.seafaring, 'There are no ships on this map');
        const p = this.currentPlayer;
        check(p.shipsLeft > 0, 'No ships left');
        check(this.canPlaceShip(p.id, e), this.maelstrom !== null && this.board.edges[e].hexes.includes(this.maelstrom) ? 'The Sea Robber blocks those waters' : 'The ship must touch the settlement you just placed, on the water');
        this.ships[e] = p.id;
        p.shipsLeft--;
        this.endSetupPlacement(e, p);
    }
    endSetupPlacement(e, p) {
        this.explore(e, p);
        this.setupIndex++;
        this.setupStage = 'outpost';
        this.setupVertex = null;
        this.updateLongestRoad();
        if (this.setupIndex >= this.setupOrder.length) {
            this.settleGold();
            this.phase = 'roll';
            this.current = this.setupOrder[0];
            this.turn = 1;
            this.addLog('info', 'settled', { name: this.currentPlayer.name });
            if (this.rollsAlone())
                this.roll();
        }
        else {
            this.current = this.setupOrder[this.setupIndex];
        }
        this.emit();
    }
    rollDice() {
        if (this.rules.dice === 'balanced') {
            if (this.diceDeck.length <= DICE_RESHUFFLE_AT)
                this.diceDeck = shuffle(Array.from({ length: 36 }, (_, i) => i), this.rng);
            const c = this.diceDeck.pop();
            return [Math.floor(c / 6) + 1, (c % 6) + 1];
        }
        return [randInt(this.rng, 6) + 1, randInt(this.rng, 6) + 1];
    }
    roll(forced, shake, hand) {
        check(this.phase === 'roll', 'You cannot roll now');
        const n = diceThrown(this.rules.raiders);
        const physics = this.rules.dice === 'physics';
        let thrown = !forced && physics ? throwDice(this.rng, shake ?? null, hand ?? null, n) : null;
        let d = forced ?? (thrown ? [thrown.dice[0], thrown.dice[1]] : this.rollDice());
        if (this.sevensRerolled && d[0] + d[1] === 7) {
            this.addLog('roll', 'reroll7', { name: this.currentPlayer.name }, this.current);
            for (let tries = 0; d[0] + d[1] === 7; tries++) {
                if (tries >= 20) {
                    thrown = null;
                    const a = 1 + randInt(this.rng, 6);
                    const b = 1 + randInt(this.rng, 5);
                    d = [a, b >= 7 - a ? b + 1 : b];
                }
                else if (physics) {
                    thrown = throwDice(this.rng, null, null, n);
                    d = [thrown.dice[0], thrown.dice[1]];
                }
                else {
                    thrown = null;
                    d = this.rollDice();
                }
            }
        }
        const sum = d[0] + d[1];
        this.dice = d;
        this.lastRoller = this.current;
        this.hasRolled = true;
        this.rollCounts[sum]++;
        this.lastGains = this.players.map(() => emptyRes());
        const p = this.currentPlayer;
        this.stats[p.id].rolls++;
        if (sum === 7)
            this.stats[p.id].sevens++;
        const lucky = sum !== 7 && this.luckyDoubles && d[0] === d[1];
        if (sum === 7)
            this.addLog('storm', 'roll7', { name: p.name }, p.id);
        else
            this.addLog('roll', 'roll', { name: p.name, sum, doubles: lucky ? 1 : 0 }, p.id);
        if (thrown)
            this.lastThrow = { id: this.logSeq, roller: this.current, held: thrown.held, frames: thrown.frames, ms: thrown.ms, hits: thrown.hits, n };
        if (this.rules.raiders)
            this.rollEventDie(d, thrown?.dice[EVENT_DIE]);
        if (this.phase === 'over') {
            this.emit();
            return d;
        }
        if (sum === 7) {
            this.players.forEach((pl, i) => {
                const total = this.cardsHeld(pl);
                this.pendingDiscard[i] = total > this.discardLimitFor(i) ? Math.floor(total / 2) : 0;
            });
            this.discardFor = 'storm';
            this.phase = this.pendingDiscard.some((n) => n > 0) ? 'discard' : 'storm';
        }
        else {
            if (lucky)
                this.addLog('lucky', 'lucky', { sum });
            this.produce(sum, lucky ? 2 : 1);
            this.phase = 'main';
        }
        this.emit();
        return d;
    }
    produce(sum, multiplier) {
        const owed = this.players.map(() => emptyRes());
        const goods = this.players.map(() => emptyGoods());
        const gold = this.players.map(() => 0);
        for (const h of this.board.hexes) {
            const t = h.terrain;
            if (!paysOn(h.number, sum) || h.id === this.storm || !t || t === 'wasteland')
                continue;
            for (const v of h.vertices) {
                const b = this.buildings[v];
                if (!b)
                    continue;
                const city = b.type === 'stronghold';
                if (t === 'gold') {
                    gold[b.owner] += (city ? 2 : 1) * multiplier;
                    continue;
                }
                const good = city && this.rules.raiders ? GOOD_FROM[t] : undefined;
                owed[b.owner][t] += (city && !good ? 2 : 1) * multiplier;
                if (good)
                    goods[b.owner][good] += multiplier;
            }
        }
        for (const r of RESOURCES) {
            const total = owed.reduce((s, o) => s + o[r], 0);
            if (total === 0)
                continue;
            const n = this.players.length;
            const owners = this.players.map((_, k) => (this.current + k) % n).filter((i) => owed[i][r] > 0);
            if (total > this.bank[r]) {
                if (owners.length > 1)
                    this.addLog('info', 'bankShortRoller', { res: r, name: this.players[this.current].name });
                let left = this.bank[r];
                for (const i of owners) {
                    owed[i][r] = Math.min(owed[i][r], left);
                    left -= owed[i][r];
                }
            }
            for (const i of owners) {
                this.players[i].hand[r] += owed[i][r];
                this.lastGains[i][r] += owed[i][r];
                this.stats[i].produced[r] += owed[i][r];
                this.bank[r] -= owed[i][r];
            }
        }
        this.players.forEach((pl, i) => {
            const made = goodsCount(goods[i]);
            for (const g of GOODS)
                pl.goods[g] += goods[i][g];
            this.stats[i].goods += made;
            const got = resCount(this.lastGains[i]);
            if (got > 0 || made > 0)
                this.addLog('roll', 'collects', { name: pl.name, res: { ...this.lastGains[i] }, ...(made ? { goods: { ...goods[i] } } : {}) }, i);
            if (gold[i])
                this.owesPicks(pl, gold[i], 'gold');
            else if (this.rules.raiders && got === 0 && made === 0 && pl.halls.lore >= HALL.ability && this.bankTotal() > 0) {
                this.addLog('gold', 'lorePick', { name: pl.name }, i);
                this.owesPicks(pl, 1, 'lore');
            }
        });
    }
    rollEventDie(d, top) {
        const face = top !== undefined ? top - 1 : randInt(this.rng, 6);
        const ship = face < RAID.shipFaces;
        this.eventShip = ship;
        this.eventHall = ship ? null : HALLS[(face - RAID.shipFaces) % HALLS.length];
        if (!ship) {
            const red = d[1];
            this.drawHallCards(this.eventHall, red);
            return;
        }
        this.raidTrack++;
        if (this.raidTrack < RAID.track) {
            this.addLog('raid', 'raidNear', { track: this.raidTrack, max: RAID.track });
            return;
        }
        this.resolveRaid();
        this.raidTrack = 0;
    }
    resolveRaid() {
        this.raids++;
        const strength = this.raidStrength();
        const defense = this.players.map((p) => this.defenseOf(p.id));
        const total = defense.reduce((s, d) => s + d, 0);
        if (strength === 0) {
            this.addLog('raid', 'raidNothing');
        }
        else if (total >= strength) {
            this.addLog('raid', 'raidWon', { defense: total, strength });
            const top = Math.max(...defense);
            const leaders = this.players.filter((p) => defense[p.id] === top);
            if (leaders.length === 1) {
                const p = leaders[0];
                p.defender++;
                this.addLog('raid', 'defender', { name: p.name }, p.id);
                if (this.rules.rushMode || p.id === this.current)
                    this.checkWin(p.id);
            }
            else {
                for (const p of leaders) {
                    this.addLog('raid', 'defenderTie', { name: p.name }, p.id);
                    this.owesPicks(p, 1, 'defense');
                }
            }
        }
        else {
            this.addLog('raid', 'raidLost', { defense: total, strength });
            const owners = this.players.filter((p) => this.buildings.some((b) => b?.owner === p.id && b.type === 'stronghold'));
            const weakest = Math.min(...owners.map((p) => defense[p.id]));
            for (const p of owners.filter((o) => defense[o.id] === weakest))
                this.sack(p);
            this.updateLongestRoad();
        }
        for (const g of this.guards)
            if (g)
                g.active = false;
    }
    drawHallCards(hall, red) {
        const n = this.players.length;
        const level = Math.max(1, red - 1);
        const reach = Array.from({ length: n }, (_, i) => this.players[(this.current + i) % n]).filter((p) => red <= hallDrawTop(p.halls[hall]));
        if (!reach.length) {
            this.addLog('card', 'eventHallNone', { hall, red, n: level });
            return;
        }
        const drawers = reach.slice(0, this.hallDecks[hall].length);
        this.addLog('card', 'eventHall', { hall, red, n: level, names: drawers.map((p) => p.name).join(', ') });
        for (const p of drawers) {
            this.giveHallCard(p, hall);
            if (this.phase === 'over')
                return;
        }
    }
    giveHallCard(p, hall) {
        const card = this.hallDecks[hall].pop();
        if (!card)
            return false;
        if (HALL_CARD_INFO[card].vp) {
            p.honors++;
            this.addLog('card', 'hallHonor', { name: p.name, card }, p.id);
            if (this.rules.rushMode || p.id === this.current)
                this.checkWin(p.id);
        }
        else {
            p.hallCards.push(card);
            this.addLog('card', 'hallDraw', { name: p.name, hall }, p.id, { to: [p.id], p: { card } });
            if (this.fixHallDrop(p))
                this.addLog('card', 'hallFull', { name: p.name }, p.id);
        }
        return true;
    }
    fixHallDrop(p) {
        p.hallDrop = Math.max(0, p.hallCards.length - HALL.hand);
        return p.hallDrop > 0;
    }
    dropHallCard(pid, card) {
        const p = this.players[pid];
        check(this.phase !== 'over', 'The game is over');
        check(p.hallDrop > 0, 'Your hand of hall cards is not full');
        check(p.hallCards.includes(card), 'You do not have that card');
        p.hallCards.splice(p.hallCards.lastIndexOf(card), 1);
        this.hallDecks[HALL_CARD_INFO[card].hall].unshift(card);
        this.fixHallDrop(p);
        this.addLog('card', 'hallDrop', { name: p.name }, pid, { to: [pid], p: { card } });
        this.emit();
    }
    sack(p) {
        const city = (v) => this.buildings[v]?.owner === p.id && this.buildings[v]?.type === 'stronghold';
        let v = this.buildings.findLastIndex((_, i) => city(i) && !this.palisades[i]);
        if (v < 0)
            v = this.buildings.findLastIndex((_, i) => city(i));
        if (v < 0)
            return;
        const wall = this.palisades[v];
        if (wall) {
            this.palisades[v] = false;
            p.palisadesLeft++;
        }
        const lost = { name: p.name, ...(wall ? { wall: 1 } : {}) };
        p.strongholdsLeft++;
        p.outpostsLeft--;
        this.buildings[v] = { owner: p.id, type: 'outpost' };
        this.addLog('raid', 'sacked', lost, p.id);
    }
    bankTotal() {
        return resCount(this.bank);
    }
    owesPicks(p, n, from) {
        if (n <= 0)
            return;
        p.goldOwed += n;
        p.pickFrom = from;
        if (from === 'gold')
            this.addLog('gold', 'gold', { name: p.name, n }, p.id);
    }
    takeGold(pid, res) {
        const p = this.players[pid];
        check(this.phase !== 'over', 'The game is over');
        check(p.goldOwed > 0, 'You have no gold to spend');
        const n = Math.min(p.goldOwed, this.bankTotal());
        check(resCount(res) === n, `Pick ${n} resource${n === 1 ? '' : 's'}`);
        check(RESOURCES.every((r) => (res[r] ?? 0) <= this.bank[r]), 'The bank does not have those');
        for (const r of RESOURCES) {
            p.hand[r] += res[r] ?? 0;
            this.bank[r] -= res[r] ?? 0;
        }
        const fromGold = (p.pickFrom ?? 'gold') === 'gold';
        p.goldOwed = 0;
        p.pickFrom = null;
        this.stats[pid].received += n;
        if (n)
            this.addLog('gold', fromGold ? 'goldTake' : 'pickTake', { name: p.name, res: { ...res } }, pid);
        this.emit();
    }
    goldPick(pid) {
        const p = this.players[pid];
        const hand = { ...p.hand };
        const bank = { ...this.bank };
        const out = emptyRes();
        for (let i = 0; i < p.goldOwed; i++) {
            const r = RESOURCES.filter((x) => bank[x] > 0).sort((a, b) => hand[a] - hand[b])[0];
            if (!r)
                break;
            out[r]++;
            hand[r]++;
            bank[r]--;
        }
        return out;
    }
    settleGold(only) {
        for (const p of this.players) {
            if (p.goldOwed <= 0 || (only !== undefined && p.id !== only))
                continue;
            const pick = this.goldPick(p.id);
            for (const r of RESOURCES) {
                p.hand[r] += pick[r];
                this.bank[r] -= pick[r];
            }
            const fromGold = (p.pickFrom ?? 'gold') === 'gold';
            p.goldOwed = 0;
            p.pickFrom = null;
            this.stats[p.id].received += resCount(pick);
            if (resCount(pick))
                this.addLog('gold', fromGold ? 'goldAuto' : 'pickAuto', { name: p.name, res: pick }, p.id);
        }
    }
    autoPick(pid) {
        check(this.players[pid].goldOwed > 0, 'You have no gold to spend');
        this.settleGold(pid);
        this.emit();
    }
    discard(pid, res, goods = {}) {
        check(this.phase === 'discard' && this.pendingDiscard[pid] > 0, 'No discard needed');
        const p = this.players[pid];
        const n = resCount(res) + goodsCount(goods);
        check(n === this.pendingDiscard[pid], `Discard exactly ${this.pendingDiscard[pid]} cards`);
        check(RESOURCES.every((r) => (res[r] ?? 0) >= 0 && (res[r] ?? 0) <= p.hand[r]), 'You do not have those cards');
        check(GOODS.every((g) => (goods[g] ?? 0) >= 0 && (goods[g] ?? 0) <= p.goods[g]), 'You do not have those cards');
        for (const r of RESOURCES) {
            p.hand[r] -= res[r] ?? 0;
            this.bank[r] += res[r] ?? 0;
        }
        for (const g of GOODS)
            p.goods[g] -= goods[g] ?? 0;
        this.stats[pid].discarded += n;
        const unrest = this.discardFor === 'unrest';
        this.addLog('storm', 'discard', { name: p.name, res: { ...res }, goods: { ...goods }, ...(unrest ? { unrest: 1 } : {}) }, pid);
        this.pendingDiscard[pid] = 0;
        if (this.pendingDiscard.every((x) => x === 0)) {
            this.phase = !unrest ? 'storm' : this.hasRolled ? 'main' : 'roll';
            this.discardFor = 'storm';
        }
        this.emit();
    }
    moveStorm(hex) {
        check(this.phase === 'storm', 'You cannot move the Robber now');
        const h = this.board.hexes[hex];
        if (h.kind === 'sea') {
            check(!this.chasing, 'Your knight chases the Robber: pick a land tile');
            check(this.maelstromSpots().includes(hex), this.board.seafaring ? 'Pick another sea tile for the Sea Robber' : 'There is no Sea Robber on this map');
            this.maelstrom = hex;
            this.raider = 'maelstrom';
            this.addLog('storm', 'maelstrom', { name: this.players[this.mover].name }, this.mover);
        }
        else {
            check(this.stormSpots().includes(hex), this.robberSparesAll
                ? 'Pick another land tile: until the raiders first attack, the Robber spares everyone'
                : this.niceRobber
                    ? 'Pick another land tile: the Robber spares players with 2 VP or less' : 'The Robber must move to a new land tile');
            this.storm = hex;
            this.raider = 'storm';
            this.addLog('storm', 'stormTo', { name: this.players[this.mover].name, num: h.number === null ? 0 : tokenLabel(h.number), dunes: h.terrain === 'wasteland' ? 1 : 0 }, this.mover);
        }
        this.chasing = false;
        const targets = this.stealTargets();
        const withCards = targets.filter((o) => handSize(this.players[o]) > 0);
        if (this.sweep) {
            this.sweep = false;
            for (const t of withCards)
                this.stealFrom(t);
            this.robberDone();
        }
        else if (withCards.length === 0) {
            this.robberDone();
        }
        else if (targets.length === 1) {
            this.doSteal(targets[0]);
        }
        else {
            this.phase = 'steal';
        }
        this.emit();
    }
    steal(target) {
        check(this.phase === 'steal', 'Nothing to steal now');
        check(this.stealTargets().includes(target), 'You cannot steal from that player');
        this.doSteal(target);
        this.emit();
    }
    doSteal(target) {
        this.stealFrom(target);
        this.robberDone();
    }
    robberDone() {
        this.stormBy = null;
        this.stepDone();
    }
    stepDone() {
        this.stepBy = null;
        this.phase = this.hasRolled ? 'main' : 'roll';
    }
    endFreeRoads() {
        check(this.phase === 'trailblazer' && this.stepBy !== null, 'There are no free roads to place');
        this.freeRoads = 0;
        this.stepDone();
        this.emit();
    }
    stealFrom(target) {
        const victim = this.players[target];
        const thief = this.players[this.mover];
        const got = this.takeRandom(victim, thief);
        if (!got)
            return;
        this.stats[thief.id].stolen++;
        this.stats[target].lost++;
        this.addLog('storm', 'steal', { name: thief.name, victim: victim.name, vid: target }, thief.id, { to: [thief.id, target], p: got });
    }
    takeRandom(from, to) {
        const pool = [...RESOURCES.flatMap((r) => Array(from.hand[r]).fill(r)), ...GOODS.flatMap((g) => Array(from.goods[g]).fill(g))];
        if (!pool.length)
            return null;
        const x = pool[randInt(this.rng, pool.length)];
        if (isGood(x)) {
            from.goods[x]--;
            to.goods[x]++;
            return { good: x };
        }
        from.hand[x]--;
        to.hand[x]++;
        this.stats[to.id].received++;
        return { res: x };
    }
    giveMost(from, to, res, goods) {
        const r = mostOf(RESOURCES, from.hand);
        const g = mostOf(GOODS, from.goods);
        if (r && (!g || from.hand[r] >= from.goods[g])) {
            from.hand[r]--;
            to.hand[r]++;
            res[r]++;
            this.stats[to.id].received++;
            return true;
        }
        if (!g)
            return false;
        from.goods[g]--;
        to.goods[g]++;
        goods[g]++;
        return true;
    }
    pay(pid, kind) {
        check(this.canAfford(pid, kind), 'Not enough resources');
        const p = this.players[pid];
        const cost = COSTS[kind];
        for (const r of RESOURCES) {
            p.hand[r] -= cost[r] ?? 0;
            this.bank[r] += cost[r] ?? 0;
        }
    }
    freeBuild(pid) {
        return this.phase === 'trailblazer' && pid === this.mover;
    }
    buildRoad(e, pid = this.current) {
        const free = this.freeBuild(pid);
        check(free || this.mayBuild(pid), 'You cannot build now');
        const p = this.players[pid];
        check(p.roadsLeft > 0, 'No roads left');
        check(this.canPlaceRoad(p.id, e), 'A road must connect to your roads or buildings, on land');
        if (!free)
            this.pay(p.id, 'road');
        this.roads[e] = p.id;
        p.roadsLeft--;
        this.stats[pid].built.road++;
        this.addLog('build', 'road', { name: p.name, free: free ? 1 : 0 }, p.id);
        this.afterEdgeBuilt(e, free, p);
    }
    buildShip(e, pid = this.current) {
        const free = this.freeBuild(pid);
        check(free || this.mayBuild(pid), 'You cannot build now');
        check(this.board.seafaring, 'There are no ships on this map');
        const p = this.players[pid];
        check(p.shipsLeft > 0, 'No ships left');
        check(this.canPlaceShip(p.id, e), this.maelstrom !== null && this.board.edges[e].hexes.includes(this.maelstrom) ? 'The Sea Robber blocks those waters' : 'A ship must sail from your buildings or ships, on open water');
        if (!free)
            this.pay(p.id, 'ship');
        this.ships[e] = p.id;
        p.shipsLeft--;
        this.stats[pid].built.ship++;
        this.addLog('build', 'ship', { name: p.name, free: free ? 1 : 0 }, p.id);
        this.afterEdgeBuilt(e, free, p);
    }
    afterEdgeBuilt(e, free, p) {
        this.explore(e, p);
        if (free) {
            this.freeRoads--;
            if (this.freeRoads <= 0 || (this.validRoadSpots(p.id).length === 0 && this.validShipSpots(p.id).length === 0)) {
                this.freeRoads = 0;
                this.stepDone();
            }
        }
        this.updateLongestRoad();
        this.checkWin(p.id);
        this.emit();
    }
    explore(e, p) {
        const { edges, vertices } = this.board;
        for (const v of [edges[e].a, edges[e].b])
            for (const h of vertices[v].hexes)
                this.reveal(h, p);
    }
    reveal(hex, p) {
        const tile = this.fogHidden.get(hex);
        if (!tile)
            return;
        this.fogHidden.delete(hex);
        const r = { hex, terrain: tile.terrain, number: tile.number };
        this.revealed.push(r);
        revealOnBoard(this.board, r);
        const t = tile.terrain;
        if (!t) {
            this.addLog('explore', 'exploreSea', { name: p.name }, p.id);
        }
        else if (t === 'gold') {
            this.addLog('explore', 'exploreGold', { name: p.name }, p.id);
            if (this.bankTotal() > 0)
                this.owesPicks(p, 1, 'gold');
        }
        else if (isResource(t) && this.bank[t] > 0) {
            this.bank[t]--;
            p.hand[t]++;
            this.stats[p.id].received++;
            this.addLog('explore', 'exploreTake', { name: p.name, terrain: t }, p.id);
        }
        else {
            this.addLog('explore', 'explore', { name: p.name, terrain: t }, p.id);
        }
    }
    buildOutpost(v, pid = this.current) {
        check(this.mayBuild(pid), 'You cannot build now');
        const p = this.players[pid];
        check(p.outpostsLeft > 0, 'No settlements left');
        check(this.canPlaceOutpost(p.id, v), 'Settlements need a free corner your road or ship reaches, two steps from any building');
        this.pay(p.id, 'outpost');
        const landfall = this.isLandfall(p.id, v);
        this.buildings[v] = { owner: p.id, type: 'outpost' };
        p.outpostsLeft--;
        this.stats[pid].built.outpost++;
        this.addLog('build', 'outpost', { name: p.name }, p.id);
        if (landfall) {
            p.landfalls.push(this.board.vertices[v].hexes.find((h) => this.isLand(h)));
            this.addLog('explore', 'landfall', { name: p.name }, p.id);
        }
        this.updateLongestRoad();
        this.checkWin(p.id);
        this.emit();
    }
    buildStronghold(v, pid = this.current) {
        check(this.mayBuild(pid), 'You cannot build now');
        const p = this.players[pid];
        check(this.validStrongholdSpots(p.id).includes(v), 'Cities upgrade one of your settlements');
        this.pay(p.id, 'stronghold');
        this.buildings[v] = { owner: p.id, type: 'stronghold' };
        p.strongholdsLeft--;
        p.outpostsLeft++;
        this.stats[pid].built.stronghold++;
        this.addLog('build', 'stronghold', { name: p.name }, p.id);
        this.checkWin(p.id);
        this.emit();
    }
    recruitGuard(v, pid = this.current) {
        check(this.rules.raiders, 'Knights are not in this game');
        check(this.mayBuild(pid), 'You cannot build now');
        check(this.players[pid].guardsLeft > 0, 'No knights left');
        check(this.guardRoom(pid, 1) > 0, 'No rank 1 knights left');
        check(this.validGuardSpots(pid).includes(v), 'Knights need a free corner your road or ship reaches');
        this.pay(pid, 'guard');
        const p = this.players[pid];
        this.guards[v] = { owner: pid, rank: 1, active: false };
        p.guardsLeft--;
        this.stats[pid].built.guard++;
        this.addLog('build', 'guard', { name: p.name }, pid);
        this.updateLongestRoad();
        this.emit();
    }
    promoteGuard(v, pid = this.current) {
        check(this.rules.raiders, 'Knights are not in this game');
        check(this.mayBuild(pid), 'You cannot build now');
        const mine = this.guards[v]?.owner === pid ? this.guards[v] : null;
        check(this.validPromoteSpots(pid).includes(v), mine && mine.rank < this.maxGuardRank(pid) ? 'No knights of the next rank left' : mine?.rank === 2 ? 'Rank 3 knights need Watch Hall level 3' : 'Pick one of your knights below the top rank');
        this.pay(pid, 'promote');
        const g = this.guards[v];
        g.rank++;
        this.addLog('build', 'promote', { name: this.players[pid].name, rank: g.rank }, pid);
        this.emit();
    }
    activateGuard(v, pid = this.current) {
        check(this.rules.raiders, 'Knights are not in this game');
        check(this.mayBuild(pid), 'You cannot build now');
        check(this.validActivateSpots(pid).includes(v), 'Pick one of your knights that is not ready yet');
        this.pay(pid, 'activate');
        this.guards[v].active = true;
        this.addLog('build', 'activate', { name: this.players[pid].name }, pid);
        this.emit();
    }
    chaseStorm(v, pid = this.current) {
        check(this.rules.raiders, 'Knights are not in this game');
        check(this.validChaseSpots(pid).includes(v), 'Pick one of your ready knights next to the Robber');
        this.guards[v].active = false;
        this.chasing = true;
        this.stormBy = pid === this.current ? null : pid;
        this.phase = 'storm';
        this.addLog('storm', 'chase', { name: this.players[pid].name }, pid);
        this.emit();
    }
    buildPalisade(v, pid = this.current) {
        check(this.rules.raiders, 'Walls are not in this game');
        check(this.mayBuild(pid), 'You cannot build now');
        check(this.validPalisadeSpots(pid).includes(v), 'Walls go around one of your cities');
        this.pay(pid, 'palisade');
        this.palisades[v] = true;
        this.players[pid].palisadesLeft--;
        this.addLog('build', 'palisade', { name: this.players[pid].name }, pid);
        this.emit();
    }
    raiseHall(hall, pid = this.current) {
        check(this.rules.raiders, 'Halls are not in this game');
        check(this.mayBuild(pid), 'You cannot build now');
        const p = this.players[pid];
        const level = p.halls[hall];
        check(level < HALL.max, 'That hall is at the top level');
        const good = HALL_INFO[hall].good;
        check(p.goods[good] >= level + 1, `You need ${level + 1} ${GOOD_INFO[good].label}`);
        this.raise(pid, hall, level + 1);
        this.emit();
    }
    raise(pid, hall, cost) {
        const p = this.players[pid];
        const level = p.halls[hall];
        p.goods[HALL_INFO[hall].good] -= cost;
        p.halls[hall] = level + 1;
        this.addLog('build', 'raiseHall', { name: p.name, hall, n: level + 1 }, pid);
        const holder = this.crowns[hall];
        if (level + 1 >= HALL.crownAt && holder === null) {
            this.crowns[hall] = pid;
            this.addLog('build', 'crown', { name: p.name, hall }, pid);
        }
        else if (level + 1 === HALL.max && holder !== null && holder !== pid && this.players[holder].halls[hall] < HALL.max) {
            this.crowns[hall] = pid;
            this.addLog('build', 'crownTake', { name: p.name, hall, from: this.players[holder].name, fid: holder }, pid);
        }
        this.checkWin(pid);
    }
    playHallCard(card, vertex, params = {}, pid = this.current) {
        const p = this.players[pid];
        check(this.mayPlayHallCard(pid, card), this.hallCardWait(pid, card));
        check(p.hallCards.includes(card), 'You do not have that card');
        const useful = this.hallCardUseful(pid, card);
        if (useful)
            this.checkHallChoice(pid, card, vertex, params);
        p.hallCards.splice(p.hallCards.indexOf(card), 1);
        this.fixHallDrop(p);
        this.stats[pid].hallCardsPlayed++;
        if (!useful) {
            this.addLog('card', 'hallWasted', { name: p.name, card }, pid);
            this.emit();
            return;
        }
        const others = this.players.filter((o) => o.id !== pid);
        const mine = this.publicVp(pid);
        switch (card) {
            case 'peddler': {
                const hex = params.hexes[0];
                const before = this.peddler && this.peddler.owner !== pid ? this.players[this.peddler.owner] : null;
                const terrain = this.board.hexes[hex].terrain ?? 'wasteland';
                const res = terrain === 'gold' ? params.res : undefined;
                this.peddler = res ? { hex, owner: pid, res } : { hex, owner: pid };
                this.addLog('card', 'peddler', { name: p.name, card, terrain, ...(res ? { res } : {}), ...(before ? { from: before.name, fid: before.id } : {}) }, pid);
                break;
            }
            case 'levy': {
                const r = params.res;
                let n = 0;
                for (const o of others) {
                    const k = Math.min(2, o.hand[r]);
                    o.hand[r] -= k;
                    p.hand[r] += k;
                    this.stats[o.id].lost += k;
                    n += k;
                }
                this.stats[pid].received += n;
                this.addLog('card', 'levy', { name: p.name, card, res: r, n }, pid);
                break;
            }
            case 'wharf': {
                this.addLog('card', 'hallPlay', { name: p.name, card }, pid);
                for (const o of others) {
                    const r = params.gives?.[o.id] ?? null;
                    const g = mostOf(GOODS, o.goods);
                    if (!r || !g || p.hand[r] <= 0)
                        continue;
                    p.hand[r]--;
                    o.hand[r]++;
                    o.goods[g]--;
                    p.goods[g]++;
                    this.addLog('card', 'wharf', { name: p.name, other: o.name, oid: o.id }, pid, { to: [pid, o.id], p: { res: r, good: g } });
                }
                break;
            }
            case 'broker': {
                const o = this.players[params.player];
                const res = emptyRes();
                const goods = emptyGoods();
                let n = 0;
                for (let i = 0; i < 2; i++) {
                    const got = this.takeRandom(o, p);
                    if (!got)
                        break;
                    if ('good' in got)
                        goods[got.good]++;
                    else
                        res[got.res]++;
                    n++;
                }
                this.stats[pid].stolen += n;
                this.stats[o.id].lost += n;
                this.addLog('card', 'broker', { name: p.name, card, victim: o.name, vid: o.id, n }, pid, { to: [pid, o.id], p: { res, goods } });
                break;
            }
            case 'convoy': {
                this.convoy = { pid, card: params.trade };
                this.addLog('card', 'convoy', { name: p.name, card, x: params.trade }, pid);
                break;
            }
            case 'bazaar': {
                const g = params.good;
                const got = emptyGoods();
                for (const o of others) {
                    if (o.goods[g] <= 0)
                        continue;
                    o.goods[g]--;
                    p.goods[g]++;
                    got[g]++;
                }
                this.addLog('card', 'hallGain', { name: p.name, card, res: emptyRes(), goods: got }, pid);
                break;
            }
            case 'caravan': {
                for (const g of GOODS)
                    p.goods[g]++;
                this.addLog('card', 'hallGain', { name: p.name, card, res: emptyRes(), goods: { cloth: 1, steel: 1, charts: 1 } }, pid);
                break;
            }
            case 'tribute': {
                const held = this.cardsHeld(p);
                this.addLog('card', 'hallPlay', { name: p.name, card }, pid);
                for (const o of others) {
                    if (this.cardsHeld(o) <= held)
                        continue;
                    const got = this.takeRandom(o, p);
                    if (!got)
                        continue;
                    this.stats[o.id].lost++;
                    this.addLog('card', 'tribute', { name: p.name, victim: o.name, vid: o.id }, pid, { to: [pid, o.id], p: got });
                }
                break;
            }
            case 'dues':
            case 'assay': {
                const n = card === 'dues' ? Math.min(3, Math.max(1, this.harborCount(pid))) : this.cityCount(pid);
                this.addLog('card', 'hallPicks', { name: p.name, card, n }, pid);
                this.owesPicks(p, n, 'card');
                break;
            }
            case 'stormcaller': {
                this.addLog('card', 'hallPlay', { name: p.name, card }, pid);
                this.sweep = true;
                this.stormBy = pid === this.current ? null : pid;
                this.phase = 'storm';
                break;
            }
            case 'turncoat': {
                const g = this.guards[vertex];
                const foe = this.players[g.owner];
                this.guards[vertex] = null;
                foe.guardsLeft++;
                const joins = params.vertex2 !== undefined;
                if (joins) {
                    this.guards[params.vertex2] = { owner: pid, rank: this.turncoatRank(pid, g.rank), active: g.active };
                    p.guardsLeft--;
                    this.stats[pid].built.guard++;
                }
                this.addLog('card', 'turncoat', { name: p.name, card, other: foe.name, oid: foe.id, joins: joins ? 1 : 0 }, pid);
                this.updateLongestRoad();
                break;
            }
            case 'envoy': {
                const e = params.edge;
                const owner = this.players[this.roads[e]];
                this.roads[e] = null;
                owner.roadsLeft++;
                this.addLog('card', 'envoy', { name: p.name, card, other: owner.name, oid: owner.id }, pid);
                this.updateLongestRoad();
                if (owner.id === pid && (this.validRoadSpots(pid).length > 0 || this.validShipSpots(pid).length > 0)) {
                    this.freeRoads = 1;
                    this.freeRoadsBy = 'envoy';
                    this.stepBy = pid === this.current ? null : pid;
                    this.phase = 'trailblazer';
                }
                break;
            }
            case 'ambush': {
                const g = this.guards[vertex];
                const owner = this.players[g.owner];
                this.guards[vertex] = null;
                const to = this.guardCorners(owner.id)
                    .filter((v) => v !== vertex)
                    .reduce((best, v) => {
                    const score = this.board.vertices[v].neighbors.filter((x) => this.buildings[x]?.owner === owner.id).length;
                    return best === null || score > best.s ? { v, s: score } : best;
                }, null);
                if (to)
                    this.guards[to.v] = g;
                else
                    owner.guardsLeft++;
                this.addLog('card', 'ambush', { name: p.name, card, other: owner.name, oid: owner.id, fled: to ? 1 : 0 }, pid);
                this.updateLongestRoad();
                break;
            }
            case 'unrest': {
                const hit = others.filter((o) => this.publicVp(o.id) >= mine && this.cardsHeld(o) >= 2);
                for (const o of hit)
                    this.pendingDiscard[o.id] = Math.floor(this.cardsHeld(o) / 2);
                this.addLog('card', 'unrest', { name: p.name, card, names: hit.map((o) => o.name).join(', ') }, pid);
                if (hit.length) {
                    this.discardFor = 'unrest';
                    this.phase = 'discard';
                }
                break;
            }
            case 'informer': {
                const o = this.players[params.player];
                this.addLog('card', 'informerLook', { name: p.name, card, victim: o.name, vid: o.id }, pid);
                this.informerFrom = o.id;
                this.stepBy = pid === this.current ? null : pid;
                this.phase = 'informer';
                break;
            }
            case 'rally': {
                const ready = this.validActivateSpots(pid);
                for (const v of ready)
                    this.guards[v].active = true;
                this.addLog('card', 'hallRally', { name: p.name, card, n: ready.length }, pid);
                break;
            }
            case 'feast': {
                this.addLog('card', 'hallPlay', { name: p.name, card }, pid);
                for (const o of others) {
                    if (this.publicVp(o.id) <= mine)
                        continue;
                    const res = emptyRes();
                    const goods = emptyGoods();
                    let n = 0;
                    while (n < 2 && this.giveMost(o, p, res, goods))
                        n++;
                    if (n)
                        this.addLog('card', 'feast', { name: p.name, other: o.name, oid: o.id, n }, pid, { to: [pid, o.id], p: { res, goods } });
                }
                break;
            }
            case 'muster': {
                this.addLog('card', 'hallPlay', { name: p.name, card }, pid);
                this.guards[vertex] = { owner: pid, rank: 1, active: false };
                p.guardsLeft--;
                this.stats[pid].built.guard++;
                this.addLog('build', 'guard', { name: p.name, free: 1 }, pid);
                this.updateLongestRoad();
                break;
            }
            case 'drill': {
                this.addLog('card', 'hallPlay', { name: p.name, card }, pid);
                const g = this.guards[vertex];
                g.rank++;
                this.addLog('build', 'promote', { name: p.name, rank: g.rank, free: 1 }, pid);
                break;
            }
            case 'signal': {
                this.raidTrack = Math.max(0, this.raidTrack - 2);
                this.addLog('card', 'hallSignal', { name: p.name, card, track: this.raidTrack, max: RAID.track }, pid);
                break;
            }
            case 'omen': {
                this.addLog('card', 'hallPlay', { name: p.name, card }, pid);
                this.roll(params.dice);
                break;
            }
            case 'scaffold': {
                this.addLog('card', 'hallPlay', { name: p.name, card }, pid);
                const hall = params.hall;
                this.raise(pid, hall, p.halls[hall]);
                break;
            }
            case 'tinkerer': {
                const [a, b] = params.hexes;
                const ha = this.board.hexes[a];
                const hb = this.board.hexes[b];
                const na = ha.number;
                const nb = hb.number;
                ha.number = nb;
                hb.number = na;
                this.numbers = [...this.numbers.filter(([h]) => h !== a && h !== b), [a, nb], [b, na]];
                this.addLog('card', 'tinker', { name: p.name, card, a: tokenLabel(na), b: tokenLabel(nb) }, pid);
                break;
            }
            case 'canals':
            case 'shafts': {
                const r = card === 'canals' ? 'grain' : 'iron';
                const tiles = this.board.hexes.filter((h) => h.terrain === r && h.vertices.some((v) => this.buildings[v]?.owner === pid)).length;
                const n = Math.min(2 * tiles, this.bank[r]);
                this.bank[r] -= n;
                p.hand[r] += n;
                this.stats[pid].received += n;
                const got = emptyRes();
                got[r] = n;
                this.addLog('card', 'hallGain', { name: p.name, card, res: got }, pid);
                break;
            }
            case 'blueprints': {
                this.addLog('card', 'hallPlay', { name: p.name, card }, pid);
                for (const r of RESOURCES) {
                    const c = BLUEPRINT_COST[r] ?? 0;
                    p.hand[r] -= c;
                    this.bank[r] += c;
                }
                this.buildings[vertex] = { owner: pid, type: 'stronghold' };
                p.strongholdsLeft--;
                p.outpostsLeft++;
                this.stats[pid].built.stronghold++;
                this.addLog('build', 'stronghold', { name: p.name }, pid);
                break;
            }
            case 'forge': {
                const picks = [];
                for (let i = 0; i < 2; i++) {
                    const v = this.validPromoteSpots(pid)
                        .filter((x) => !picks.includes(x))
                        .sort((x, y) => Number(this.guards[y].active) - Number(this.guards[x].active) || this.guards[y].rank - this.guards[x].rank)[0];
                    if (v === undefined)
                        break;
                    this.guards[v].rank++;
                    picks.push(v);
                }
                this.addLog('card', 'hallForge', { name: p.name, card, n: picks.length }, pid);
                break;
            }
            case 'masonry': {
                this.addLog('card', 'hallPlay', { name: p.name, card }, pid);
                this.palisades[vertex] = true;
                p.palisadesLeft--;
                this.addLog('build', 'palisade', { name: p.name, free: 1 }, pid);
                break;
            }
            case 'harvest': {
                const got = emptyRes();
                let gold = 0;
                for (const h of this.board.vertices[vertex].hexes) {
                    const t = this.board.hexes[h].terrain;
                    if (h === this.storm || !t)
                        continue;
                    if (t === 'gold')
                        gold++;
                    else if (isResource(t) && this.bank[t] > 0) {
                        this.bank[t]--;
                        p.hand[t]++;
                        got[t]++;
                    }
                }
                this.stats[pid].received += resCount(got);
                this.addLog('card', 'hallGain', { name: p.name, card, res: got }, pid);
                if (gold)
                    this.owesPicks(p, gold, 'gold');
                break;
            }
            case 'scholar': {
                this.addLog('card', 'hallPlay', { name: p.name, card }, pid);
                this.freeRoads = Math.min(2, p.roadsLeft + p.shipsLeft);
                this.freeRoadsBy = 'scholar';
                this.stepBy = pid === this.current ? null : pid;
                this.phase = 'trailblazer';
                break;
            }
            default:
                this.addLog('card', 'hallPlay', { name: p.name, card }, pid);
        }
        this.checkWin(pid);
        this.emit();
    }
    checkHallChoice(pid, card, vertex, params) {
        const info = HALL_CARD_INFO[card];
        const spots = info.target ? this.hallCardSpots(pid, card) : [];
        switch (info.target) {
            case undefined:
                break;
            case 'openRoad':
                check(params.edge !== undefined && spots.includes(params.edge), 'Pick one of the glowing roads');
                break;
            case 'hex':
                check(params.hexes?.length === 1 && spots.includes(params.hexes[0]), 'Pick one of the glowing tiles');
                if (card === 'peddler' && this.board.hexes[params.hexes[0]].terrain === 'gold') {
                    check(params.res !== undefined && RESOURCES.includes(params.res), 'Choose a resource');
                }
                break;
            case 'twoHexes': {
                const h = params.hexes;
                check(h?.length === 2 && h[0] !== h[1] && h.every((x) => spots.includes(x)), 'Pick two of the glowing tiles');
                break;
            }
            default:
                check(vertex !== undefined && spots.includes(vertex), 'Pick one of the glowing corners');
        }
        switch (info.pick) {
            case 'player':
                check(params.player !== undefined && this.hallVictims(pid, card).includes(params.player), 'Pick one of the players shown');
                break;
            case 'resource':
                check(params.res !== undefined, 'Choose a resource');
                break;
            case 'good':
                check(params.good !== undefined, 'Choose a good');
                break;
            case 'trade':
                check(params.trade !== undefined, 'Choose a resource or a good');
                break;
            case 'hall':
                check(params.hall !== undefined && this.canRaiseHall(pid, params.hall, 1), 'Pick a hall you can raise');
                break;
            case 'dice':
                check(params.dice !== undefined, 'Choose the dice');
                check(!this.sevensRerolled || params.dice[0] + params.dice[1] !== 7, 'No 7 until the raiders first attack');
                break;
            case 'swaps': {
                const gives = params.gives ?? [];
                check(gives.length === this.players.length && !gives[pid] && gives.some((r) => r), 'Choose a resource to give');
                const hand = this.players[pid].hand;
                check(RESOURCES.every((r) => gives.filter((x) => x === r).length <= hand[r]), 'You do not have those cards');
                break;
            }
        }
        if (card === 'turncoat') {
            const free = this.turncoatSpots(pid, vertex);
            if (free.length)
                check(params.vertex2 !== undefined && free.includes(params.vertex2), 'Pick a corner for your new knight');
            else
                check(params.vertex2 === undefined, 'You have no corner for a new knight');
        }
    }
    buyCard(pid = this.current) {
        check(!this.rules.raiders, 'Knights & Raiders has no development cards');
        check(this.mayBuild(pid), 'You cannot buy now');
        check(this.deck.length > 0, 'The development deck is empty');
        const p = this.players[pid];
        this.pay(p.id, 'card');
        const card = this.deck.pop();
        (this.rules.rushMode ? p.cards : p.freshCards).push(card);
        this.stats[pid].cardsBought++;
        this.addLog('card', 'buyCard', { name: p.name }, p.id);
        this.checkWin(p.id);
        this.emit();
        return card;
    }
    playCard(type, params = {}, pid = this.current) {
        const p = this.players[pid];
        check(this.playableCards(pid).includes(type), `You cannot play ${CARD_INFO[type].label} now`);
        if (type === 'windfall') {
            const picks = params.resources;
            check(picks && picks.length === 2, 'Choose two resources');
            const want = emptyRes();
            for (const r of picks)
                want[r]++;
            check(RESOURCES.every((r) => this.bank[r] >= want[r]), 'The bank does not have those');
        }
        if (type === 'embargo')
            check(params.resource, 'Choose a resource');
        p.cards.splice(p.cards.indexOf(type), 1);
        if (pid === this.current)
            this.cardPlayed = true;
        else
            this.offTurnPlayed.push(pid);
        this.stats[pid].cardsPlayed++;
        switch (type) {
            case 'scout': {
                p.scoutsPlayed++;
                this.addLog('card', 'play', { name: p.name, card: type }, p.id);
                this.updateWarden();
                this.phase = 'storm';
                break;
            }
            case 'windfall': {
                const want = emptyRes();
                for (const r of params.resources)
                    want[r]++;
                for (const r of RESOURCES) {
                    this.bank[r] -= want[r];
                    p.hand[r] += want[r];
                }
                this.stats[pid].received += 2;
                this.addLog('card', 'windfall', { name: p.name, res: want }, p.id);
                break;
            }
            case 'trailblazer': {
                this.freeRoads = Math.min(2, p.roadsLeft + p.shipsLeft);
                this.freeRoadsBy = 'trailblazer';
                this.phase = 'trailblazer';
                this.addLog('card', 'play', { name: p.name, card: type }, p.id);
                break;
            }
            case 'embargo': {
                const r = params.resource;
                let taken = 0;
                for (const o of this.players) {
                    if (o.id === p.id)
                        continue;
                    const n = Math.min(2, o.hand[r]);
                    o.hand[r] -= n;
                    p.hand[r] += n;
                    taken += n;
                }
                this.stats[pid].received += taken;
                this.addLog('card', 'embargo', { name: p.name, res: r, n: taken }, p.id);
                break;
            }
            case 'landmark':
                break;
        }
        this.checkWin(pid);
        this.emit();
    }
    bankTrade(give, get, pid = this.current) {
        check(this.mayBuild(pid), pid === this.current ? 'You can only trade after rolling' : 'Wait for your turn');
        check(give !== get, 'Pick two different resources');
        const p = this.players[pid];
        const ratio = this.tradeRatio(p.id, give);
        const label = (x) => (isGood(x) ? GOOD_INFO[x].label : RESOURCE_INFO[x].label);
        check((isGood(give) ? p.goods[give] : p.hand[give]) >= ratio, `You need ${ratio} ${label(give)}`);
        if (!isGood(get))
            check(this.bank[get] > 0, `The bank is out of ${label(get)}`);
        if (isGood(give))
            p.goods[give] -= ratio;
        else {
            p.hand[give] -= ratio;
            this.bank[give] += ratio;
        }
        if (isGood(get))
            p.goods[get]++;
        else {
            p.hand[get]++;
            this.bank[get]--;
            this.stats[pid].received++;
        }
        this.stats[pid].bankTrades++;
        const at = ratio === 4 ? 'bank' : !isGood(give) && this.harborRatio(pid, give) === ratio ? 'harbor' : 'hall';
        this.addLog('trade', 'bankTrade', { name: p.name, ratio, give, get, at }, p.id);
        this.emit();
    }
    offerTrade(give, get, pid = this.current) {
        check(this.mayOffer(pid), pid === this.current ? 'You can only trade after rolling' : 'Wait for your turn');
        const open = this.tradeOffer;
        check(!open || open.from === pid, `${open ? this.players[open.from].name : 'Someone'} has an offer open. Wait for it to close.`);
        const p = this.players[pid];
        const full = (m) => ({ ...emptyDeal(), ...Object.fromEntries(TRADE_CARDS.map((x) => [x, m[x] ?? 0])) });
        const gives = full(give);
        const gets = full(get);
        check(this.rules.raiders || GOODS.every((x) => gives[x] === 0 && gets[x] === 0), 'Pick what you give and what you want.');
        check(dealCount(gives) > 0 && dealCount(gets) > 0, 'Both sides must offer something');
        check(TRADE_CARDS.every((x) => gives[x] <= held(p, x)), 'You do not have those cards');
        check(TRADE_CARDS.every((x) => !(gives[x] > 0 && gets[x] > 0)), 'Do not trade a resource for itself');
        this.tradeOffer = {
            id: ++this.tradeSeq,
            from: p.id,
            give: gives,
            get: gets,
            responses: this.players.map(() => null),
        };
        this.addLog('trade', 'offer', { name: p.name, give: { ...gives }, get: { ...gets } }, p.id);
        this.emit();
    }
    respondTrade(pid, accept) {
        const o = this.tradeOffer;
        check(o && this.tradeOpen(), 'There is no open offer');
        check(pid !== o.from, 'That is your own offer');
        if (accept) {
            const me = this.players[pid];
            check(TRADE_CARDS.every((x) => (o.get[x] ?? 0) <= held(me, x)), 'You do not have the cards they want');
        }
        o.responses[pid] = accept ? 'accept' : 'decline';
        this.emit();
    }
    confirmTrade(partner, pid = this.current) {
        const o = this.tradeOffer;
        check(o && this.tradeOpen(), 'There is no open offer');
        check(o.from === pid, 'That is not your offer');
        check(o.responses[partner] === 'accept', `${this.players[partner].name} has not accepted`);
        this.executeTrade(o.from, partner, o.give, o.get);
        this.tradeOffer = null;
        this.emit();
    }
    cancelTrade(pid = this.current) {
        check(this.tradeOffer, 'There is no open offer');
        check(this.tradeOffer.from === pid, 'That is not your offer');
        this.tradeOffer = null;
        this.emit();
    }
    executeTrade(from, to, give, get) {
        check(to !== from, 'Pick another player');
        const a = this.players[from];
        const b = this.players[to];
        check(TRADE_CARDS.every((x) => (give[x] ?? 0) <= held(a, x)), 'You no longer have those cards');
        check(TRADE_CARDS.every((x) => (get[x] ?? 0) <= held(b, x)), `${b.name} no longer has those cards`);
        for (const r of RESOURCES) {
            a.hand[r] += (get[r] ?? 0) - (give[r] ?? 0);
            b.hand[r] += (give[r] ?? 0) - (get[r] ?? 0);
        }
        for (const g of GOODS) {
            a.goods[g] += (get[g] ?? 0) - (give[g] ?? 0);
            b.goods[g] += (give[g] ?? 0) - (get[g] ?? 0);
        }
        this.stats[from].playerTrades++;
        this.stats[to].playerTrades++;
        this.stats[from].received += dealCount(get);
        this.stats[to].received += dealCount(give);
        this.addLog('trade', 'trade', { name: a.name, other: b.name, give: { ...give }, get: { ...get } }, a.id);
    }
    endTurn() {
        check(this.phase === 'main' || this.phase === 'trailblazer', 'Finish your current step first');
        check(this.mover === this.current, 'Wait for the free roads to be placed');
        check(this.players.every((p) => p.goldOwed <= 0), 'Wait for everyone to pick their resources');
        check(this.players.every((p) => p.hallDrop <= 0), 'Wait for everyone to give up their extra hall cards');
        for (const p of this.players) {
            p.cards.push(...p.freshCards);
            p.freshCards = [];
        }
        this.freeRoads = 0;
        this.freeRoadsBy = null;
        this.stepBy = null;
        if (this.convoy?.pid === this.current)
            this.convoy = null;
        if (this.tradeOffer && (!this.rules.rushMode || this.tradeOffer.from === this.current))
            this.tradeOffer = null;
        this.current = (this.current + 1) % this.players.length;
        this.turn++;
        this.phase = 'roll';
        this.hasRolled = false;
        this.cardPlayed = false;
        this.offTurnPlayed = [];
        this.checkWin();
        if (this.phase === 'roll' && this.rollsAlone())
            this.roll();
        this.emit();
    }
    longestRoadFor(pid) {
        const { vertices, edges } = this.board;
        const kindOf = (e) => (this.roads[e] === pid ? 'road' : this.ships[e] === pid ? 'ship' : null);
        let best = 0;
        let budget = 200_000;
        const used = new Set();
        const walk = (v, len, last) => {
            if (len > best)
                best = len;
            if (--budget <= 0)
                return;
            if (len > 0 && this.blockedFor(pid, v))
                return;
            const b = this.buildings[v];
            const mine = !!b && b.owner === pid;
            for (const e of vertices[v].edges) {
                const k = kindOf(e);
                if (!k || used.has(e) || (last && k !== last && !mine))
                    continue;
                used.add(e);
                walk(edges[e].a === v ? edges[e].b : edges[e].a, len + 1, k);
                used.delete(e);
            }
        };
        for (const v of vertices)
            if (v.edges.some((e) => kindOf(e)))
                walk(v.id, 0, null);
        return best;
    }
    updateLongestRoad() {
        for (const p of this.players)
            p.longestRoad = this.longestRoadFor(p.id);
        const max = Math.max(...this.players.map((p) => p.longestRoad));
        const prev = this.longestRoadHolder;
        let next;
        if (max < LONGEST_ROAD_MIN)
            next = null;
        else {
            const leaders = this.players.filter((p) => p.longestRoad === max).map((p) => p.id);
            if (prev !== null && leaders.includes(prev))
                next = prev;
            else
                next = leaders.length === 1 ? leaders[0] : null;
        }
        if (next !== prev) {
            this.longestRoadHolder = next;
            if (next !== null)
                this.addLog('build', 'roadTake', { name: this.players[next].name }, next);
            else if (prev !== null)
                this.addLog('info', 'roadLose', { name: this.players[prev].name }, prev);
        }
    }
    updateWarden() {
        const p = this.currentPlayer;
        if (p.scoutsPlayed < WARDEN_MIN || this.wardenHolder === p.id)
            return;
        const holder = this.wardenHolder === null ? null : this.players[this.wardenHolder];
        if (!holder || p.scoutsPlayed > holder.scoutsPlayed) {
            this.wardenHolder = p.id;
            this.addLog('card', 'warden', { name: p.name }, p.id);
        }
    }
    checkWin(pid = this.current) {
        if (this.phase === 'setup' || this.winner !== null)
            return;
        if (this.vp(pid) >= this.targetVp) {
            this.winner = pid;
            this.phase = 'over';
            this.tradeOffer = null;
            this.addLog('win', 'win', { name: this.players[pid].name, vp: this.vp(pid) }, pid);
        }
    }
}
