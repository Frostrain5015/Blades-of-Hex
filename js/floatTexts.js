// 跳字统一队列：伤害/治疗/护盾/城市 HP 浮字的唯一入口。
//
// 设计要点：
// - 所有条目在产生时同步登记（即使显示有延迟 delayMs），因此广播快照能完整捕获；
//   远端按同一批条目重放（replayFloatTexts），两端看到同一序列、同一节奏。
// - 同地块条目按 FLOAT_TEXT_GAP_MS 节拍错峰播放，替代手写的 setTimeout 错开逻辑。
// - 零延迟条目立即进活动数组（damageTexts/healTexts/shieldTexts），保持既有即时行为；
//   延迟/错峰条目进 gameState.floatTextPending，由渲染帧 flushFloatTexts 到期搬入。
// - 每个条目（含算好的 finalDelay）追加到 gameState._pendingFloatTexts，
//   broadcastAction 时 drain 进 effectData.floatTexts（cap 300 防单机模式膨胀）。
// - 事件自复制路径（fx:celestineOraclePulse / fx:aureliaOath / fx:hpDeltaTexts 等
//   两端各自 emit 一次的）入队时传 { broadcast: false }，避免远端双重出字。
// - setFloatTextsSuppressed 用于远端重放中需要重跑游戏逻辑的分支（如闪电卡远端
//   调 applyDamage），抑制本地产出，防止与 payload 重放双重出字。
//
// 本模块不 import state.js：state.js 经 commanderInterface → commander/index →
// 各 commander 模块会形成回边（commander 文件也 import 本模块），静态 import 会在
// commander 模块作为入口时触发 TDZ。改为由 state.js 在创建 gameState 后反向注册。
// 所有调用方也可经 options.gs 显式传入目标状态（headless 测试的自定义状态对象）。

import { queueDodgeMotion } from './dodgeMotion.js';
import { queuePurpleHeartImpact } from './purpleHeartImpactFx.js';
import { getCommanderWindupEnd } from './commanderImpactFx.js';
import { emit } from './eventBus.js';
import { MORALE_CONFIG } from '../rules/terrain.js';
import { ATTACK_READY_RESULTS } from '../rules/attackReadyLabels.js';
import { MAGIC_DAMAGE, isMagicDamageFloat } from '../rules/damageTypes.js';

let _stateRef = null;
export function setFloatTextsStateRef(ref) { _stateRef = ref; }
function _defaultState() { return _stateRef; }

export const FLOAT_TEXT_GAP_MS = 400;
const MAX_CAPTURE = 300;
const SHIELD_GAIN_GAP_MS = 400;
const AURA_RESULT_LABELS=Object.freeze({
    guardDefense:['防御提高','防御降低'],
    guardSharing:['获得伤害分担','失去伤害分担'],
    courageDamage:['伤害提高','伤害降低'],
    courageMorale:['免疫夹击士气下降','失去夹击士气免疫'],
    stallerDefense:['远程防御提高','远程防御降低'],
    snare:['缚足','解除缚足',true],
    irisAp:['行动力上限提高','行动力上限降低'],
    irisDodge:['获得闪避','失去闪避']
});
const STATUS_RESULT_LABELS=Object.freeze({poison:'中毒',imprison:'禁锢'});

/**
 * Report a resolved result rather than a skill name or a raw HP delta.
 * damage.amount is payable damage after mitigation, before the target's HP floor.
 * shield.before/after are total shield; expired means duration ran out,
 * not consumption by a hit. Presentation only: the caller owns mutations.
 */
export function enqueueResultFloatText(entry, options = {}) {
    if (!entry) return null;
    const { result, amount, before, after, expired, name, status, stat, ...point } = entry;
    if (result === 'wardCoverage') {
        if (typeof before!=='boolean' || typeof after!=='boolean' || before===after) return null;
        return enqueueFloatText({...point,kind:'shield',value:0,text:after?'护盾':'护盾失效',
            tone:after?undefined:'muted',shieldImpact:false,timeLeft:1050},options);
    }
    if (result === 'auraChange') {
        if (!Object.hasOwn(AURA_RESULT_LABELS,stat) || !Number.isFinite(before)
            || !Number.isFinite(after) || Math.abs(after-before)<1e-8) return null;
        const [gain,loss,negative=false]=AURA_RESULT_LABELS[stat];
        const increasing=after>before;
        const text=stat==='snare' && before>0 && after>0
            ? increasing ? '缚足加深' : '缚足减轻' : increasing ? gain : loss;
        return enqueueFloatText({...point,kind:'status',text,
            tone:increasing!==negative ? 'auraGain' : 'statReduced',value:0,timeLeft:1050},options);
    }
    if (result === 'statIncreased') {
        const label=stat==='damage' ? '伤害提高' : stat==='defense' ? '防御提高' : stat==='attack' ? '攻击提高' : stat==='critRate' ? '暴击率提高' : stat==='range' ? '射程提高' : null;
        return label && Number.isFinite(before) && Number.isFinite(after) && after-before>1e-8
            ? enqueueFloatText({...point,kind:'status',text:label,tone:'auraGain',value:0,timeLeft:1050},options)
            : null;
    }
    if (result === 'statReduced') {
        const label=stat==='attack' ? '攻击降低' : stat==='defense' ? '防御降低'
            : stat==='actionCap' ? '行动力上限降低' : stat==='critRate' ? '暴击率降低'
            : stat==='damage' ? '伤害降低' : stat==='range' ? '射程降低' : null;
        return label && Number.isFinite(before) && Number.isFinite(after) && before-after>1e-8
            ? enqueueFloatText({...point,kind:'status',text:label,tone:'statReduced',value:0,timeLeft:1050},options)
            : null;
    }
    if (result === 'specialization' || result === 'fortificationBuilt') {
        if (typeof name !== 'string' || !name.trim()) return null;
        const icon = result === 'specialization' ? '🎖️' : '🛠️';
        return enqueueFloatText({
            ...point, kind:'status', text:icon+name.trim(),
            tone:result === 'specialization' ? 'specialization' : 'construction', value:0, timeLeft:1060
        }, options);
    }
    if (result === 'cityDisabled') return before > 0 && after === 0 ? enqueueFloatText({
        ...point, kind:'status', text:'城市瘫痪', tone:'cityDisabled', value:0, timeLeft:1080
    }, options) : null;
    if (result === 'actAgain' || result === 'continueMoving') return enqueueFloatText({
        ...point,kind:'status',text:result==='actAgain'?'再次行动':'继续行动',tone:result,value:0,timeLeft:980
    },options);
    if (result === 'morale') {
        const morale=MORALE_CONFIG[amount];
        if(!morale || amount===2)return null;
        return enqueueFloatText({...point,kind:'status',text:morale.name,tone:'morale',
            value:0,moraleLevel:amount,timeLeft:1080},options);
    }
    if (result === 'concealment') return Array.isArray(point.visibleToCampKeys)&&point.visibleToCampKeys.length
        ? enqueueFloatText({...point,kind:'status',text:'隐匿',tone:'concealment',value:0,timeLeft:1000},options) : null;
    if (result === 'converted') return enqueueFloatText({
        ...point,kind:'status',text:'感化',tone:'converted',value:0,timeLeft:1050
    },options);
    if (result === 'cardGained') return enqueueFloatText({
        ...point, kind: 'status', text: '获得对策卡', tone: 'card', value: 0, timeLeft: 950
    }, options);
    if (result === 'statusApplied' || result === 'statusRemoved') {
        const readyEffect=result==='statusApplied' && Object.hasOwn(ATTACK_READY_RESULTS,status)
            ? ATTACK_READY_RESULTS[status] : null;
        const label=readyEffect?.label || (Object.hasOwn(STATUS_RESULT_LABELS,status) ? STATUS_RESULT_LABELS[status] : null);
        if (!label || (result==='statusApplied' && !(Number.isFinite(before) && Number.isFinite(after) && after>before))) return null;
        const removed=result==='statusRemoved';
        return enqueueFloatText({...point,kind:'status',text:removed?'解除'+label:label,
            tone:removed?'statusRemoved':readyEffect?'attackReady':status,value:0,timeLeft:950},options);
    }
    if (result === 'dodge') return enqueueFloatText({ ...point, kind: 'dodge', value: 0, text: '闪避', timeLeft: 900 }, options);
    if (result === 'damage' || result === 'heal') {
        const value = Math.round(amount);
        return Number.isFinite(value) && value > 0 ? enqueueFloatText({ ...point, kind: result, value }, options) : null;
    }
    if (result !== 'shield' || !Number.isFinite(before) || !Number.isFinite(after)) return null;
    const delta = Math.round(after - before);
    const shieldPoint = { ...point, kind: 'shield' };
    if (expired) return delta < 0 ? enqueueFloatText({
        ...shieldPoint, value: 0, text: '护盾失效', tone: 'muted'
    }, options) : null;
    if (delta === 0) return null;
    if (delta > 0 && before <= 0) {
        const delayMs = Math.max(0, point.delayMs || 0);
        enqueueFloatText({
            ...shieldPoint, delayMs, value: 0, text: '护盾', offsetY: 14, shieldImpact: false
        }, options);
        return enqueueFloatText({
            ...shieldPoint, value: delta, sign: '+',
            delayMs: delayMs + SHIELD_GAIN_GAP_MS, afterImpactMs: SHIELD_GAIN_GAP_MS
        }, options);
    }
    return enqueueFloatText({ ...shieldPoint, value: Math.abs(delta), sign: delta > 0 ? '+' : '-' }, options);
}

// 同地块错峰节拍表：tileKey -> 下一条允许显示的最早时刻
const _tileNextShowAt = new WeakMap();
function _tileSchedule(state) {
    const board=state._floatTextBoardToken ?? state.tiles;
    let scope=_tileNextShowAt.get(state);
    if (!scope || scope.board!==board) {
        scope={board,next:new Map()};
        _tileNextShowAt.set(state,scope);
    }
    return scope.next;
}
let _suppressed = false;
// 捕获抑制：延迟弹着（空袭/鱼雷等 setTimeout 落弹）回调内的跳字只显示、不进广播捕获。
// 远端在对应的弹着时刻会重跑同一段结算（applyDamage 等），自行推导出这批跳字；
// 若本地再捕获，会漏进下一次广播的 payload，远端在下个动作里看到"幽灵跳字"。
let _captureSuppressed = false;
let _impactTiming = null;

// 仅同步结算期间生效，让连带产生的护盾/治疗浮字也使用同一弹着时刻。
export function withFloatTextImpactTiming(startedAt, impactMs, resolve) {
    const previous = _impactTiming;
    const texts = new Map();
    const timing = { startedAt, impactMs, texts };
    _impactTiming = timing;
    try {
        const result = resolve();
        timing.texts = null;
        for (const { entry, options } of texts.values()) enqueueFloatText(entry, options);
        return result;
    } finally {
        _impactTiming = previous;
    }
}

function _ensureArrays(state) {
    if (!state.damageTexts) state.damageTexts = [];
    if (!state.healTexts) state.healTexts = [];
    if (!state.shieldTexts) state.shieldTexts = [];
    if (!state.floatTextPending) state.floatTextPending = [];
}

function _activeArray(state, kind) {
    if (kind === 'heal') return state.healTexts;
    if (kind === 'shield') return state.shieldTexts;
    return state.damageTexts;
}

// If the tile's numeric lane is busy, keep the impact logo/sound at contact
// while the absorbed amount waits its turn. This entry is never rendered as text.
function _detachShieldContact(state, record, contactAt, showAt, duringWindup = false) {
    const shieldGain = duringWindup && record.kind === 'shield' && record.sign === '+' && record.value > 0;
    if ((!record.shieldImpact && !shieldGain) || record._shieldCuePlayed || !(contactAt < showAt)) return record;
    state.floatTextPending.push({
        x: record.x, y: record.y, q: record.q, r: record.r,
        kind: 'shield', timeLeft: record.timeLeft, showAt: contactAt, _shieldContactCue: true,
        _shieldContactIcon: Boolean(record.shieldImpact)
    });
    return { ...record, _shieldCuePlayed: true };
}

function _defaultTimeLeft(kind) {
    return kind === 'damage' ? 900 : 1000;
}

function _tileKey(entry) {
    if (Number.isFinite(entry.q) && Number.isFinite(entry.r)) return `h:${entry.q},${entry.r}`;
    return `xy:${Math.round(entry.x || 0)},${Math.round(entry.y || 0)}`;
}

// 只保留可序列化、渲染需要的字段
function _makeRecord(entry, kind) {
    const record = {
        kind,
        x: entry.x,
        y: entry.y,
        value: entry.value,
        timeLeft: entry.timeLeft ?? _defaultTimeLeft(kind)
    };
    if (Number.isFinite(entry.q)) record.q = entry.q;
    if (Number.isFinite(entry.r)) record.r = entry.r;
    if (kind === 'dodge') {
        if (entry.evadeUnitId != null) record.evadeUnitId = entry.evadeUnitId;
        if (Number.isFinite(entry.evadeDurationMs)) record.evadeDurationMs = entry.evadeDurationMs;
    }
    if (entry.sign) record.sign = entry.sign;
    if (entry.shieldImpact) record.shieldImpact = true;
    if (entry.wardBlock) record.wardBlock = true;
    if (entry.text) record.text = entry.text;
    if (entry.tone) record.tone = entry.tone;
    if (entry.subjectUnitId!=null) record.subjectUnitId=entry.subjectUnitId;
    if (typeof entry.factionColor==='string') record.factionColor=entry.factionColor;
    if (entry.concealmentUnitId!=null && Array.isArray(entry.visibleToCampKeys)) {
        record.concealmentUnitId=entry.concealmentUnitId;
        record.visibleToCampKeys=[...entry.visibleToCampKeys];
    }
    if (Number.isFinite(entry.moraleLevel)) record.moraleLevel=entry.moraleLevel;
    if (entry.confusionUnitId!=null) record.confusionUnitId=entry.confusionUnitId;
    if (Number.isFinite(entry.offsetY)) record.offsetY = entry.offsetY;
    if (kind === 'damage' && isMagicDamageFloat(entry)) {
        record.damageType = MAGIC_DAMAGE;
        if (entry.purpleHeartImpact) record.purpleHeartImpact=true;
        record.isTrueDmg = true; // Keep older readers and historical replay records compatible.
    } else if (entry.isCrit) record.isCrit = true;
    if (entry.isCityDamage) record.isCityDamage = true;
    if (entry.isCityHeal) record.isCityHeal = true;
    if (entry.isPoison) record.isPoison = true;
    return record;
}

/**
 * 登记一条浮字。entry: { kind?, x, y, q?, r?, value, sign?, isCrit?, damageType?, isTrueDmg? (legacy),
 * isCityDamage?, isCityHeal?, isPoison?, timeLeft?, delayMs? }
 * options: { gs? 目标状态（默认 gameState 单例）, broadcast? =false 时不进广播捕获,
 *           stagger? =false 时不参与同地块错峰 }
 */
export function enqueueFloatText(entry, options = {}) {
    if (_suppressed || !entry) return null;
    const state = options.gs || _defaultState();
    if (!state) return null;
    _ensureArrays(state);
    const kind = entry.kind || 'damage';
    const record = _makeRecord(entry, kind);
    if (_impactTiming?.texts) {
        const key = `${record.x},${record.y}:${kind}:${record.sign || ''}:${record.text || ''}`;
        const existing = _impactTiming.texts.get(key);
        if (existing) {
            existing.entry.value += record.value;
            existing.entry.afterImpactMs = Math.max(existing.entry.afterImpactMs || 0, entry.afterImpactMs || 0);
        }
        else _impactTiming.texts.set(key, { entry: { ...record, afterImpactMs: entry.afterImpactMs }, options });
        return record;
    }
    const now = _impactTiming?.startedAt ?? performance.now();
    const impactDelay = _impactTiming ? _impactTiming.impactMs + (entry.afterImpactMs || 0)
        : Math.max(0, Number.isFinite(entry.impactAt) ? entry.impactAt - now : entry.delayMs || 0);
    const contactAt = now + impactDelay;
    if(record.purpleHeartImpact) {
        record.purpleHeartImpactDelayMs=impactDelay;
        queuePurpleHeartImpact(state,record,contactAt);
    }
    const windupEnd = getCommanderWindupEnd(now);
    let showAt = Math.max(contactAt, windupEnd);
    if (kind === 'dodge') {
        // Contact belongs to the attack, never to the typography queue.
        record.evadeImpactDelayMs = impactDelay;
        queueDodgeMotion(state, record.evadeUnitId, contactAt, record.evadeDurationMs);
    }
    if (!_impactTiming && options.stagger !== false && !record.purpleHeartImpact) {
        const key = _tileKey(entry);
        const next=_tileSchedule(state);
        showAt = Math.max(showAt, next.get(key) || 0);
        next.set(key, showAt + FLOAT_TEXT_GAP_MS);
    }
    const finalDelay = Math.max(0, showAt - now);
    if (_impactTiming && kind !== 'damage') record.offsetY = (record.offsetY || 0) + (kind === 'shield' ? 20 : 40);
    const display = _detachShieldContact(state, record, contactAt, showAt, windupEnd > contactAt);
    if (finalDelay <= 0) {
        _activeArray(state, kind).push({ ...display, lastUpdate: now });
    } else {
        state.floatTextPending.push({ ...display, showAt });
    }
    if (options.broadcast !== false && !_captureSuppressed) {
        if (!state._pendingFloatTexts) state._pendingFloatTexts = [];
        state._pendingFloatTexts.push({ ...record, delayMs: finalDelay,
            ...(display !== record && {shieldContactDelayMs: Math.max(0, contactAt-now)}) });
        if (state._pendingFloatTexts.length > MAX_CAPTURE) state._pendingFloatTexts.shift();
    }
    return record;
}

/**
 * 远端重放：按 payload 条目原样入队（delayMs 照用、不再错峰、不再记录）。
 */
export function replayFloatTexts(entries, options = {}) {
    if (!Array.isArray(entries) || entries.length === 0) return;
    const state = options.gs || _defaultState();
    _ensureArrays(state);
    const now = options.startedAt ?? performance.now();
    for (const entry of entries) {
        if (!entry) continue;
        const record = { ...entry };
        // Legacy replays used the shield channel for both outcomes.
        if (record.text === '闪避' && record.kind === 'shield') {
            if (record.shieldImpact) { record.wardBlock = true; record.text = '格挡'; }
            else { record.kind = 'dodge'; delete record.shieldImpact; }
        }
        const kind = record.kind || 'damage';
        if (kind === 'damage' && isMagicDamageFloat(record)) {
            record.damageType = MAGIC_DAMAGE;
            delete record.isCrit;
        }
        if (kind === 'dodge') queueDodgeMotion(state, record.evadeUnitId,
            now + Math.max(0, record.evadeImpactDelayMs ?? record.delayMs ?? 0), record.evadeDurationMs);
        if (!Number.isFinite(record.timeLeft)) record.timeLeft = _defaultTimeLeft(kind);
        const delayMs = Math.max(0, record.delayMs || 0);
        if (record.purpleHeartImpact) queuePurpleHeartImpact(state,record,
            now+Math.max(0,record.purpleHeartImpactDelayMs ?? delayMs));
        const contactDelay = Number.isFinite(record.shieldContactDelayMs)
            ? Math.max(0, Math.min(delayMs, record.shieldContactDelayMs)) : delayMs;
        delete record.delayMs;
        delete record.shieldContactDelayMs;
        const display = _detachShieldContact(state, record, now + contactDelay, now + delayMs, contactDelay < delayMs);
        if (delayMs <= 0) {
            _activeArray(state, kind).push({ ...display, lastUpdate: now });
        } else {
            state.floatTextPending.push({ ...display, showAt: now + delayMs });
        }
    }
}

/**
 * 渲染帧驱动：把到期的 pending 条目搬入活动数组。
 */
export function flushFloatTexts(now, gs = null, isAudible = null) {
    const state = gs || _defaultState();
    if (!state) return;
    // One cue on the impact frame, even for a multi-hex bombing run.
    let shieldCue = false;
    const cueShield = (point, startedAt, showIcon) => {
        if ((!isAudible || isAudible(point)) && now - startedAt < point.timeLeft) {
            if (showIcon) emit('fx:shieldBlock', { x: point.x, y: point.y });
            shieldCue = true;
        }
    };
    const pending = state.floatTextPending;
    if (pending?.length) _ensureArrays(state);
    const windupEnd = getCommanderWindupEnd(now);
    if (windupEnd > now && pending?.length) {
        // An earlier action or a replay may have queued text before this charge
        // began. Hold it in stable order per tile, not as a burst on release.
        // Shield contact is still heard/seen at its original beat.
        const byTile = new Map();
        const next=_tileSchedule(state);
        const ordered = pending.filter(entry => !entry._shieldContactCue)
            .sort((a,b) => a.showAt - b.showAt);
        for (const entry of ordered) {
            const key = _tileKey(entry);
            const showAt = Math.max(entry.showAt, windupEnd, byTile.get(key) || 0);
            if (showAt > entry.showAt) {
                const channel = _detachShieldContact(state,entry,entry.showAt,showAt,true);
                if (channel !== entry) entry._shieldCuePlayed = true;
                entry.showAt = showAt;
            }
            byTile.set(key,showAt + FLOAT_TEXT_GAP_MS);
            next.set(key,Math.max(next.get(key) || 0,showAt + FLOAT_TEXT_GAP_MS));
        }
    }
    for (let i = (pending?.length || 0) - 1; i >= 0; i--) {
        const entry = pending[i];
        if (entry.showAt > now) continue;
        pending.splice(i, 1);
        if (entry._shieldContactCue) {
            cueShield(entry, entry.showAt, entry._shieldContactIcon);
            continue;
        }
        const record = { ...entry, lastUpdate: now };
        delete record.showAt;
        _activeArray(state, entry.kind || 'damage').push(record);
    }

    for (const text of state.shieldTexts || []) {
        if (text._shieldCuePlayed || (!text.shieldImpact && !(text.sign === '+' && text.value > 0))) continue;
        text._shieldCuePlayed = true;
        cueShield(text, text.lastUpdate, text.shieldImpact);
    }
    for (const text of state.damageTexts || []) {
        if (text.confusionUnitId == null || text._confusionCuePlayed) continue;
        text._confusionCuePlayed=true;
        if (!isAudible || isAudible(text)) emit('fx:confusionMarker',{
            unitId:text.confusionUnitId,x:text.x,y:text.y
        });
    }
    if (shieldCue) emit('audio:play', { soundName: 'shield' });
}

/**
 * broadcastAction 时调用：取走并清空待广播的浮字条目。无条目时返回 null。
 */
export function drainPendingFloatTexts(gs = null) {
    const state = gs || _defaultState();
    const captured = state?._pendingFloatTexts;
    if (state) state._recordedFloatCursor = 0;
    if (!captured || captured.length === 0) return null;
    state._pendingFloatTexts = [];
    return captured;
}

/**
 * 抑制开关：远端重放中重跑游戏逻辑的分支包裹使用。
 */
export function setFloatTextsSuppressed(flag) {
    _suppressed = !!flag;
}

/**
 * 捕获抑制：本地延迟弹着回调包裹使用——跳字照常显示，但不进 _pendingFloatTexts。
 * 远端在相同弹着时刻重跑同一结算自行推导这些跳字，两端保持对齐。
 */
export function setFloatTextCaptureSuppressed(flag) {
    _captureSuppressed = !!flag;
}

export function isFloatTextCaptureSuppressed() {
    return _captureSuppressed;
}

/**
 * 铁卫灵光改写：同步盟友头顶最新一条伤害数字（全部吸收则移除，部分吸收则改为
 * 实际承受值）。活动数组、pending 队列与待广播捕获副本三处同步改写，保证两端一致。
 */
export function adjustLatestDamageText(x, y, newValue, gs = null) {
    // 齐射伤害数字在实际伤害确定后生成，灵光不能改写前一动作的跳字。
    if (_impactTiming) return;
    const state = gs || _defaultState();
    if (!state) return;
    const adjust = (arr, pendingKinded) => {
        if (!Array.isArray(arr)) return;
        for (let i = arr.length - 1; i >= 0; i--) {
            const t = arr[i];
            if ((t.kind || 'damage') !== 'damage') continue;
            if (t.x !== x || t.y !== y) continue;
            if (newValue <= 0) arr.splice(i, 1);
            else t.value = Math.round(newValue);
            return;
        }
    };
    adjust(state.floatTextPending, true);
    adjust(state.damageTexts, false);
    adjust(state._pendingFloatTexts, true);
}
