export const TIMER_RANGE = { min: 10, max: 600 };
export const TIMER_PRESETS = [30, 60, 90, 120, 180, 300];
export const isTurnTimer = (v) => v === 0 || (Number.isInteger(v) && v >= TIMER_RANGE.min && v <= TIMER_RANGE.max);
export class TurnClock {
    onTimeUp;
    unitMs;
    deadline = null;
    handle = null;
    key = '';
    turnDeadline = 0;
    discardDeadline = 0;
    discardSince = null;
    constructor(onTimeUp, unitMs = 1000) {
        this.onTimeUp = onTimeUp;
        this.unitMs = unitMs;
    }
    update(g, secs) {
        this.stop();
        if (!secs || g.phase === 'over')
            return;
        const now = Date.now();
        const key = g.phase === 'setup' ? `setup ${g.setupIndex}` : `turn ${g.turn}`;
        if (key !== this.key) {
            this.key = key;
            this.turnDeadline = now + secs * this.unitMs;
            this.discardSince = null;
        }
        if (g.phase === 'discard') {
            if (this.discardSince === null) {
                this.discardSince = now;
                this.discardDeadline = now + Math.max(20, Math.round(secs / 3)) * this.unitMs;
            }
        }
        else if (this.discardSince !== null) {
            this.turnDeadline += now - this.discardSince;
            this.discardSince = null;
        }
        if (!g.waitingOn().some((i) => !g.players[i].isBot))
            return;
        const deadline = g.phase === 'discard' ? this.discardDeadline : this.turnDeadline;
        this.deadline = deadline;
        this.handle = setTimeout(() => {
            this.handle = null;
            this.deadline = null;
            const late = g.waitingOn().filter((i) => !g.players[i].isBot);
            if (late.length)
                this.onTimeUp(late);
        }, Math.max(0, deadline - now));
    }
    remaining() {
        return this.deadline === null ? undefined : Math.max(0, this.deadline - Date.now());
    }
    stop() {
        if (this.handle)
            clearTimeout(this.handle);
        this.handle = null;
        this.deadline = null;
    }
    reset() {
        this.stop();
        this.key = '';
    }
}
