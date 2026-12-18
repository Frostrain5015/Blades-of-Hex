import assert from 'node:assert/strict';
import test from 'node:test';
import { on } from '../js/eventBus.js';
import { drainPendingFloatTexts, enqueueResultFloatText, flushFloatTexts, replayFloatTexts } from '../js/floatTexts.js';
import { presentCampaignWardBlock } from '../js/wardBlockPresentation.js';

test('a ward emits the same contact icon as absorbed HP shield, not a true dodge', () => {
    const gs = {};
    const ward = { q: 1, r: 2, x: 41, y: 70 };
    const shield = { q: 4, r: 5, x: 62, y: 77 };
    const fx = [], audio = [];
    const offShield = on('fx:shieldBlock', e => fx.push(['shield', e.x, e.y]));
    const offDodge = on('fx:dodge', e => fx.push(['dodge', e.x, e.y]));
    const offAudio = on('audio:play', ({soundName}) => audio.push(soundName));
    try {
        const result = presentCampaignWardBlock(gs, ward, 600);
        enqueueResultFloatText({ ...shield, result:'shield', before:50, after:30, shieldImpact:true, delayMs:600 }, { gs });
        assert.deepEqual(result, { dmg:0, isCrit:false, floatMult:1, wardBlocked:true });
        const packet = drainPendingFloatTexts(gs);
        assert.deepEqual(packet.map(e => [e.wardBlock, e.shieldImpact, e.kind, e.text, e.sign, e.value]), [
            [true, true, 'shield', '格挡', undefined, 0], [undefined, true, 'shield', undefined, '-', 20]
        ]);
        assert.ok(packet.every(e => !e.dodgeMotion));

        // Reconstruct a remote/replay board using only serialized floats.
        const peer = {};
        replayFloatTexts(JSON.parse(JSON.stringify(packet)), { gs: peer, startedAt: 100 });
        flushFloatTexts(699, peer);
        assert.deepEqual(fx, []);
        flushFloatTexts(701, peer);
        assert.deepEqual(fx, [['shield', ward.x, ward.y], ['shield', shield.x, shield.y]].reverse());
        assert.deepEqual(audio, ['shield']);
        flushFloatTexts(702, peer);
        assert.equal(fx.length, 2);
        assert.equal(audio.length, 1);
    } finally {
        offShield();
        offDodge();
        offAudio();
    }
});

test('consecutive absorptions play distinct contact cues, while numbers reserve the same tile lane', () => {
    const gs = {};
    const tile = { q: 11, r: 12, x: 53, y: 81 };
    enqueueResultFloatText({ ...tile, result:'shield', before:50, after:30, shieldImpact:true, delayMs:600 }, { gs });
    enqueueResultFloatText({ ...tile, result:'shield', before:30, after:21, shieldImpact:true, delayMs:820 }, { gs });
    const packet = drainPendingFloatTexts(gs);
    assert.ok(packet[1].delayMs >= 980);
    assert.ok(Math.abs(packet[1].shieldContactDelayMs - 820) < 1e-4);
    const fx = [];
    const off = on('fx:shieldBlock', e => fx.push(e));
    try {
        const peer = {};
        replayFloatTexts(packet, { gs: peer, startedAt: 100 });
        flushFloatTexts(701, peer);
        assert.deepEqual(peer.shieldTexts.map(t=>t.value),[20]);
        assert.equal(fx.length,1);
        flushFloatTexts(921, peer);
        assert.deepEqual(peer.shieldTexts.map(t=>t.value),[20]);
        assert.equal(fx.length,2);
        flushFloatTexts(1121, peer);
        assert.deepEqual(peer.shieldTexts.map(t=>t.value),[20,9]);
        assert.equal(fx.length,2);
    } finally {
        off();
    }
});
