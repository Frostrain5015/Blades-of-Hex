// js/effectItems.js — 单位效果清单的共享构建器。
// HUD 效果队列（input.js）与棋盘状态图标行（unitStatusIcons.js）都从本模块取同一份
// 效果数组，保证"单位当前受什么影响"只有一个事实来源：
//   HUD 渲染完整卡片（图标+标题+描述+状态），棋盘渲染过滤后的图标行。
// 地块级效果（地形/城市/机场/工事）与天气不在此处——它们不属于"单位状态"，
// 仍由 input.js 自行构建。

import { MORALE_CONFIG } from '../rules/terrain.js';
import { hasWatcherMark, WATCHER_DEFENSE_REDUCTION, WATCHER_MOVEMENT_REDUCTION } from '../rules/campaignCombat.js';
import { EMOJI_FONT_STACK } from '../rules/symbols.js';
import { FRONTEND_TEXT } from '../rules/uiText.js';
import { isKmtLinkMember, getKmtLinkedUnits, getKmtLinkDamageBonus, getKmtSharedHealth } from '../rules/kmtStronghold.js';
import { percent } from '../rules/format.js';
import { COMMANDER_CONFIG } from '../rules/commanders.js';
import { getRoundIndex } from './config.js';
import { FREE_RESISTANCE_EFFECT, GUERRILLA_CONCEALMENT_CONFIG, NEVER_SURRENDER_CONFIG, FIRE_SEA_CONFIG, getFireSeaState, getNeverSurrenderStacks, getNeverSurrenderStatBonus, getNeverSurrenderAttackBonus } from '../rules/cultures.js';
import { getRoyalEscortBonus } from '../rules/naval.js';
import { hasHostileUnitNear, isStealthGuerrilla } from '../rules/visibility.js';
import { getCommander, getCommanderAuraDefenseBonus, getStallerSnareLayers } from './commanderInterface.js';

const EFFECT_ICONS = FRONTEND_TEXT.icons.effect;

// 战役触发器施加的效果默认不带描述。把规则与数值修正翻译成玩家能读懂的话，
// 避免 tooltip 只写一句「战役效果」（如「不屈」实际是生命下限、不会被击倒）。
function campaignEffectDesc(eff) {
    const parts = [];
    if (eff.rule === 'minHp') parts.push(`生命不会低于 ${eff.rulePercent ?? 1}%，不会被击倒`);
    else if (eff.rule === 'maxHp') parts.push(`生命上限锁定为 ${eff.rulePercent ?? 100}%`);
    else if (eff.rule === 'godMode') parts.push('不会受到任何伤害');
    const m = eff.statMods || {};
    const push = (value, label, unit = '') => {
        const n = Number(value) || 0;
        if (n) parts.push(`${label}${n > 0 ? '+' : ''}${n}${unit}`);
    };
    push(m.atkPct, '攻击', '%');
    push(m.atkFlat, '攻击');
    push(m.defPct, '防御', '%');
    push(m.meleeDefPct, '近战防御', '%');
    push(m.rangeDefPct, '远程防御', '%');
    push(m.spdFlat, '每轮移动');
    push(m.hpPct, '生命上限', '%');
    push(m.hpFlat, '生命上限');
    return parts.join('，') || '战役效果';
}

/**
 * 构建指定单位当前的全部效果项（不含地块与天气）。
 * 每项形如 { key, icon, iconFont?, label, desc, color, count?, status?, kind:'effect', active?, intensity? }。
 */
export function buildUnitEffectItems(unit, gameState) {
    if (!unit) return [];
    const items = [];

    const timedEffects = unit.getTimedEffects(gameState);
    const hasMoraleTimed = timedEffects.some(fx => fx.label === MORALE_CONFIG[unit.morale]?.name);
    if (unit.morale !== 2 && !hasMoraleTimed) {
        const morale = MORALE_CONFIG[unit.morale];
        items.push({
            key: 'morale:' + unit.morale,
            icon: morale.badgeIcon || morale.icon || '●',
            iconFont: EMOJI_FONT_STACK,
            label: morale.name,
            desc: morale.desc,
            color: morale.color,
            status: '当前生效',
            kind: 'effect'
        });
    }

    timedEffects.forEach((effect, index) => {
        const remaining = effect.remaining != null && effect.remaining !== '永久' ? effect.remaining : '';
        items.push({
            key: 'timed:' + effect.label + ':' + index,
            icon: EFFECT_ICONS[effect.label] || '✦',
            label: effect.label,
            desc: effect.desc || '效果生效中',
            color: effect.color || '#8fcfff',
            count: remaining !== '' ? '⏳' + remaining : '',
            status: effect.status || (remaining !== '' ? '持续' + remaining + '回合' : '持续生效'),
            kind: 'effect'
        });
    });

    if (unit._isDrone && unit._droneSignalDisabled) {
        items.push({
            key: 'tianyan:signal-lost',
            icon: '📡',
            label: '信号失联',
            desc: '超出天眼信号范围，当前无法行动',
            color: '#ff9b72',
            status: '当前生效',
            kind: 'effect'
        });
    }

    const auraDefBonus = getCommanderAuraDefenseBonus(unit);
    if (auraDefBonus > 0) {
        items.push({
            key: 'aura:ironGuard',
            icon: '🛡️',
            label: '守护灵光',
            desc: unit.commander === 'ironGuard'
                ? FRONTEND_TEXT.effectDescriptions.guardianSelf
                : FRONTEND_TEXT.effectDescriptions.guardianAlly,
            color: '#7eb8ff',
            status: '当前生效',
            kind: 'effect'
        });
    }

    // 夜观星光护体：移除独立徽章，改为在天气效果上叠加星标 + 描述标注

    if (unit.commander !== 'staller' && unit.tile) {
        const layers = getStallerSnareLayers(unit.tile, unit.camp, gameState.tileMap);
        if (layers > 0) {
            items.push({
                key: 'staller:snare',
                icon: '🕸️',
                label: '缚足',
                desc: '每层使得当前单位每步行动力消耗提高' + COMMANDER_CONFIG.staller.balance.movementCostPerLayer + '点',
                color: '#c08050',
                status: '当前生效 每步行动力消耗提高' + (layers * COMMANDER_CONFIG.staller.balance.movementCostPerLayer),
                kind: 'effect'
            });
        }
    }

    // 停滞者迟滞力场（防御侧）：2 格内友军停滞者（含自身）为远程攻击（炮/碉堡）提供减伤，
    // 与实际结算（Unit.js _resolveDamage ④层）同一搜索范围。
    if (unit.tile && gameState.tileMap) {
        const rings = [[0,0],[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1],
            [2,0],[2,-1],[2,-2],[1,-2],[1,1],[0,2],[0,-2],[-1,2],[-1,-1],[-2,0],[-2,1],[-2,2]];
        const covered = rings.some(([dq, dr]) => {
            const nb = gameState.tileMap.get(`${unit.tile.q + dq},${unit.tile.r + dr}`);
            return !!(nb && nb.unit && nb.unit.camp === unit.camp && nb.unit.commander === 'staller');
        });
        if (covered) {
            items.push({
                key: 'staller:field',
                icon: '🌀',
                label: '迟滞力场',
                desc: `受到炮兵/碉堡的远程攻击时防御提高${Math.round(COMMANDER_CONFIG.staller.balance.rangedDefenseBonus * 100)}%`,
                color: '#7eb8ff',
                status: '当前生效',
                kind: 'effect'
            });
        }
    }

    if (unit._engineerConstruction) {
        const remain = unit._engineerConstruction.turnsRemaining || 1;
        items.push({
            key: 'engineer:constructing',
            icon: '🚧',
            label: '施工中',
            desc: '正在施工建设碉堡，完工后在目标地块建成碉堡。',
            color: '#e8c477',
            count: '⏳' + remain,
            status: '剩余' + remain + '回合',
            kind: 'effect'
        });
    }
    if (unit._engineerScaffold) {
        const remain = unit._engineerScaffold.turnsRemaining || 1;
        items.push({
            key: 'engineer:scaffold',
            icon: '🏗️',
            label: '脚手架',
            desc: '正在施工建设碉堡，完工前可被敌军攻击摧毁。',
            color: '#e8c477',
            count: '⏳' + remain,
            status: '剩余' + remain + '回合',
            kind: 'effect'
        });
    }
    if (unit._poison) {
        const remain = Math.max(0, unit._poison.remainingTicks || 0);
        items.push({
            key: 'status:poison',
            icon: '☣️',
            label: '中毒',
            desc: '所属阵营回合开始流失15%最大生命，可致死，并向相邻未中毒单位传播；疗愈卡可净化。',
            color: '#9bcf55',
            count: '⏳' + remain,
            status: `剩余${remain}次结算`,
            kind: 'effect'
        });
    }

    if ((unit._freeResistanceUntilTurn || 0) > gameState.turnCounter) {
        items.push({
            key: 'culture:free-resistance',
            icon: FREE_RESISTANCE_EFFECT.icon,
            label: FREE_RESISTANCE_EFFECT.name,
            desc: FREE_RESISTANCE_EFFECT.desc,
            color: FREE_RESISTANCE_EFFECT.color,
            count: unit._freeResistanceShield || '',
            status: `临时护盾 ${unit._freeResistanceShield || 0} 下次行动结束后失效`,
            kind: 'effect'
        });
    }

    const fire = getFireSeaState(unit);
    if (fire) items.push({
        key: 'culture:fire-sea', icon: FIRE_SEA_CONFIG.icon, label: FIRE_SEA_CONFIG.name, desc: FIRE_SEA_CONFIG.desc,
        color: FIRE_SEA_CONFIG.color, status: `当前剩余${fire.roundsRemaining}/2回合`, kind: 'effect'
    });
    const escort = getRoyalEscortBonus(unit, gameState);
    if (escort > 0 && unit.type !== 'gb_battleship') items.push({
        key: 'culture:royal-escort', icon: '👑', label: '天佑女王',
        desc: `受皇家战列舰护航光环庇护：受到的空军伤害降低${Math.round(escort * 100)}%，且受击时有12%概率闪避全部伤害（同效果不叠加）。`,
        status: '当前生效', color: '#ffd866', kind: 'effect'
    });
    const nsStacks = getNeverSurrenderStacks(gameState, unit.camp);
    if (nsStacks > 0) {
        const atkPct = Math.round(getNeverSurrenderAttackBonus(gameState, unit.camp) * 1000) / 10;
        const defPct = Math.round(getNeverSurrenderStatBonus(gameState, unit.camp) * 1000) / 10;
        items.push({
            key: 'culture:never-surrender',
            icon: NEVER_SURRENDER_CONFIG.icon,
            label: NEVER_SURRENDER_CONFIG.name,
            desc: NEVER_SURRENDER_CONFIG.desc,
            color: '#6ea8fe',
            count: `${nsStacks}/${NEVER_SURRENDER_CONFIG.maxStacks}`,
            status: `当前 ${nsStacks}/${NEVER_SURRENDER_CONFIG.maxStacks}层 攻击+${atkPct}% 防御+${defPct}%`,
            kind: 'effect'
        });
    }

    if (isStealthGuerrilla(unit)) {
        const exposed = hasHostileUnitNear(unit, gameState);
        items.push({
            key: 'culture:stealth',
            icon: GUERRILLA_CONCEALMENT_CONFIG.icon,
            label: GUERRILLA_CONCEALMENT_CONFIG.name,
            desc: `对敌军隐蔽行踪；首次主动攻击将触发【奇袭】，造成伤害提高${Math.round(GUERRILLA_CONCEALMENT_CONFIG.ambushDamagePct * 100)}%且目标无法反击，命中击杀还将返还${GUERRILLA_CONCEALMENT_CONFIG.ambushKillMovementRefund || 0}点撤离行动力（1格内存在敌军时会被侦测，但主动攻击仍可触发【奇袭】）。`,
            color: exposed ? '#ff9b72' : '#8fd18b',
            status: exposed ? '已被侦测 奇袭就绪' : '隐匿中 奇袭就绪',
            kind: 'effect'
        });
    }

    const sharedHealth = getKmtSharedHealth(getKmtLinkedUnits(unit, gameState));
    const linkDamage = getKmtLinkDamageBonus(unit, gameState);
    if (isKmtLinkMember(unit) || linkDamage) {
        const passive = FRONTEND_TEXT.unitPassives.kmt_training_brigade;
        items.push({
            key: 'culture:kmt-stronghold',
            icon: FRONTEND_TEXT.icons.unitPassive.kmt_training_brigade,
            label: passive.name,
            desc: passive.desc,
            color: '#a9d7ed',
            status: sharedHealth
                ? `共享生命 ${Math.round(sharedHealth.hp)}/${sharedHealth.maxHp} 伤害 +${percent(linkDamage)}`
                : linkDamage ? `相邻教导旅支援 伤害 +${percent(linkDamage)}` : '等待另一支教导旅入场',
            kind: 'effect'
        });
    }
    if (unit.config?.permanentAntiHeal) {
        items.push({
            key: 'culture:anti-heal',
            icon: '🩸',
            label: FRONTEND_TEXT.unitPassives.jp_samurai.name,
            desc: FRONTEND_TEXT.unitPassives.jp_samurai.desc,
            color: '#ef5350',
            status: '常驻生效',
            kind: 'effect'
        });
    }

    if (unit._heavyCannonAutoFiredThisTurn) {
        items.push({
            key: 'culture:heavy-cannon-fired',
            icon: '💣',
            label: '重炮已齐射',
            desc: '本回合开始时已自动执行远程炮击。',
            color: '#9ec5ff',
            status: '本回合已触发',
            kind: 'effect'
        });
    }

    if (hasWatcherMark(gameState,unit)) items.push(gameState._royalWatcher.stance ? {
        key:'campaign:watcher-mark', icon:'🎯', label:'守望标记', desc:'防御力降低'+percent(WATCHER_DEFENSE_REDUCTION),
        color:'#d2ad76', iconFont:EMOJI_FONT_STACK, kind:'effect'
    } : {
        key:'campaign:watcher-mark', icon:MORALE_CONFIG[1].badgeIcon, label:'鸢尾花的诅咒',
        desc:'行动力上限-'+WATCHER_MOVEMENT_REDUCTION+'，防御力降低'+percent(WATCHER_DEFENSE_REDUCTION),
        color:MORALE_CONFIG[1].color, iconFont:EMOJI_FONT_STACK, kind:'effect'
    });

    // 战役触发器施加的效果
    if (Array.isArray(unit._campaignEffects) && unit._campaignEffects.length) {
        for (const eff of unit._campaignEffects) {
            // 勋章的永久数值修正只在被动栏展示。触发后产生的限时加护和王室光环仍是单位状态。
            if (eff.irisMedalId) continue;
            items.push({
                key: "campaign:" + eff.name + ":" + eff.id,
                icon: eff.emoji || "✨",
                label: eff.name,
                desc: eff.desc || campaignEffectDesc(eff),
                color: "#ffd866",
                count: eff.turnsLeft ?? (eff.duration ? "⏳" + eff.duration : ""),
                status: (eff.turnsLeft || eff.duration) ? "剩余" + (eff.turnsLeft || eff.duration) + "回合" : "持续生效",
                kind: 'effect'
            });
        }
    }
    return items;
}
