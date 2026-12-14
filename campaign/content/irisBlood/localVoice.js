// The script requests one in-battle voiced line. Use a device-local Mandarin
// voice if present; never send the campaign dialogue to a cloud voice provider.
export function chooseLocalMandarinVoice(voices) {
    const localChinese = voices.filter(voice => voice.localService && /^zh(?:[-_]|$)/i.test(voice.lang || ''));
    return localChinese.find(voice => /^zh[-_]CN$/i.test(voice.lang))
        || localChinese.find(voice => /^zh[-_]Hans/i.test(voice.lang))
        || null;
}

export function playLocalMandarinLine(text, volume, speech = globalThis.speechSynthesis, Utterance = globalThis.SpeechSynthesisUtterance) {
    if (!text || !(volume > 0) || !speech || !Utterance) return null;
    const voice = chooseLocalMandarinVoice(speech.getVoices());
    if (!voice) return null;
    const line = new Utterance(text);
    line.voice = voice;
    line.lang = voice.lang;
    line.volume = Math.min(1, volume);
    line.rate = .94;
    let finished = false;
    line.onend = line.onerror = () => { finished = true; };
    speech.speak(line);
    return () => { if (!finished) { finished = true; speech.cancel(); } };
}
