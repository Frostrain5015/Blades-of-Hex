import { Unit } from '../../../js/Unit.js';
import { getBoardCamera } from '../../../js/boardCamera.js';
import { settings } from '../../../js/settingsRuntime.js';
import { playSound, stopBattleBGM } from '../../../js/audio.js';
import { HEX_SIZE } from '../../../js/canvasRuntime.js';
import { clearselection, updateUI } from '../../../js/state.js';
import { attackUnit, getAttackableTiles, getMovableTiles, moveUnit, updateDistrictColor } from '../../../js/gameLogic.js';
import { hexDistance } from '../../../rules/hex.js';
import { getRound } from '../../../rules/turns.js';
import { AI_ACTION_DELAY_MS } from '../../../ai/presentationTiming.js';
import { animate, createSequence, delay } from './sequence.js';
import { CAMPAIGN_RESULT_BOARD_HOLD_MS } from '../../runtime/resultTiming.js';
import { createTheatreCurtain, playTheatre } from './theatre.js';
import { drillObjectives, DRILL_GALLERY_EDGE } from './drillMap.js';
import { command, oath, orders, rideOut, rollCall } from './drillScript.js';
import { checkColors, takeFlag, REQUIRED_CHECKS } from './drillRules.js';
import { guideRecruits } from './drillPresentation.js';
import { drillCourt, showDrillGallery } from './drillGallery.js';

const quiet = () => settings.reducedMotion || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const now = () => performance.now();
const battlefield = (beats, signal, onBeat) => playTheatre({
    scene:'battle', title:'陆军操场', beats, signal, onBeat
});

export function createDrillFlow(state, api, objectives) {
    const sequence = createSequence(state);
    let field, camera, gallery, guide, retreat, casualty;
    let ready = false, finished = false;
    const playing = () => field && !finished && !sequence.signal.aborted && !state.gameOver;
    const crown = () => state.factions.crown;
    const guard = () => state.factions.guard;
    const status = (id, value) => {
        if (state.objectiveStates[id] !== value) api.setObjectiveStatus(id, value);
    };

    function refresh() {
        const main = objectives.center;
        if (field.center === 'crown') {
            const count = REQUIRED_CHECKS - field.held;
            main.title = count ? '守住中旗 · 还需' + count + '轮' : '守住中旗';
            main.detail = '挡住近卫的反攻。若中旗被夺回，须重新守满两轮。';
        } else {
            main.title = field.taken ? '夺回中旗' : drillObjectives.center.title;
            main.detail = drillObjectives.center.detail;
        }
        if (field.westLost) status('west','failed');
        api.refreshObjectives();
    }

    // Both a move into the empty city and native melee advance land here.
    // We track scoring consequences, not tile control or any flag artwork.
    function recordCapture({cityTile,campKey}) {
        if (!playing()) return;
        const target = cityTile === field.flags.center ? 'center' : cityTile === field.flags.west ? 'west' : null;
        if (!target || !takeFlag(field,target,campKey)) return;
        if (target === 'center' && campKey === 'crown') guide.done('capture');
        refresh();
    }

    async function pan(to, ms, signal) {
        if (quiet() || !camera || signal.aborted) return;
        const from = { ...camera.view };
        await animate(ms, t => camera.pan(from, to, t / ms), signal);
    }

    async function opening(signal) {
        if (camera && !quiet()) {
            const start = { x:drillCourt.x, y:drillCourt.y+42, zoom:Math.max(camera.home.zoom,2.0) };
            camera.pan(start,start,1);
        }
        await playTheatre({ ...rollCall, signal });
        if (signal.aborted) return;
        await battlefield(command, signal);
        if (camera) await pan(camera.home, 800, signal);
        if (!playing()) return;
        ready = true;
        guide.suggest();
    }

    // Riders arrive at the western perimeter *after* the first check. Never
    // displace a player who anticipated the manoeuvre or give a free attack.
    function muster() {
        if (field.mustered || !playing()) return 0;
        let arrival = 0;
        field.mustered = true;
        field.raidRound = field.round;
        for (const [id,q,r] of [['rider-a',-5,-2], ['rider-b',-4,-3]]) {
            const anchor = state.tileMap.get(q+','+r);
            const free = state.tiles.filter(t => !t.unit && !t.renderOnly && t.playable !== false
                && t.r < 0 && t.r > -DRILL_GALLERY_EDGE && t.q + t.r * .5 < -2 && t !== field.flags.center);
            const tile = free.sort((a,b) => hexDistance(a,anchor) - hexDistance(b,anchor))[0];
            if (!tile) continue;
            const horse = new Unit('cavalry', guard(), tile, true, id);
            horse._rankLocked = true;
            horse.canAct = false;
            // Enter from the perimeter, not the game's "newly recruited"
            // burst. The native path affects presentation only, never MP.
            if (!quiet()) {
                const spacing = HEX_SIZE * Math.sqrt(3);
                const path = [3,2,1,0].map(n => ({ x:tile.x - n*spacing, y:tile.y }));
                horse.startMovePath?.(path, { delayMs:id === 'rider-a' ? 0 : 90 });
                arrival = Math.max(arrival,(horse.movePathStart || 0)+(horse.movePathDuration || 0));
            }
        }
        playSound('move');
        status('west', 'active');
        refresh();
        updateUI();
        return Math.max(0,arrival-now());
    }

    async function ride(signal) {
        const west = field.flags.west;
        const beats = rideOut(!!api.findUnit('titus'), west.unit?.camp === crown());
        // First frame includes the dais from which the signal is given.
        // Keep one westward pan for the actual arrival.
        await battlefield(beats, signal, async (beat,i) => {
            if (i===0) {
                await pan({x:drillCourt.x-42,y:drillCourt.y+45,zoom:Math.max(camera?.home.zoom || 1,1.66)},420,signal);
                return;
            }
            if (beat.cut !== 'ride') return;
            await pan({x:west.x,y:west.y-105,zoom:Math.max(camera?.home.zoom || 1,1.8)}, 500, signal);
            if (!signal.aborted) await delay(muster(), signal);
        });
        if (signal.aborted) return;
        muster(); // skip / no DOM: the order is still binding.
        if (camera) await pan(camera.home, 560, signal);
    }

    async function victory(signal) {
        finished = true;
        guide.dispose();
        stopBattleBGM();
        status('center','completed');
        if (!field.westLost) status('west','completed');
        api.showFinalObjectiveCompletion?.();
        try { await delay(CAMPAIGN_RESULT_BOARD_HOLD_MS,signal); }
        finally { if (!signal.aborted) api.hideFinalObjectiveCompletion?.(); }
        if (signal.aborted) return;
        const curtain = typeof document === 'undefined' ? null : createTheatreCurtain(signal);
        try {
            for (const act of [oath, orders]) {
                if (signal.aborted) return;
                await playTheatre({ ...act, signal, sharedCurtain:curtain });
            }
            if (signal.aborted) return;
            api.win('', { saveProgress:!field.cheated,boardHeld:true });
            await curtain?.fade(0);
        } finally {
            curtain?.uncover();
        }
    }

    function defeat() {
        if (!playing()) return;
        finished = true;
        guide.dispose();
        sequence.cancel();
        stopBattleBGM();
        state.aiActing = false;
        retreat = createSequence(state);
        retreat.run(async signal => {
            const tile = casualty?.tile || api.findUnit('marcus')?.tile;
            const impact = Math.max(0, (casualty?.at || 0) - now());
            await Promise.all([
                tile && pan({x:tile.x,y:tile.y-12,zoom:Math.max(camera?.view.zoom || 1,1.9)},480,signal),
                delay(impact + CAMPAIGN_RESULT_BOARD_HOLD_MS,signal)
            ]);
            if (!signal.aborted && !state.gameOver) api.fail('马库斯被判退场。先锋旗归近卫第三纵队。',{boardHeld:true});
        });
    }

    function judge() {
        if (!playing()) return;
        const result = checkColors(field);
        refresh();
        if (result === 'ride') return sequence.cinematic(ride);
        if (result === 'won') return sequence.cinematic(victory);
    }

    // The standard combat and movement rules govern both teams. Infantry
    // contest the centre; riders prioritise the unguarded camp. No bypass
    // of the ditch, occupied hexes, zones of control or counterattacks.
    async function oppose(unit, signal) {
        if (!unit?.canAct || unit.isNewRecruit || unit.hp <= 0) return;
        const rider = unit.type === 'cavalry';
        const goal = rider && (!field.westLost || field.round === field.raidRound + 1) ? field.flags.west : field.flags.center;
        const distance = tile => hexDistance(tile, goal);
        const pick = () => getAttackableTiles(unit, {forAiAction:true})
            .filter(t => t.unit?.camp === crown()).sort((a,b) => distance(a) - distance(b) || a.unit.hp-b.unit.hp)[0];
        const defend = unit.tile === goal;
        if (!defend && (!pick() || !goal.unit || rider)) {
            const moves = getMovableTiles(unit).filter(t => !t.unit);
            const next = moves.sort((a,b) => distance(a) - distance(b))[0];
            if (next && distance(next) < distance(unit.tile)) {
                moveUnit(unit, next);
                const finish = (unit.movePathStart || now()) + (unit.movePathDuration || 0);
                await delay(Math.max(60,finish-now()+30),signal);
            }
        }
        if (!playing() || !unit.canAct || !unit.tile || unit.hp <= 0) return;
        const target = pick();
        if (!target) return;
        attackUnit(unit, target.unit, {forAiAction:true,holdPosition:unit.tile === goal});
        await delay(quiet() ? 100 : Math.max(420,AI_ACTION_DELAY_MS),signal);
    }

    async function guardTurn(signal) {
        if (!playing()) return;
        state.aiActing = true;
        guide.hide();
        try {
            for (const id of ['flag-guard','wing-guard','rider-a','rider-b']) {
                if (!playing() || state.currentCamp !== guard()) return;
                const unit = api.findUnit(id);
                if (!unit || unit.camp !== guard()) continue;
                await oppose(unit, signal);
                if (!signal.aborted) clearselection({preserveInspection:true});
            }
            if (!playing()) return;
            await delay(quiet() ? 100 : 460, signal);
            if (playing()) await judge();
        } finally {
            if (!signal.aborted) {
                state.aiActing = false;
                clearselection({preserveInspection:true});
                updateUI();
            }
        }
    }

    return {
        onLevelStarted() {
            field = state._drill;
            camera = getBoardCamera(state);
            gallery = showDrillGallery(state,camera);
            guide = guideRecruits(state, field, api);
            sequence.run(opening);
        },
        onTurnStarted({camp}) {
            if (!playing()) return;
            if (camp === crown()) {
                field.round = getRound(state);
                if (ready) guide.suggest();
            } else if (camp === guard()) {
                sequence.run(guardTurn, {allowInspection:true});
            }
        },
        onTurnEnded({camp}) {
            if (!playing() || !ready || camp !== crown()) return;
            guide.done('turn');
            guide.hide();
        },
        onTileSelected({unit}) {
            if (!playing() || !ready || state.currentCamp !== crown()) return;
            if (unit?.camp === crown()) guide.done('select');
            guide.suggest();
        },
        onCityCaptured:recordCapture,
        onUnitMoved({unit}) {
            if (!playing() || unit.camp !== crown()) return;
            guide.done('move');
            if (state.tiles.some(t => t.unit?.camp === guard() && t.unit._flankingMoralePenalty > 0)) {
                guide.done('flank');
            }
            guide.suggest();
        },
        onCombatResolved({attackerCamp, attackerId}) {
            if (!playing()) return;
            if (attackerCamp === crown()) {
                guide.done('attack');
                if (attackerId === 'marcus' || api.findUnit('marcus')?._centurionTriggered) guide.done('centurion');
            }
            if (attackerCamp === crown()) queueMicrotask(() => {
                if (!playing()) return;
                if (state.tiles.some(t => t.unit?.camp === guard() && t.unit._flankingMoralePenalty > 0)) {
                    guide.done('flank');
                }
                guide.suggest();
            });
        },
        onUnitHpChanged({unit,newHp}) {
            if (unit?.id === 'marcus' && newHp <= 0) casualty = {tile:unit.tile,at:unit._deferImpactFxUntil};
        },
        onUnitKilled({unitId}) {
            if (unitId === 'marcus') defeat();
        },
        onSkipBattle() {
            if (!playing() || !ready || state.currentCamp !== crown() || state._campaignSequence || state._campaignInputLock) return 'blocked';
            field.cheated = true;
            guide.hide();
            sequence.run(async signal => {
                if (field.riders) { await victory(signal); return; }
                const sentry = field.flags.center.unit;
                if (sentry?.camp === guard()) sentry.destroy(null,null,{force:true});
                updateDistrictColor(field.flags.center,crown());
                field.held = 1;
                field.riders = true;
                refresh();
                await ride(signal);
            });
            return 'advanced';
        },
        dispose() {
            ready = false;
            finished = true;
            sequence.cancel();
            retreat?.cancel();
            gallery?.();
            guide?.dispose();
            delete state._drill;
        }
    };
}
