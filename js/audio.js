import { settings } from './settingsRuntime.js';
import { SOUND_MANIFEST, ALIAS_MAP } from './audioManifest.js';
import { emit } from './eventBus.js';

// ============================================================
//  Howler.js 引擎层 — 播放 freesound.org 真实音频素材
//  加载失败时自动回退到原有 OscillatorNode 合成
// ============================================================

let _howls = {};
let _loadErrors = {};
let _initDone = false;

// ============================================================
//  初始化
// ============================================================

export function initAudio() {
    if (_initDone || typeof Howler === 'undefined' || typeof Howl !== 'function') return;
    _initDone = true;
    Howler.mute(!settings.soundEnabled);

    // 预创建 BGM 的 Howl 实例，让 Howler 内部尽早开始加载和注册 autoplay 解锁
    _getHowl('lobby_bgm');
    // 开火和锁定提示都随动画帧播放，提前解码以避免首次播放排队。
    _getHowl('guerrillaShot');
    _getHowl('guerrillaSnipeShot');
    _getHowl('sniperAlert');
    _getHowl('heavyCannonCharge');
    _getHowl('heavyCannonFire');
    _preloadAllHowls();
}

// 分片预加载全部音效：避免对局中首次攻击/空袭时才 fetch+decode 造成卡顿。
// 每片限时 ~8ms、片间让出主线程，加载在后台渐进完成，不影响大厅/开局帧率。
function _preloadAllHowls() {
    const names = Object.keys(SOUND_MANIFEST).filter(name => !SOUND_MANIFEST[name].onDemand);
    let index = 0;
    const step = () => {
        const sliceStart = performance.now();
        while (index < names.length && performance.now() - sliceStart < 8) {
            try { _getHowl(names[index]); } catch { /* 单个素材失败不影响其余 */ }
            index++;
        }
        if (index < names.length) setTimeout(step, 120);
    };
    setTimeout(step, 500);
}

export function preloadSound(soundName) {
    _getHowl(soundName);
}

export function playSound(soundName, { requireReady = false } = {}) {
    const resolved = ALIAS_MAP[soundName] || soundName;
    const cfg = SOUND_MANIFEST[resolved];
    // Keep music playback active while muted so unmuting restores it.
    if (!settings.soundEnabled && cfg?.category !== 'music') return;

    // 清单中未注册、或素材尚未生成（available:false）→ 合成回退，不发网络请求
    if (!cfg || cfg.available === false) {
        _playSynthFallback(soundName);
        return;
    }

    const howl = _getHowl(resolved);

    // 文件加载失败或运行环境无 Howl → 合成回退
    if (!howl || _loadErrors[resolved]) {
        _playSynthFallback(soundName);
        return;
    }

    // Never enqueue a frame-critical sound behind loading or audio unlock.
    if (requireReady && (howl.state() !== 'loaded' ||
        (typeof Howler !== 'undefined' && Howler.ctx && Howler.ctx.state !== 'running'))) {
        _playSynthFallback(soundName);
        return;
    }
    howl.play();
}

function _soundVolume(cfg) {
    const channelVolume = cfg.category === 'music' ? settings.musicVolume : settings.effectsVolume;
    return Math.min(1, cfg.volume * channelVolume);
}

function _getHowl(name) {
    if (typeof Howl !== 'function') return null;
    const resolved = ALIAS_MAP[name] || name;
    const cfg = SOUND_MANIFEST[resolved];
    if (!cfg || cfg.available === false) return null;
    if (!_howls[resolved]) {
        const extra = {};
        if (cfg.loop !== undefined) extra.loop = cfg.loop;
        if (cfg.html5 !== undefined) extra.html5 = cfg.html5;
        if (cfg.clipMs) extra.sprite = { __default: cfg.clipMs }; // [start, duration] in ms
        _howls[resolved] = new Howl({
            src: [cfg.file],
            volume: _soundVolume(cfg),
            pool: cfg.pool,
            preload: true,
            ...extra,
            onloaderror: () => { _loadErrors[resolved] = true; }
        });
    }
    return _howls[resolved];
}

// ============================================================
//  BGM 控制 — 对局背景音乐循环播放
// ============================================================

let _battleMusic = null;

export function startBattleBGM(track = 'battle_bgm') {
    if (_battleMusic?.track === track) return;
    stopBattleBGM();

    const howl = _getHowl(track);
    if (!howl || _loadErrors[track]) return;
    const music = _battleMusic = { track, howl, id: null };
    const play = () => {
        if (_battleMusic === music) music.id = howl.play();
    };

    if (typeof Howler !== 'undefined' && Howler.ctx?.state === 'suspended') {
        Howler.ctx.resume().then(play, play);
    } else {
        play();
    }
}

export function stopBattleBGM() {
    const music = _battleMusic;
    _battleMusic = null;
    if (music?.id != null) music.howl.stop(music.id);
}

export function stopLobbyBGM() {
    _getHowl('lobby_bgm')?.stop();
}

// ============================================================
//  音量 / 静音控制
// ============================================================

export function updateAudioVolumes() {
    for (const [name, howl] of Object.entries(_howls)) {
        howl.volume(_soundVolume(SOUND_MANIFEST[name]));
    }
    _updateSynthVolume();
}

export function setMuted(muted) {
    settings.soundEnabled = !muted;
    if (typeof Howler !== 'undefined') Howler.mute(muted);
    _updateSynthVolume();
    emit('audio:muteChanged', muted);
}

// ============================================================
//  合成回退层（保留原有 OscillatorNode 代码）
//  当音频文件不存在或加载失败时使用
// ============================================================

let _synthCtx = null;
let _synthOutput = null;

function _updateSynthVolume() {
    if (_synthOutput) _synthOutput.gain.value = settings.soundEnabled ? settings.effectsVolume : 0;
}

function _getCtx() {
    if (!_synthCtx) {
        try {
            _synthCtx = new (window.AudioContext || window.webkitAudioContext)();
            _synthOutput = _synthCtx.createGain();
            _synthOutput.connect(_synthCtx.destination);
            _updateSynthVolume();
        } catch (e) {
            return null;
        }
    }
    if (_synthCtx.state === 'suspended') {
        _synthCtx.resume();
    }
    return _synthCtx;
}

function _playTone(freq, duration, type = 'sine', volume = 0.15) {
    const ctx = _getCtx();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(_synthOutput);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + duration);
}

function _playSynthFallback(sound) {
    const ctx = _getCtx();
    if (!ctx) return;

    switch (sound) {
        case 'regentImpact': {
            // A brief low thump if decoding missed impact. Don't queue it
            // against a suspended browser context.
            if (ctx.state !== 'running') break;
            const t = ctx.currentTime;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(120, t);
            osc.frequency.exponentialRampToValueAtTime(37, t + 0.19);
            gain.gain.setValueAtTime(0.16, t);
            gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
            osc.connect(gain); gain.connect(_synthOutput);
            osc.start(t); osc.stop(t + 0.24);
            break;
        }
        case 'guerrillaShot':
        case 'guerrillaSnipeShot':
        case 'attack':
        case 'mineExplode': {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(600, ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(200, ctx.currentTime + 0.15);
            gain.gain.setValueAtTime(sound === 'guerrillaShot' ? 0.058 : 0.12, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);
            osc.connect(gain); gain.connect(_synthOutput);
            osc.start(ctx.currentTime); osc.stop(ctx.currentTime + 0.2);
            break;
        }
        case 'crit': {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'square';
            osc.frequency.setValueAtTime(800, ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(100, ctx.currentTime + 0.1);
            gain.gain.setValueAtTime(0.4, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15);
            osc.connect(gain); gain.connect(_synthOutput);
            osc.start(ctx.currentTime); osc.stop(ctx.currentTime + 0.15);
            break;
        }
        case 'recruit':
        case 'spawn': {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(300, ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(600, ctx.currentTime + 0.3);
            gain.gain.setValueAtTime(0.1, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
            osc.connect(gain); gain.connect(_synthOutput);
            osc.start(ctx.currentTime); osc.stop(ctx.currentTime + 0.4);
            break;
        }
        case 'move': {
            _playTone(440, 0.15, 'sine', 0.06);
            setTimeout(() => _playTone(550, 0.15, 'sine', 0.06), 150);
            break;
        }
        case 'turnEnd': {
            const t = ctx.currentTime;
            const strike = ctx.createOscillator();
            const strikeGain = ctx.createGain();
            strike.type = 'square';
            strike.frequency.setValueAtTime(400, t);
            strike.frequency.exponentialRampToValueAtTime(60, t + 0.03);
            strikeGain.gain.setValueAtTime(0.10, t);
            strikeGain.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
            strike.connect(strikeGain); strikeGain.connect(_synthOutput);
            strike.start(t); strike.stop(t + 0.04);
            const partials = [
                [165, 'triangle', 0.13, 2.2],
                [168, 'triangle', 0.10, 2.0],
                [248, 'sine',     0.05, 1.6],
                [330, 'triangle', 0.07, 1.4],
                [413, 'sine',     0.04, 1.1],
                [495, 'sine',     0.03, 0.8],
                [660, 'sine',     0.02, 0.5],
            ];
            for (const [freq, wave, vol, decay] of partials) {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = wave;
                const jitter = (Math.random() - 0.5) * 2;
                osc.frequency.setValueAtTime(freq + jitter, t);
                if (freq < 200) {
                    osc.frequency.exponentialRampToValueAtTime(freq * 0.97, t + decay);
                }
                gain.gain.setValueAtTime(0, t);
                gain.gain.linearRampToValueAtTime(vol, t + 0.04);
                gain.gain.exponentialRampToValueAtTime(0.001, t + decay);
                osc.connect(gain); gain.connect(_synthOutput);
                osc.start(t); osc.stop(t + decay + 0.1);
            }
            break;
        }
        case 'commanderSkill':
        case 'heal':
        case 'shield':
        case 'airdrop':
        case 'mgNest':
        case 'imprison':
        case 'forceMarch':
        case 'scout':
        case 'landmine': {
            const t = ctx.currentTime;
            [0, 80, 160].forEach((delay, i) => {
                const freq = 660 + i * 220;
                setTimeout(() => _playTone(freq, 0.35, 'sine', 0.10), delay);
                setTimeout(() => _playTone(freq * 1.5, 0.25, 'sine', 0.06), delay + 40);
            });
            break;
        }
        case 'victory': {
            [523, 659, 784, 1047].forEach((freq, i) => {
                setTimeout(() => _playTone(freq, 0.4, 'triangle', 0.12), i * 200);
            });
            break;
        }
        case 'countdown': {
            // 短促倒计时提示音：方波快速下行 + 正弦泛音
            const t = ctx.currentTime;
            const osc1 = ctx.createOscillator();
            const gain1 = ctx.createGain();
            osc1.type = 'square';
            osc1.frequency.setValueAtTime(880, t);
            osc1.frequency.exponentialRampToValueAtTime(440, t + 0.12);
            gain1.gain.setValueAtTime(0.10, t);
            gain1.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
            osc1.connect(gain1); gain1.connect(_synthOutput);
            osc1.start(t); osc1.stop(t + 0.18);
            const osc2 = ctx.createOscillator();
            const gain2 = ctx.createGain();
            osc2.type = 'sine';
            osc2.frequency.setValueAtTime(1320, t);
            osc2.frequency.exponentialRampToValueAtTime(660, t + 0.1);
            gain2.gain.setValueAtTime(0.06, t);
            gain2.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
            osc2.connect(gain2); gain2.connect(_synthOutput);
            osc2.start(t); osc2.stop(t + 0.15);
            break;
        }
        case 'unitDeath':
        case 'cityCapture':
        case 'cardDraw':
        case 'buttonClick':
        case 'rankUp':
        case 'goldEarn':
        case 'defeat':
        case 'error':
        case 'weatherRain':
        case 'lightning':
        case 'airstrike': {
            // 新音效没有合成回退 — 静默
            break;
        }
    }
}
