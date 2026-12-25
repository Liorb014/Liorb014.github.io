import { paysOn, tokenPips } from './board.js';
import { WARDEN_MIN, goodsCount, handSize, isGood, resCount } from './game.js';
import { COSTS, GOODS, HALL, HALLS, HALL_CARD_INFO, HALL_INFO, RESOURCES, emptyGoods, emptyRes, isResource, } from './types.js';
const RES_WEIGHT = { timber: 1, clay: 1, fiber: 0.9, grain: 1, iron: 0.95 };
const MAX_ACTIONS_PER_TURN = 40;
const LANDFALL_VALUE = 4;
const FOG_VALUE = 9;
const SPARE_BUILD_MIN = 3;
const LOOKAHEAD = { road: 3, ship: 5 };
const DECAY = { road: 0.55, ship: 0.8 };
const actionBudget = new WeakMap();
const levelOf = (game, pid) => game.players[pid].level ?? 'normal';
const isEasy = (game, pid) => levelOf(game, pid) === 'easy';
const isHard = (game, pid) => levelOf(game, pid) === 'hard';
const EASY_ACTIONS_PER_TURN = 10;
function whim(game, pid, salt = 0) {
    const x = Math.sin((game.turn + 1) * 12.9898 + (pid + 1) * 78.233 + game.log.length * 37.719 + salt * 4.1414) * 43758.5453;
    return x - Math.floor(x);
}
function vertexYield(game, v, ignoreStorm = false, withGold = true) {
    const out = emptyRes();
    for (const hid of game.board.vertices[v].hexes) {
        const h = game.board.hexes[hid];
        if (!h.terrain || h.terrain === 'wasteland' || h.number === null)
            continue;
        if (!ignoreStorm && hid === game.storm)
            continue;
        if (h.terrain !== 'gold')
            out[h.terrain] += tokenPips(h.number);
        else if (withGold)
            for (const r of RESOURCES)
                out[r] += tokenPips(h.number) / RESOURCES.length;
    }
    return out;
}
function goldPips(game, v) {
    return game.board.vertices[v].hexes.reduce((s, hid) => {
        const h = game.board.hexes[hid];
        return s + (h.terrain === 'gold' && h.number !== null ? tokenPips(h.number) : 0);
    }, 0);
}
const GOLD_WEIGHT = 1.4;
export function playerYield(game, pid) {
    const out = emptyRes();
    game.buildings.forEach((b, v) => {
        if (!b || b.owner !== pid)
            return;
        const y = vertexYield(game, v, true);
        for (const r of RESOURCES)
            out[r] += y[r] * (b.type === 'stronghold' ? 2 : 1);
    });
    return out;
}
function context(game, pid) {
    const newLand = new Set();
    if (game.board.seafaring && game.phase !== 'setup') {
        const p = game.players[pid];
        const seen = new Set();
        for (const h of game.board.hexes) {
            if (h.kind !== 'land' || seen.has(h.id))
                continue;
            const isle = game.islandOf(h.id);
            for (const x of isle)
                seen.add(x);
            if (![...p.homeHexes, ...p.landfalls].some((x) => isle.has(x)))
                for (const x of isle)
                    newLand.add(x);
        }
    }
    return { have: playerYield(game, pid), newLand };
}
export function spotValue(game, pid, v, ctx = context(game, pid)) {
    const y = vertexYield(game, v, true, false);
    const have = ctx.have;
    let score = goldPips(game, v) * GOLD_WEIGHT;
    for (const r of RESOURCES) {
        score += y[r] * RES_WEIGHT[r];
        if (y[r] > 0 && have[r] === 0)
            score += 2.5;
        else if (y[r] > 0 && have[r] < 3)
            score += 0.8;
    }
    const harbor = game.board.vertices[v].harbor;
    if (harbor === 'any')
        score += 1;
    else if (harbor)
        score += have[harbor] + y[harbor] >= 5 ? 2 : 0.4;
    if (game.board.vertices[v].hexes.some((h) => ctx.newLand.has(h)))
        score += LANDFALL_VALUE;
    return score;
}
const deficit = (hand, cost) => RESOURCES.reduce((s, r) => s + Math.max(0, (cost[r] ?? 0) - hand[r]), 0);
const spare = (hand, spend, keep) => RESOURCES.every((r) => hand[r] - (spend[r] ?? 0) >= Math.min(hand[r], keep[r] ?? 0));
function argmax(items, score) {
    let best = null;
    let bestScore = -Infinity;
    for (const it of items) {
        const s = score(it);
        if (s > bestScore) {
            bestScore = s;
            best = it;
        }
    }
    return best;
}
const usable = (game, e, kind) => !game.edgeTaken(e) && (kind === 'road' ? game.edgeOnLand(e) : game.edgeOnSea(e));
function prospect(game, pid, e, kind, ctx) {
    const { vertices, edges, hexes } = game.board;
    const joined = (v) => game.buildings[v]?.owner === pid || vertices[v].edges.some((o) => o !== e && (game.roads[o] === pid || game.ships[o] === pid));
    const depth = new Map();
    const queue = [edges[e].a, edges[e].b].filter((v) => !joined(v));
    for (const v of queue)
        depth.set(v, 0);
    let best = 0;
    for (let i = 0; i < queue.length; i++) {
        const v = queue[i];
        const d = depth.get(v);
        const fade = DECAY[kind] ** d;
        if (game.isOpenCorner(v))
            best = Math.max(best, spotValue(game, pid, v, ctx) * fade);
        if (vertices[v].hexes.some((h) => hexes[h].kind === 'fog'))
            best = Math.max(best, FOG_VALUE * fade);
        const b = game.buildings[v];
        if (d >= LOOKAHEAD[kind] || (b && b.owner !== pid))
            continue;
        for (const o of vertices[v].edges) {
            if (o === e || !usable(game, o, kind))
                continue;
            const w = edges[o].a === v ? edges[o].b : edges[o].a;
            if (!depth.has(w)) {
                depth.set(w, d + 1);
                queue.push(w);
            }
        }
    }
    return best;
}
export function bestExpansion(game, pid, kinds = ['road', 'ship']) {
    const ctx = context(game, pid);
    let best = null;
    for (const kind of kinds) {
        const spots = kind === 'road' ? game.validRoadSpots(pid) : game.validShipSpots(pid);
        for (const edge of spots) {
            const score = prospect(game, pid, edge, kind, ctx);
            if (score > (best?.score ?? 0))
                best = { kind, edge, score };
        }
    }
    return best;
}
function raidDanger(game, pid) {
    if (!game.rules.raiders)
        return false;
    const strength = game.raidStrength();
    const from = isEasy(game, pid) ? 5 : isHard(game, pid) ? 2 : 3;
    if (strength === 0 || game.raidTrack < from)
        return false;
    const total = game.players.reduce((s, p) => s + game.defenseOf(p.id), 0);
    if (total >= strength + 1)
        return false;
    const owns = game.buildings.some((b) => b?.owner === pid && b.type === 'stronghold');
    return owns || game.raidTrack >= 5;
}
function guardSpot(game, pid, spots = game.validGuardSpots(pid)) {
    const stormCorners = new Set(game.board.hexes[game.storm].vertices);
    return argmax(spots, (v) => {
        let s = stormCorners.has(v) ? 2 : 0;
        for (const n of game.board.vertices[v].neighbors)
            if (game.buildings[n]?.owner === pid)
                s += 1;
        return s;
    });
}
function goodNeed(game, pid, g) {
    const level = game.players[pid].halls[HALLS.find((h) => HALL_INFO[h].good === g)];
    return level < HALL.max ? level + 1 : 0;
}
function tinkerSwap(game, pid) {
    const spots = game.tinkerSpots();
    const weight = (h) => game.board.hexes[h].vertices.reduce((s, v) => {
        const b = game.buildings[v];
        if (!b)
            return s;
        const w = b.type === 'stronghold' ? 2 : 1;
        return s + (b.owner === pid ? w : -0.5 * w);
    }, 0);
    let best = null;
    let gain = 1;
    for (const a of spots) {
        for (const b of spots) {
            if (a >= b)
                continue;
            const pa = tokenPips(game.board.hexes[a].number);
            const pb = tokenPips(game.board.hexes[b].number);
            const g = (pb - pa) * weight(a) + (pa - pb) * weight(b);
            if (g > gain) {
                gain = g;
                best = [a, b];
            }
        }
    }
    return best;
}
function omenDice(game, pid) {
    const value = (sum) => {
        let s = 0;
        for (const h of game.board.hexes) {
            if (h.id === game.storm || h.number === null || !paysOn(h.number, sum))
                continue;
            for (const v of h.vertices) {
                const b = game.buildings[v];
                if (!b)
                    continue;
                const w = b.type === 'stronghold' ? 2 : 1;
                s += b.owner === pid ? w : -0.4 * w;
            }
        }
        return s;
    };
    const sum = argmax([2, 3, 4, 5, 6, 8, 9, 10, 11, 12], value);
    const red = Math.max(1, sum - 6);
    return [sum - red, red];
}
function tryGuards(game, pid) {
    if (!game.rules.raiders)
        return false;
    if (pid === game.current && stormHurts(game, pid)) {
        const v = game.validChaseSpots(pid)[0];
        if (v !== undefined) {
            game.chaseStorm(v);
            return true;
        }
    }
    if (!raidDanger(game, pid))
        return false;
    if (game.canAfford(pid, 'activate')) {
        const v = game.validActivateSpots(pid)[0];
        if (v !== undefined) {
            game.activateGuard(v, pid);
            return true;
        }
    }
    if (game.canAfford(pid, 'guard')) {
        const v = guardSpot(game, pid);
        if (v !== null) {
            game.recruitGuard(v, pid);
            return true;
        }
    }
    if (game.canAfford(pid, 'promote') && resCount(game.players[pid].hand) > 5) {
        const v = game.validPromoteSpots(pid).find((s) => game.guards[s]?.active);
        if (v !== undefined) {
            game.promoteGuard(v, pid);
            return true;
        }
    }
    if (game.canAfford(pid, 'palisade') && game.players[pid].hand.clay >= 3) {
        const v = game.validPalisadeSpots(pid)[0];
        if (v !== undefined) {
            game.buildPalisade(v, pid);
            return true;
        }
    }
    return false;
}
function hallToRaise(game, pid) {
    return argmax(HALLS.filter((h) => game.canRaiseHall(pid, h)), (h) => game.players[pid].halls[h]);
}
function hallCardTarget(game, pid, card) {
    const spots = game.hallCardSpots(pid, card);
    switch (HALL_CARD_INFO[card].target) {
        case 'guardSpot':
            return guardSpot(game, pid) ?? undefined;
        case 'promote':
            return argmax(spots, (v) => game.guards[v].rank + (game.guards[v].active ? 1 : 0)) ?? undefined;
        case 'city':
            return argmax(spots, (v) => resCount(vertexYield(game, v)) + game.board.vertices[v].hexes.filter((h) => h !== game.storm && game.board.hexes[h].terrain).length) ?? undefined;
        case 'wallSpot':
            return spots[0];
        default:
            return undefined;
    }
}
function hallCardPlay(game, pid, card, force) {
    const p = game.players[pid];
    const spots = game.hallCardSpots(pid, card);
    const others = game.players.filter((o) => o.id !== pid);
    const goal = COSTS[chooseGoal(game, pid)];
    const guardWorth = (v) => game.guards[v].rank * 2 + (game.guards[v].active ? 1 : 0);
    switch (card) {
        case 'muster':
        case 'drill':
        case 'harvest':
        case 'masonry': {
            const vertex = hallCardTarget(game, pid, card);
            return vertex === undefined ? null : { vertex };
        }
        case 'blueprints': {
            const v = argmax(spots, (s) => resCount(vertexYield(game, s, true)));
            return v === null ? null : { vertex: v };
        }
        case 'turncoat': {
            const v = argmax(spots, guardWorth);
            if (v === null)
                return null;
            const v2 = guardSpot(game, pid, game.turncoatSpots(pid, v));
            return { vertex: v, params: v2 === null ? {} : { vertex2: v2 } };
        }
        case 'ambush': {
            const v = argmax(spots, guardWorth);
            return v === null ? null : { vertex: v };
        }
        case 'envoy': {
            const e = argmax(spots.filter((x) => game.roads[x] !== pid), (x) => (game.roads[x] === game.longestRoadHolder ? 10 : 0) + game.publicVp(game.roads[x]));
            if (e !== null)
                return { params: { edge: e } };
            return force && spots.length ? { params: { edge: spots[0] } } : null;
        }
        case 'peddler': {
            if (game.peddler?.owner === pid && !force)
                return null;
            const most = argmax([...RESOURCES], (r) => p.hand[r] * 10 - game.harborRatio(pid, r));
            const h = argmax(spots, (x) => {
                const hex = game.board.hexes[x];
                const t = hex.terrain;
                const r = t === 'gold' ? most : t && isResource(t) ? t : null;
                return (r ? p.hand[r] * 2 : 0) + (hex.number !== null ? tokenPips(hex.number) * 0.3 : 0);
            });
            if (h === null)
                return null;
            return game.board.hexes[h].terrain === 'gold' ? { params: { hexes: [h], res: most } } : { params: { hexes: [h] } };
        }
        case 'tinkerer': {
            const swap = tinkerSwap(game, pid);
            if (swap)
                return { params: { hexes: swap } };
            return force && spots.length >= 2 ? { params: { hexes: [spots[0], spots[1]] } } : null;
        }
        case 'broker':
        case 'informer': {
            const o = argmax(game.hallVictims(pid, card), (x) => (card === 'informer' ? game.players[x].hallCards.length : handSize(game.players[x])));
            return o === null ? null : { params: { player: o } };
        }
        case 'levy': {
            const r = argmax([...RESOURCES], (x) => others.reduce((s, o) => s + Math.min(2, o.hand[x]), 0) * (p.hand[x] < (goal[x] ?? 0) ? 2 : 1));
            return { params: { res: r } };
        }
        case 'wharf': {
            const hand = { ...p.hand };
            const gives = game.players.map((o) => {
                if (o.id === pid || goodsCount(o.goods) === 0)
                    return null;
                const r = argmax(RESOURCES.filter((x) => hand[x] > 0), (x) => hand[x] - (goal[x] ?? 0));
                if (r !== null)
                    hand[r]--;
                return r;
            });
            return { params: { gives } };
        }
        case 'bazaar': {
            const g = argmax([...GOODS], (x) => others.filter((o) => o.goods[x] > 0).length * 2 + goodNeed(game, pid, x) * 0.1);
            return { params: { good: g } };
        }
        case 'convoy': {
            const spareOf = (x) => (isGood(x) ? p.goods[x] - goodNeed(game, pid, x) : p.hand[x] - (goal[x] ?? 0));
            const x = argmax([...RESOURCES, ...GOODS], spareOf);
            if (x === null)
                return null;
            if (spareOf(x) >= 2 && game.tradeRatio(pid, x) > 2)
                return { params: { trade: x } };
            return force ? { params: { trade: x } } : null;
        }
        case 'scaffold': {
            const h = argmax(HALLS.filter((x) => game.canRaiseHall(pid, x, 1)), (x) => p.halls[x]);
            return h === null ? null : { params: { hall: h } };
        }
        case 'signal':
            return game.raidTrack >= 3 || force ? {} : null;
        case 'rally':
            return raidDanger(game, pid) || game.raidTrack >= 4 || force ? {} : null;
        case 'forge':
            return raidDanger(game, pid) || game.raidTrack >= 3 || force ? {} : null;
        case 'scholar':
            return bestExpansion(game, pid) !== null || force ? {} : null;
        case 'omen':
            return force ? {} : null;
        default:
            return {};
    }
}
function tryHallCards(game, pid) {
    if (!game.mayPlayHallCards(pid))
        return false;
    const p = game.players[pid];
    const full = p.hallCards.length >= HALL.hand;
    for (const card of [...new Set(p.hallCards)]) {
        if (!game.hallCardUseful(pid, card)) {
            if (!full)
                continue;
            game.playHallCard(card);
            return true;
        }
        if (!full && isEasy(game, pid) && whim(game, pid, HALL_CARDS_SALT) < 0.5)
            continue;
        const play = hallCardPlay(game, pid, card, full);
        if (!play)
            continue;
        game.playHallCard(card, play.vertex, play.params);
        return true;
    }
    return false;
}
const HALL_CARDS_SALT = 3;
function spareGood(game, pid) {
    const p = game.players[pid];
    return GOODS.find((g) => HALLS.some((h) => HALL_INFO[h].good === g && p.halls[h] >= HALL.max) && p.goods[g] >= game.tradeRatio(pid, g)) ?? null;
}
export function chooseGoal(game, pid) {
    const p = game.players[pid];
    const hand = p.hand;
    const options = [];
    if (raidDanger(game, pid)) {
        if (game.validActivateSpots(pid).length)
            options.push({ kind: 'activate', cost: deficit(hand, COSTS.activate) - 1 });
        else if (game.validGuardSpots(pid).length)
            options.push({ kind: 'guard', cost: deficit(hand, COSTS.guard) - 1 });
    }
    if (game.validStrongholdSpots(pid).length)
        options.push({ kind: 'stronghold', cost: deficit(hand, COSTS.stronghold) });
    if (p.outpostsLeft > 0 && game.validOutpostSpots(pid).length) {
        options.push({ kind: 'outpost', cost: deficit(hand, COSTS.outpost) });
    }
    else if (p.outpostsLeft > 0) {
        const next = bestExpansion(game, pid);
        if (next)
            options.push({ kind: next.kind, cost: deficit(hand, COSTS[next.kind]) + 0.5 });
    }
    if (game.deckSize)
        options.push({ kind: 'card', cost: deficit(hand, COSTS.card) + 1.5 });
    return argmax(options, (o) => -o.cost)?.kind ?? 'card';
}
function stormHurts(game, pid) {
    const h = game.board.hexes[game.storm];
    return h.number !== null && h.vertices.some((v) => game.buildings[v]?.owner === pid);
}
function chooseStormHex(game, pid) {
    const hexes = [...game.stormSpots(), ...game.maelstromSpots()].map((id) => game.board.hexes[id]);
    const rival = (o) => 1 + game.publicVp(o) / 5 + (handSize(game.players[o]) > 0 ? 1 : 0);
    if (isEasy(game, pid)) {
        const fine = hexes.filter((h) => h.kind === 'land' && !h.vertices.some((v) => game.buildings[v]?.owner === pid));
        if (fine.length)
            return fine[Math.floor(whim(game, pid, 5) * fine.length)].id;
    }
    const leader = isHard(game, pid) ? argmax(game.players.filter((o) => o.id !== pid), (o) => game.publicVp(o.id))?.id : undefined;
    return argmax(hexes, (h) => {
        if (h.kind === 'sea') {
            let score = -0.5;
            for (const e of h.edges) {
                const o = game.ships[e];
                if (o !== null)
                    score += o === pid ? -2 : rival(o);
            }
            return score;
        }
        if (h.number === null)
            return -0.5;
        let score = 0;
        for (const v of h.vertices) {
            const b = game.buildings[v];
            if (!b)
                continue;
            const w = tokenPips(h.number) * (b.type === 'stronghold' ? 2 : 1);
            if (b.owner === pid)
                score -= w * 3;
            else
                score += w * (1 + game.publicVp(b.owner) / 5 + (b.owner === leader ? 1 : 0)) + (handSize(game.players[b.owner]) > 0 ? 1 : 0);
        }
        return score;
    }).id;
}
function chooseGold(game, pid) {
    const p = game.players[pid];
    const hand = { ...p.hand };
    const bank = { ...game.bank };
    const cost = COSTS[chooseGoal(game, pid)];
    const out = emptyRes();
    for (let i = 0; i < p.goldOwed; i++) {
        const r = argmax(RESOURCES.filter((x) => bank[x] > 0), (x) => (hand[x] < (cost[x] ?? 0) ? 10 : 0) - hand[x]);
        if (!r)
            break;
        out[r]++;
        hand[r]++;
        bank[r]--;
    }
    return out;
}
function rushMove(game, pid) {
    if (!game.rules.rushMode || pid === game.current || !game.mayBuild(pid))
        return null;
    const hall = game.rules.raiders ? hallToRaise(game, pid) : null;
    if (hall)
        return () => game.raiseHall(hall, pid);
    if (raidDanger(game, pid) && game.canAfford(pid, 'activate')) {
        const v = game.validActivateSpots(pid)[0];
        if (v !== undefined)
            return () => game.activateGuard(v, pid);
    }
    if (game.canAfford(pid, 'stronghold')) {
        const v = argmax(game.validStrongholdSpots(pid), (s) => resCount(vertexYield(game, s, true)));
        if (v !== null)
            return () => game.buildStronghold(v, pid);
    }
    if (game.canAfford(pid, 'outpost')) {
        const ctx = context(game, pid);
        const v = argmax(game.validOutpostSpots(pid), (s) => spotValue(game, pid, s, ctx));
        if (v !== null)
            return () => game.buildOutpost(v, pid);
    }
    const goal = chooseGoal(game, pid);
    if ((goal === 'road' || goal === 'ship') && game.canAfford(pid, goal)) {
        const next = bestExpansion(game, pid, [goal]);
        if (next)
            return () => buildEdge(game, next, pid);
    }
    if (goal === 'card' && game.canAfford(pid, 'card') && game.deckSize)
        return () => game.buyCard(pid);
    return null;
}
function rushBuilder(game) {
    if (!game.rules.rushMode)
        return null;
    for (const p of game.players) {
        if (!p.isBot)
            continue;
        const move = rushMove(game, p.id);
        if (move)
            return move;
    }
    return null;
}
const goldBot = (game) => game.players.find((p) => p.isBot && p.goldOwed > 0) ?? null;
const dropBot = (game) => game.players.find((p) => p.isBot && p.hallDrop > 0) ?? null;
const awaitsPick = (game) => (game.phase === 'main' || game.phase === 'trailblazer') && game.players.some((p) => !p.isBot && (p.goldOwed > 0 || p.hallDrop > 0));
function chooseVictim(game) {
    const all = game.stealTargets();
    const rich = all.filter((t) => handSize(game.players[t]) > 0);
    const targets = rich.length ? rich : all;
    if (isEasy(game, game.current))
        return targets[Math.floor(whim(game, game.current, 7) * targets.length)];
    return argmax(targets, (t) => game.publicVp(t) * 10 + handSize(game.players[t]));
}
function chooseDiscard(game, pid) {
    const p = game.players[pid];
    const hand = { ...p.hand };
    const goods = { ...p.goods };
    const cost = COSTS[chooseGoal(game, pid)];
    const out = { res: emptyRes(), goods: emptyGoods() };
    for (let i = 0; i < game.pendingDiscard[pid]; i++) {
        const held = [...RESOURCES.filter((x) => hand[x] > 0), ...GOODS.filter((g) => goods[g] > 0)];
        const x = isEasy(game, pid)
            ? held[Math.floor(whim(game, pid, 11 + i) * held.length)]
            : argmax(held, (c) => (isGood(c) ? goods[c] - goodNeed(game, pid, c) * 1.2 : hand[c] - (cost[c] ?? 0) * 1.5));
        if (isGood(x)) {
            goods[x]--;
            out.goods[x]++;
        }
        else {
            hand[x]--;
            out.res[x]++;
        }
    }
    return out;
}
function tryBankTrade(game, pid, goal) {
    const hand = game.players[pid].hand;
    const cost = COSTS[goal];
    const need = RESOURCES.filter((r) => hand[r] < (cost[r] ?? 0) && game.bank[r] > 0);
    const good = game.rules.raiders ? spareGood(game, pid) : null;
    if (good && need.length) {
        game.bankTrade(good, need[0]);
        return true;
    }
    const easy = isEasy(game, pid);
    for (const r of need) {
        const give = argmax(RESOURCES.filter((g) => g !== r && hand[g] - (cost[g] ?? 0) >= game.tradeRatio(pid, g) && (!easy || game.tradeRatio(pid, g) < 4)), (g) => hand[g] - (cost[g] ?? 0) - game.tradeRatio(pid, g));
        if (give) {
            game.bankTrade(give, r);
            return true;
        }
    }
    return false;
}
function tryPlayCard(game, pid) {
    const playable = game.playableCards(pid);
    if (!playable.length)
        return false;
    const p = game.players[pid];
    if (playable.includes('scout')) {
        const wantsWarden = p.scoutsPlayed + 1 >= WARDEN_MIN &&
            game.wardenHolder !== pid &&
            (game.wardenHolder === null || p.scoutsPlayed + 1 > game.players[game.wardenHolder].scoutsPlayed);
        if (stormHurts(game, pid) || wantsWarden) {
            game.playCard('scout');
            return true;
        }
    }
    const goal = chooseGoal(game, pid);
    const cost = COSTS[goal];
    const missing = RESOURCES.flatMap((r) => Array(Math.max(0, (cost[r] ?? 0) - p.hand[r])).fill(r));
    if (playable.includes('windfall') && missing.length > 0 && missing.length <= 2) {
        const picks = [...missing];
        while (picks.length < 2)
            picks.push(argmax([...RESOURCES], (r) => -p.hand[r]));
        if (picks.every((r) => game.bank[r] >= picks.filter((x) => x === r).length)) {
            game.playCard('windfall', { resources: [picks[0], picks[1]] });
            return true;
        }
    }
    if (playable.includes('trailblazer') && game.validOutpostSpots(pid).length === 0 && bestExpansion(game, pid) !== null) {
        game.playCard('trailblazer');
        return true;
    }
    if (playable.includes('embargo') && missing.length > 0) {
        const target = argmax(missing, (r) => game.players.reduce((s, o) => s + (o.id === pid ? 0 : Math.min(2, o.hand[r])), 0));
        game.playCard('embargo', { resource: target });
        return true;
    }
    return false;
}
function buildEdge(game, next, pid = game.current) {
    if (next.kind === 'road')
        game.buildRoad(next.edge, pid);
    else
        game.buildShip(next.edge, pid);
}
function mainStep(game, pid) {
    const p = game.players[pid];
    if (tryPlayCard(game, pid))
        return;
    if (tryHallCards(game, pid))
        return;
    const hall = game.rules.raiders ? hallToRaise(game, pid) : null;
    if (hall)
        return game.raiseHall(hall);
    if (tryGuards(game, pid))
        return;
    if (game.canAfford(pid, 'stronghold')) {
        const v = argmax(game.validStrongholdSpots(pid), (s) => resCount(vertexYield(game, s, true)));
        if (v !== null)
            return game.buildStronghold(v);
    }
    if (game.canAfford(pid, 'outpost')) {
        const ctx = context(game, pid);
        const v = argmax(game.validOutpostSpots(pid), (s) => spotValue(game, pid, s, ctx));
        if (v !== null)
            return game.buildOutpost(v);
    }
    const goal = chooseGoal(game, pid);
    if ((goal === 'road' || goal === 'ship') && game.canAfford(pid, goal)) {
        const next = bestExpansion(game, pid, [goal]);
        if (next)
            return buildEdge(game, next);
    }
    if (goal === 'card' && game.canAfford(pid, 'card') && game.deckSize) {
        game.buyCard();
        return;
    }
    const easy = isEasy(game, pid);
    const spareKinds = easy ? [] : ['road', 'ship'].filter((k) => game.canAfford(pid, k) && spare(p.hand, COSTS[k], COSTS[goal]));
    const extra = spareKinds.length ? bestExpansion(game, pid, spareKinds) : null;
    if (extra && extra.score >= SPARE_BUILD_MIN)
        return buildEdge(game, extra);
    if (tryBankTrade(game, pid, goal))
        return;
    if (!easy && handSize(p) > game.discardLimitFor(pid)) {
        if (game.canAfford(pid, 'card') && game.deckSize) {
            game.buyCard();
            return;
        }
        const kinds = ['road', 'ship'].filter((k) => game.canAfford(pid, k));
        const next = kinds.length ? bestExpansion(game, pid, kinds) : null;
        if (next)
            return buildEdge(game, next);
        const hall = isHard(game, pid) && game.rules.raiders ? hallToRaise(game, pid) : null;
        if (hall)
            return game.raiseHall(hall);
    }
    game.endTurn();
}
function setupStep(game, pid) {
    const ctx = context(game, pid);
    if (game.setupStage === 'outpost') {
        const spots = game.setupSpots();
        if (isEasy(game, pid) && spots.length > 1) {
            const ranked = [...spots].sort((a, b) => spotValue(game, pid, b, ctx) - spotValue(game, pid, a, ctx)).slice(0, 6);
            game.placeSetupOutpost(ranked[Math.floor(whim(game, pid, 13) * ranked.length)]);
        }
        else
            game.placeSetupOutpost(argmax(spots, (v) => spotValue(game, pid, v, ctx)));
    }
    else {
        const roads = game.validRoadSpots(pid);
        const ships = roads.length ? [] : game.validShipSpots(pid);
        if (ships.length)
            game.placeSetupShip(argmax(ships, (e) => prospect(game, pid, e, 'ship', ctx)));
        else
            game.placeSetupRoad(argmax(roads, (e) => prospect(game, pid, e, 'road', ctx)));
    }
}
function pendingTradeResponder(game) {
    const o = game.tradeOffer;
    if (!o || !game.tradeOpen())
        return null;
    const bot = game.players.find((p) => p.isBot && p.id !== o.from && o.responses[p.id] === null);
    return bot ? bot.id : null;
}
export function botNeedsToAct(game) {
    if (game.phase === 'over')
        return false;
    if (pendingTradeResponder(game) !== null || goldBot(game) || dropBot(game))
        return true;
    if (game.phase === 'discard')
        return game.players.some((p) => p.isBot && game.pendingDiscard[p.id] > 0);
    const turnBot = game.mover === game.current ? game.currentPlayer.isBot && !awaitsPick(game) : game.players[game.mover].isBot;
    return turnBot || rushBuilder(game) !== null;
}
export function botStep(game) {
    if (game.phase === 'over')
        return false;
    const responder = pendingTradeResponder(game);
    if (responder !== null) {
        const o = game.tradeOffer;
        game.respondTrade(responder, botAcceptsTrade(game, responder, o.get, o.give, o.from));
        return true;
    }
    const miner = goldBot(game);
    if (miner) {
        game.takeGold(miner.id, chooseGold(game, miner.id));
        return true;
    }
    const dropper = dropBot(game);
    if (dropper) {
        game.dropHallCard(dropper.id, chooseHallDrop(game, dropper.id));
        return true;
    }
    if (game.phase === 'discard') {
        const bot = game.players.find((p) => p.isBot && game.pendingDiscard[p.id] > 0);
        if (!bot)
            return false;
        const d = chooseDiscard(game, bot.id);
        game.discard(bot.id, d.res, d.goods);
        return true;
    }
    const rush = rushBuilder(game);
    if (rush) {
        rush();
        return true;
    }
    if (game.mover !== game.current) {
        if (!game.players[game.mover].isBot)
            return false;
        offTurnStep(game, game.mover);
        return true;
    }
    const pid = game.current;
    const p = game.players[pid];
    if (!p.isBot)
        return false;
    if (awaitsPick(game))
        return false;
    const budget = actionBudget.get(game);
    if (!budget || budget.turn !== game.turn)
        actionBudget.set(game, { turn: game.turn, count: 0 });
    const spent = actionBudget.get(game);
    spent.count++;
    const maxActions = isEasy(game, pid) ? EASY_ACTIONS_PER_TURN : MAX_ACTIONS_PER_TURN;
    switch (game.phase) {
        case 'setup':
            setupStep(game, pid);
            return true;
        case 'roll':
            if (game.playableCards(pid).includes('scout') && stormHurts(game, pid))
                game.playCard('scout');
            else if (!isEasy(game, pid) && p.hallCards.includes('omen') && game.mayPlayHallCard(pid, 'omen'))
                game.playHallCard('omen', undefined, { dice: omenDice(game, pid) });
            else
                game.roll();
            return true;
        case 'storm':
            game.moveStorm(chooseStormHex(game, pid));
            return true;
        case 'steal':
            game.steal(chooseVictim(game));
            return true;
        case 'informer':
            game.takeInformerCard(chooseInformerCard(game, pid));
            return true;
        case 'trailblazer': {
            const next = bestExpansion(game, pid);
            if (!next || spent.count > MAX_ACTIONS_PER_TURN)
                game.endTurn();
            else
                buildEdge(game, next);
            return true;
        }
        case 'main':
            if (spent.count > maxActions)
                game.endTurn();
            else
                mainStep(game, pid);
            return true;
        default:
            return false;
    }
}
function offTurnStep(game, pid) {
    switch (game.phase) {
        case 'storm':
            game.moveStorm(chooseStormHex(game, pid));
            return;
        case 'steal':
            game.steal(chooseVictim(game));
            return;
        case 'informer':
            game.takeInformerCard(chooseInformerCard(game, pid));
            return;
        case 'trailblazer': {
            const next = bestExpansion(game, pid);
            if (next)
                buildEdge(game, next, pid);
            else
                game.endFreeRoads();
            return;
        }
    }
}
export function chooseHallDrop(game, pid) {
    const cards = game.players[pid].hallCards;
    return [...cards].reverse().find((c) => !game.hallCardUseful(pid, c)) ?? cards[cards.length - 1];
}
export function chooseInformerCard(game, pid) {
    const cards = game.players[game.informerFrom].hallCards;
    return cards.find((c) => game.hallCardUseful(pid, c)) ?? cards[0];
}
export function forceMove(game, pid) {
    const setupAt = game.phase === 'setup' ? game.setupIndex : null;
    for (let i = 0; i < 12 && game.phase !== 'over' && game.waitingOn().includes(pid); i++) {
        if (setupAt !== null && (game.phase !== 'setup' || game.setupIndex !== setupAt))
            break;
        if (game.players[pid].goldOwed > 0) {
            game.autoPick(pid);
            continue;
        }
        if (game.players[pid].hallDrop > 0) {
            const cards = game.players[pid].hallCards;
            game.dropHallCard(pid, cards[cards.length - 1]);
            continue;
        }
        switch (game.phase) {
            case 'discard': {
                const d = chooseDiscard(game, pid);
                game.discard(pid, d.res, d.goods);
                break;
            }
            case 'setup':
                setupStep(game, pid);
                break;
            case 'roll':
                game.roll();
                break;
            case 'storm':
                game.moveStorm(chooseStormHex(game, pid));
                break;
            case 'steal':
                game.steal(chooseVictim(game));
                break;
            case 'informer':
                game.takeInformerCard(chooseInformerCard(game, pid));
                break;
            default:
                if (game.phase === 'trailblazer' && game.mover !== game.current) {
                    game.endFreeRoads();
                    break;
                }
                if (game.tradeOffer?.from === pid)
                    game.cancelTrade(pid);
                for (const o of game.players)
                    if (o.goldOwed > 0)
                        game.autoPick(o.id);
                for (const o of game.players)
                    while (o.hallDrop > 0)
                        game.dropHallCard(o.id, o.hallCards[o.hallCards.length - 1]);
                game.endTurn();
        }
    }
}
export function timeOut(game, late) {
    if (!late.length)
        return;
    game.announce('timeUp', { names: late.map((i) => game.players[i].name).join(', ') });
    for (const pid of late) {
        try {
            forceMove(game, pid);
        }
        catch (err) {
            console.error('Forced move failed', err);
        }
    }
}
export function botAcceptsTrade(game, botId, botGives, botGets, from = game.current) {
    const p = game.players[botId];
    const hand = p.hand;
    if (RESOURCES.some((r) => (botGives[r] ?? 0) > hand[r]))
        return false;
    if (GOODS.some((g) => (botGives[g] ?? 0) > p.goods[g]))
        return false;
    const level = levelOf(game, botId);
    if (level !== 'easy' && game.publicVp(from) >= game.targetVp - (level === 'hard' ? 3 : 2))
        return false;
    const cost = COSTS[chooseGoal(game, botId)];
    let gain = 0;
    let loss = 0;
    for (const r of RESOURCES) {
        const need = cost[r] ?? 0;
        for (let i = 0; i < (botGets[r] ?? 0); i++)
            gain += hand[r] + i < need ? 2 : 0.8;
        for (let i = 0; i < (botGives[r] ?? 0); i++) {
            const left = hand[r] - i - 1;
            loss += left < need ? 2.2 : left >= 2 ? 0.6 : 1;
        }
    }
    for (const g of GOODS) {
        const need = goodNeed(game, botId, g);
        for (let i = 0; i < (botGets[g] ?? 0); i++)
            gain += p.goods[g] + i < need ? 2 : 0.6;
        for (let i = 0; i < (botGives[g] ?? 0); i++)
            loss += p.goods[g] - i - 1 < need ? 2.2 : 0.8;
    }
    return gain - loss >= (level === 'easy' ? -0.6 : level === 'hard' ? 0.8 : 0.3);
}
