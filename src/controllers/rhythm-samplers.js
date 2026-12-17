import { getAudioContext } from '../audio/audio-context.js';
import { DRUM_BEATS } from '../audio/drum-config.js';
import { createDrumVoicePlayer } from '../audio/drum-machine.js';
import { TABLA_BOL_PATTERNS, TABLA_BOL_SAMPLES, TABLA_SAMPLE_ALTERNATES, TABLA_SAMPLE_FILES } from '../audio/tabla-config.js';
import { createTablaSamplePlayer } from '../audio/tabla-machine.js';
import { readJson, writeJson } from '../state/storage.js';

const TABLA_SCHEDULER_INTERVAL_MS = 25;
const TABLA_SCHEDULE_AHEAD_SECONDS = 0.1;
const TABLA_START_DELAY_SECONDS = 0.08;
const TABLA_NOTE_FREQUENCIES = {
    C: 261.63, 'C#': 277.18, D: 293.66, 'D#': 311.13, E: 329.63, F: 349.23,
    'F#': 369.99, G: 392, 'G#': 415.3, A: 440, 'A#': 466.16, B: 493.88
};

const TABLA_TAALS = {
    teentaal: { meter: 16, vibhags: [4, 4, 4, 4], bols: ['Dha', 'Dhin', 'Dhin', 'Dha', 'Dha', 'Dhin', 'Dhin', 'Dha', 'Dha', 'Tin', 'Tin', 'Ta', 'Ta', 'Dhin', 'Dhin', 'Dha'] },
    dadra: { meter: 6, vibhags: [3, 3], bols: ['Dha', 'Dhi', 'Na', 'Dha', 'Tu', 'Na'] },
    keherwa: { meter: 8, vibhags: [4, 4], bols: ['Dha', 'Ge', 'Na', 'Ti', 'Na', 'Ka', 'Dhi', 'Na'] },
    jhaptaal: { meter: 10, vibhags: [2, 3, 2, 3], bols: ['Dhi', 'Na', 'Dhi', 'Dhi', 'Na', 'Tin', 'Na', 'Dhi', 'Dhi', 'Na'] },
    rupak: { meter: 7, vibhags: [3, 2, 2], bols: ['Tin', 'Tin', 'Na', 'Dhin', 'Na', 'Dhin', 'Na'] },
    ektaal: { meter: 12, vibhags: [2, 2, 2, 2, 2, 2], bols: ['Dhin', 'Dhin', 'DhaGe', 'Tirakita', 'Tu', 'Na', 'Kat', 'Ta', 'Dhin', 'Dhin', 'DhaGe', 'Dhin'] },
    deepchandi: { meter: 14, vibhags: [3, 4, 3, 4], bols: ['Dha', 'Dhin', 'Dha', 'Dha', 'Dha', 'Tin', 'Ta', 'Ta', 'Tin', 'Dha', 'Dhin', 'Dha', 'Dha', 'Dha'] },
    dhamar: { meter: 14, vibhags: [5, 2, 3, 4], bols: ['Ka', 'Dhi', 'Ta', 'Dhi', 'Ta', 'Dha', 'Ge', 'Ti', 'Ta', 'Ki', 'Ta', 'Dhi', 'Ta', 'Dha'] },
    chautaal: { meter: 12, vibhags: [2, 2, 2, 2, 2, 2], bols: ['Dha', 'Dha', 'Dhin', 'Ta', 'Kit', 'Dha', 'Dhin', 'Ta', 'Tit', 'Kat', 'Gadi', 'Ghen'] },
    jhumra: { meter: 14, vibhags: [3, 4, 3, 4], bols: ['Dhin', 'Dha', 'Dhin', 'Dha', 'Tin', 'Ta', 'Dhin', 'Dha', 'Dhin', 'Dha', 'Tin', 'Ta', 'Dhin', 'Dha'] }
};

export function createRhythmSamplerController({ storageKey, getTanpuraSettings, loadTanpuraSettings }) {
    let drumInterval = null;
    let drumStep = 0;
    let drumPlaying = false;
    let drumBeat = 'pop-44';
    let drumBpm = 100;
    let tablaPlaying = false;
    let tablaSchedulerId = null;
    let tablaStep = 0;
    let tablaNextStepTime = 0;
    let tablaBpm = 100;
    let tablaNote = 'A';
    let tablaTaal = 'teentaal';
    let tablaVolume = 60;
    let tablaStartToken = 0;
    let tablaScheduleGeneration = 0;
    const tablaHighlightTimers = new Set();

    const drumPlayer = createDrumVoicePlayer();
    const tablaPlayer = createTablaSamplePlayer({
        sampleFiles: TABLA_SAMPLE_FILES,
        bolSamples: TABLA_BOL_SAMPLES,
        bolPatterns: TABLA_BOL_PATTERNS,
        sampleAlternates: TABLA_SAMPLE_ALTERNATES
    });

    function getSettings() {
        return { drumBeat, drumBpm, tablaBpm, tablaNote, tablaTaal, tablaVolume };
    }

    function saveSettings() {
        writeJson(storageKey, {
            drumBeat,
            drumBpm,
            tablaNote,
            tablaTaal,
            tablaBpm,
            tablaVolume,
            ...getTanpuraSettings()
        });
    }

    function loadSettings() {
        const saved = readJson(storageKey, {});
        if (DRUM_BEATS[saved.drumBeat]) drumBeat = saved.drumBeat;
        if (Number.isFinite(Number(saved.drumBpm))) drumBpm = Number(saved.drumBpm);
        if (typeof saved.tablaNote === 'string') tablaNote = saved.tablaNote;
        if (TABLA_TAALS[saved.tablaTaal]) tablaTaal = saved.tablaTaal;
        if (Number.isFinite(Number(saved.tablaBpm))) tablaBpm = Number(saved.tablaBpm);
        if (Number.isFinite(Number(saved.tablaVolume))) tablaVolume = Math.max(0, Math.min(100, Number(saved.tablaVolume)));
        loadTanpuraSettings(saved);
    }

    function syncControls() {
        const drumSelect = document.getElementById('drumBeatSelect');
        const drumTempo = document.getElementById('drumBpmInput');
        const tablaNoteSelect = document.getElementById('tablaNoteSelect');
        const tablaTaalSelect = document.getElementById('tablaTaalSelect');
        const tablaTempo = document.getElementById('tablaBpmInput');
        const tablaVolumeInput = document.getElementById('tablaVolumeInput');
        const tablaVolumeLabel = document.getElementById('tablaVolumeLabel');
        if (drumSelect) drumSelect.value = drumBeat;
        if (drumTempo) drumTempo.value = String(drumBpm);
        if (tablaNoteSelect) tablaNoteSelect.value = tablaNote;
        if (tablaTaalSelect) tablaTaalSelect.value = tablaTaal;
        if (tablaTempo) tablaTempo.value = String(tablaBpm);
        if (tablaVolumeInput) tablaVolumeInput.value = String(tablaVolume);
        if (tablaVolumeLabel) tablaVolumeLabel.textContent = `${tablaVolume}%`;
        const drumLabel = document.getElementById('drumBpmLabel');
        const tablaLabel = document.getElementById('tablaBpmLabel');
        const tablaButton = document.getElementById('tablaPlayBtn');
        if (tablaButton) tablaButton.textContent = tablaPlaying ? '⏹ Stop tabla' : '▶ Play tabla';
        if (drumLabel) drumLabel.textContent = `${drumBpm} BPM`;
        if (tablaLabel) tablaLabel.textContent = `${tablaBpm} BPM`;
    }

    function renderTablaTool() {
        return `
        <section class="drum-machine-panel tabla-tool-card" aria-label="Tabla">
            <div class="drum-machine-heading"><h2>Tabla</h2></div>
            <div class="drum-machine-controls tabla-tool-controls">
                <label>Note
                    <select id="tablaNoteSelect" onchange="setTablaNote(this.value)">
                        <option value="C">C</option><option value="C#">C#</option><option value="D">D</option><option value="D#">D#</option>
                        <option value="E">E</option><option value="F">F</option><option value="F#">F#</option><option value="G">G</option>
                        <option value="G#">G#</option><option value="A">A</option><option value="A#">A#</option><option value="B">B</option>
                    </select>
                </label>
                <label>Taal
                    <select id="tablaTaalSelect" onchange="setTablaTaal(this.value)">
                        <option value="chautaal">Chautaal · 12</option><option value="dadra">Dadra · 6</option><option value="dhamar">Dhamar · 14</option>
                        <option value="deepchandi">Deepchandi · 14</option><option value="ektaal">Ektaal · 12</option><option value="jhaptaal">Jhaptaal · 10</option>
                        <option value="jhumra">Jhumra · 14</option><option value="keherwa">Keherwa · 8</option><option value="rupak">Rupak · 7</option>
                        <option value="teentaal">Teentaal · 16</option>
                    </select>
                </label>
                <label class="drum-tempo-control">Tempo <span id="tablaBpmLabel">${tablaBpm} BPM</span>
                    <input id="tablaBpmInput" type="range" min="30" max="220" value="${tablaBpm}" oninput="setTablaBpm(this.value)">
                </label>
                <label class="tanpura-volume-control" for="tablaVolumeInput">Volume <span id="tablaVolumeLabel">${tablaVolume}%</span>
                    <input id="tablaVolumeInput" type="range" min="0" max="100" value="${tablaVolume}" oninput="setTablaVolume(this.value)">
                </label>
                <button class="btn btn-primary tanpura-play-button" id="tablaPlayBtn" onclick="toggleTablaMachine()">${tablaPlaying ? '⏹ Stop tabla' : '▶ Play tabla'}</button>
            </div>
            <div class="drum-beat-indicator tabla-beat-indicator" id="tablaBeatIndicator" role="group" aria-label="Tabla rhythm strokes" aria-live="off"></div>
        </section>`;
    }

    function renderDrumIndicator(activeBeat = -1) {
        const indicator = document.getElementById('drumBeatIndicator');
        if (!indicator) return;
        const beat = DRUM_BEATS[drumBeat];
        indicator.innerHTML = Array.from({ length: beat.meter }, (_, index) =>
            `<span class="drum-beat-dot${index === activeBeat ? ' active' : ''}" aria-label="Beat ${index + 1}">${index + 1}</span>`
        ).join('');
    }

    function renderTablaIndicator(activeBeat = -1) {
        const indicator = document.getElementById('tablaBeatIndicator');
        if (!indicator) return;
        const taal = TABLA_TAALS[tablaTaal];
        let firstMatra = 0;
        indicator.innerHTML = taal.vibhags.map((matras, vibhagIndex) => {
            const startMatra = firstMatra;
            firstMatra += matras;
            const strokes = taal.bols.slice(startMatra, firstMatra).map((bol, offset) => {
                const index = startMatra + offset;
                return `<span class="tabla-rhythm-bol${index === activeBeat ? ' active' : ''}" aria-label="${bol}, matra ${index + 1}">${bol}</span>`;
            }).join('');
            return `<div class="tabla-vibhag" role="group" aria-label="Vibhag ${vibhagIndex + 1}, ${matras} matras"><span class="tabla-vibhag-label" aria-hidden="true">${vibhagIndex + 1}</span><div class="tabla-vibhag-strokes" style="--vibhag-beats:${matras}">${strokes}</div></div>`;
        }).join('');
    }

    function togglePerformancePanel() {
        const body = document.getElementById('performanceControlsBody');
        const toggle = document.getElementById('performanceControlsToggle');
        if (!body || !toggle) return;
        const expanded = body.hidden;
        body.hidden = !expanded;
        toggle.textContent = expanded ? '−' : '+';
        toggle.setAttribute('aria-expanded', String(expanded));
        toggle.setAttribute('aria-label', `${expanded ? 'Collapse' : 'Expand'} performance controls`);
    }

    function selectDrumBeat(value) {
        drumBeat = DRUM_BEATS[value] ? value : 'pop-44';
        drumStep = 0;
        saveSettings();
        if (drumPlaying) { stopDrum(); startDrum(); }
        else renderDrumIndicator();
    }

    function setDrumBpm(value) {
        drumBpm = Number(value);
        saveSettings();
        document.getElementById('drumBpmLabel').textContent = `${drumBpm} BPM`;
        if (drumPlaying) { stopDrum(); startDrum(); }
    }

    function toggleDrum() { if (drumPlaying) stopDrum(); else startDrum(); }

    function startDrum() {
        const context = getAudioContext();
        if (!context) return;
        if (context.state === 'suspended') context.resume();
        drumPlaying = true;
        drumStep = 0;
        document.getElementById('drumPlayBtn').textContent = '⏹ Stop beat';
        renderDrumIndicator();
        playDrumStep(context);
        drumInterval = setInterval(() => playDrumStep(context), 60000 / drumBpm / 2);
    }

    function stopDrum() {
        clearInterval(drumInterval);
        drumInterval = null;
        drumPlaying = false;
        drumStep = 0;
        const button = document.getElementById('drumPlayBtn');
        if (button) button.textContent = '▶ Play beat';
        renderDrumIndicator();
    }

    function playDrumStep(context) {
        const beat = DRUM_BEATS[drumBeat];
        renderDrumIndicator(Math.floor(drumStep / 2));
        const now = context.currentTime;
        if (beat.kick.includes(drumStep)) drumPlayer.play('kick', context, now);
        if (beat.snare.includes(drumStep)) drumPlayer.play('snare', context, now);
        if (beat.hat.includes(drumStep)) drumPlayer.play('hat', context, now);
        drumStep = (drumStep + 1) % (beat.meter * 2);
    }

    function setTablaBpm(value) {
        tablaBpm = Number(value);
        saveSettings();
        const label = document.getElementById('tablaBpmLabel');
        if (label) label.textContent = `${tablaBpm} BPM`;
        if (tablaPlaying) startTabla();
    }

    function setTablaNote(value) { tablaNote = value; saveSettings(); }

    function setTablaVolume(value) {
        tablaVolume = Math.max(0, Math.min(100, Number(value) || 0));
        saveSettings();
        const label = document.getElementById('tablaVolumeLabel');
        if (label) label.textContent = `${tablaVolume}%`;
    }

    function setTablaTaal(value) {
        tablaTaal = TABLA_TAALS[value] ? value : 'teentaal';
        tablaStep = 0;
        saveSettings();
        renderTablaIndicator();
        if (tablaPlaying) startTabla();
    }

    async function loadTablaSamples() {
        const context = getAudioContext();
        if (!context) throw new Error('Web Audio is not supported in this browser.');
        return tablaPlayer.load(context);
    }

    function toggleTabla() { if (tablaPlaying) stopTabla(); else startTabla(); }

    async function startTabla() {
        const startToken = ++tablaStartToken;
        const context = getAudioContext();
        if (!context) return;
        if (context.state === 'suspended') context.resume().catch(() => {});
        try {
            await loadTablaSamples();
        } catch (error) {
            console.error('Tabla samples could not be loaded:', error);
            const button = document.getElementById('tablaPlayBtn');
            if (button) button.textContent = '⚠ Tabla samples unavailable';
            return;
        }
        if (startToken !== tablaStartToken) return;
        clearTablaScheduler();
        tablaPlaying = true;
        tablaStep = 0;
        tablaNextStepTime = context.currentTime + TABLA_START_DELAY_SECONDS;
        const button = document.getElementById('tablaPlayBtn');
        if (button) button.textContent = '⏹ Stop tabla';
        scheduleTablaAhead(context);
        tablaSchedulerId = setInterval(() => scheduleTablaAhead(context), TABLA_SCHEDULER_INTERVAL_MS);
    }

    function scheduleTablaHighlight(step, when, context, generation) {
        const delay = Math.max(0, (when - context.currentTime) * 1000);
        const timer = setTimeout(() => {
            tablaHighlightTimers.delete(timer);
            if (!tablaPlaying || generation !== tablaScheduleGeneration) return;
            renderTablaIndicator(step);
        }, delay);
        tablaHighlightTimers.add(timer);
    }

    function scheduleTablaAhead(context) {
        if (!tablaPlaying) return;

        if (tablaNextStepTime < context.currentTime - TABLA_SCHEDULE_AHEAD_SECONDS) {
            // Resume from the next unscheduled beat if browser timers were throttled.
            tablaNextStepTime = context.currentTime + TABLA_START_DELAY_SECONDS;
        }

        const scheduleThrough = context.currentTime + TABLA_SCHEDULE_AHEAD_SECONDS;
        while (tablaPlaying && tablaNextStepTime <= scheduleThrough) {
            const taal = TABLA_TAALS[tablaTaal];
            const step = tablaStep;
            const when = tablaNextStepTime;
            const beatDuration = 60 / tablaBpm;
            const generation = tablaScheduleGeneration;

            tablaPlayer.playBol(taal.bols[step], context, when, (TABLA_NOTE_FREQUENCIES[tablaNote] || 440) / 440, tablaVolume / 100, beatDuration);
            scheduleTablaHighlight(step, when, context, generation);
            tablaStep = (step + 1) % taal.meter;
            tablaNextStepTime = when + beatDuration;
        }
    }

    function clearTablaScheduler() {
        clearInterval(tablaSchedulerId);
        tablaSchedulerId = null;
        tablaScheduleGeneration += 1;
        tablaHighlightTimers.forEach(clearTimeout);
        tablaHighlightTimers.clear();
    }

    function stopTabla() {
        tablaStartToken += 1;
        clearTablaScheduler();
        tablaPlaying = false;
        tablaStep = 0;
        const button = document.getElementById('tablaPlayBtn');
        if (button) button.textContent = '▶ Play tabla';
        renderTablaIndicator();
    }

    return {
        getSettings, loadSettings, saveSettings, syncControls, renderDrumIndicator, renderTablaIndicator,
        togglePerformancePanel, renderTablaTool,
        selectDrumBeat, setDrumBpm, toggleDrum, stopDrum,
        setTablaBpm, setTablaNote, setTablaTaal, setTablaVolume, toggleTabla
    };
}
