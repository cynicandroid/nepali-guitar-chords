import { getAudioContext } from './audio-context.js';

export function createMetronomeControls() {
    let playing = false;
    let interval = null;
    let step = 0;
    let bpm = 90;
    let accent = true;

    function updateControls() {
        const button = document.getElementById('metronomePlayBtn');
        const toolbarButton = document.getElementById('metronomeBtn');
        if (button) button.textContent = playing ? '⏹ Stop metronome' : '▶ Start metronome';
        if (toolbarButton) toolbarButton.classList.toggle('btn-primary', playing);
    }

    function playClick(time, accented = false) {
        const context = getAudioContext();
        if (!context) return;
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = 'sine';
        oscillator.frequency.setValueAtTime(accented ? 1500 : 950, time);
        gain.gain.setValueAtTime(accented ? 0.22 : 0.14, time);
        gain.gain.exponentialRampToValueAtTime(0.001, time + 0.07);
        oscillator.connect(gain).connect(context.destination);
        oscillator.start(time);
        oscillator.stop(time + 0.08);
    }

    function playStep() {
        const context = getAudioContext();
        if (!context) return;
        playClick(context.currentTime, accent && step === 0);
        step = (step + 1) % 4;
    }

    function start() {
        const context = getAudioContext();
        if (!context) return;
        if (context.state === 'suspended') context.resume();
        clearInterval(interval);
        playing = true;
        step = 0;
        playStep();
        interval = setInterval(playStep, 60000 / bpm);
        updateControls();
    }

    function stop() {
        clearInterval(interval);
        interval = null;
        playing = false;
        step = 0;
        updateControls();
    }

    function toggle() {
        if (playing) stop();
        else start();
    }

    function setBpm(value) {
        bpm = Math.max(30, Math.min(220, Number(value) || 90));
        const label = document.getElementById('metronomeBpmLabel');
        if (label) label.textContent = `${bpm} BPM`;
        if (playing) start();
    }

    function setAccent(value) {
        accent = Boolean(value);
    }

    function getSettings() {
        return { bpm, accent, playing };
    }

    return { toggle, stop, setBpm, setAccent, getSettings };
}
