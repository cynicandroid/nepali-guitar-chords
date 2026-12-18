import { getAudioContext } from '../audio/audio-context.js';

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const MAIN_NOTE_LABELS = ['Sa', null, 'Re', null, 'Ga', 'Ma', null, 'Pa', null, 'Dha', null, 'Ni'];
const PRIMARY_NOTES = new Set([0, 2, 4, 5, 7, 9, 11]);
const PLAYABLE_NOTE_INDICES = [0, 2, 4, 5, 7, 9, 11, 12];

function dialMarkers(saNote) {
    const saIndex = NOTE_NAMES.indexOf(saNote);
    return NOTE_NAMES.map((_, index) => {
        const angle = (-90 + index * 30) * Math.PI / 180;
        const x1 = 180 + Math.cos(angle) * 102;
        const y1 = 180 + Math.sin(angle) * 102;
        const x2 = 180 + Math.cos(angle) * 114;
        const y2 = 180 + Math.sin(angle) * 114;
        const radius = PRIMARY_NOTES.has(index) ? 148 : 78;
        const tx = 180 + Math.cos(angle) * radius;
        const ty = 180 + Math.sin(angle) * radius;
        const major = PRIMARY_NOTES.has(index);
        const noteName = NOTE_NAMES[(saIndex + index) % 12];
        const mainLabel = MAIN_NOTE_LABELS[index];
        const label = mainLabel
            ? `<tspan x="${tx.toFixed(1)}" dy="-5">${mainLabel}</tspan><tspan x="${tx.toFixed(1)}" dy="13">${noteName}</tspan>`
            : noteName;
        return `<g class="sur-dial-mark${major ? ' major' : ' minor'}" data-note-index="${index}" aria-label="${mainLabel ? `${mainLabel}, ${noteName}` : noteName}">
            <line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" />
            <circle cx="${(180 + Math.cos(angle) * 96).toFixed(1)}" cy="${(180 + Math.sin(angle) * 96).toFixed(1)}" r="${major ? 4 : 2.5}" />
            <text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}">${label}</text>
        </g>`;
    }).join('');
}

export function createSurMeterController({ setTanpuraNote, playTanpura, stopTanpura, isTanpuraPlaying, canPlayTanpura }) {
    let stream = null;
    let context = null;
    let analyser = null;
    let source = null;
    let frame = 0;
    let tonic = 'C';
    let running = false;
    let starting = false;
    let startToken = 0;
    let samples = null;
    let lastAnalysisAt = 0;
    let toneContext = null;
    let toneOscillators = [];
    let toneGain = null;
    let selectedToneIndex = -1;
    let syncWithTanpura = false;

    function noteButtons() {
        const saIndex = NOTE_NAMES.indexOf(tonic);
        return PLAYABLE_NOTE_INDICES.map(index => {
            const note = NOTE_NAMES[(saIndex + index) % 12];
            const mainLabel = index === 12 ? 'Sa' : MAIN_NOTE_LABELS[index];
            const label = mainLabel
                ? `<span class="sur-note-main">${mainLabel}</span><span class="sur-note-western">${note}</span>`
                : `<span class="sur-note-main">${note}</span>`;
            return `<button type="button" class="sur-note-button${selectedToneIndex === index ? ' active' : ''}" aria-pressed="${selectedToneIndex === index}" aria-label="Play ${mainLabel ? `${mainLabel}, ` : ''}${note}" onclick="toggleSurNote(${index})">${label}</button>`;
        }).join('');
    }

    function renderNoteButtons() {
        const grid = document.getElementById('surNoteButtons');
        if (grid) grid.innerHTML = noteButtons();
    }

    function stopTone() {
        if (toneOscillators.length) {
            const oscillators = toneOscillators;
            const gain = toneGain;
            toneOscillators = [];
            toneGain = null;
            if (gain && toneContext) gain.gain.setTargetAtTime(0, toneContext.currentTime, 0.015);
            oscillators.forEach(oscillator => {
                try { oscillator.stop(toneContext ? toneContext.currentTime + 0.08 : undefined); } catch (_) {}
                oscillator.onended = () => oscillator.disconnect();
            });
            if (gain) setTimeout(() => gain.disconnect(), 150);
        }
        selectedToneIndex = -1;
        renderNoteButtons();
    }

    function playTone(index) {
        toneContext = getAudioContext();
        if (!toneContext) return;
        if (toneContext.state === 'suspended') toneContext.resume();
        const gain = toneContext.createGain();
        const midi = 60 + NOTE_NAMES.indexOf(tonic) + index;
        const fundamental = 440 * Math.pow(2, (midi - 69) / 12);
        // A small additive reed spectrum gives the sustained notes a warm,
        // harmonium-like color while preserving a clear pitch center.
        const partials = [
            { ratio: 1, level: 0.72, detune: 0 },
            { ratio: 1, level: 0.16, detune: 4 },
            { ratio: 2, level: 0.27, detune: 0 },
            { ratio: 3, level: 0.12, detune: 0 },
            { ratio: 4, level: 0.06, detune: 0 },
        ];
        const oscillators = partials.map(partial => {
            const oscillator = toneContext.createOscillator();
            const partialGain = toneContext.createGain();
            oscillator.type = 'sine';
            oscillator.frequency.value = fundamental * partial.ratio;
            oscillator.detune.value = partial.detune;
            partialGain.gain.value = partial.level;
            oscillator.connect(partialGain);
            partialGain.connect(gain);
            oscillator.start();
            return oscillator;
        });
        gain.gain.setValueAtTime(0, toneContext.currentTime);
        gain.gain.linearRampToValueAtTime(0.16, toneContext.currentTime + 0.035);
        gain.connect(toneContext.destination);
        toneOscillators = oscillators;
        toneGain = gain;
        selectedToneIndex = index;
        renderNoteButtons();
    }

    function toggleNote(index) {
        if (!PLAYABLE_NOTE_INDICES.includes(index)) return;
        if (selectedToneIndex === index) stopTone();
        else { stopTone(); playTone(index); }
    }

    function renderTool() {
        return `
        <section class="drum-machine-panel sur-meter-card" aria-label="Live Sur Meter">
            <div class="drum-machine-heading"><h2>Sur Meter</h2><span class="sur-meter-live" id="surLiveBadge" hidden><i></i> Live</span></div>
            <div class="sur-meter-content">
                <div class="sur-meter-settings">
                    <label for="surSaSelect">Set Sa</label>
                    <select id="surSaSelect" onchange="setSurSa(this.value)">
                        ${NOTE_NAMES.map(note => `<option value="${note}"${note === tonic ? ' selected' : ''}>${note}</option>`).join('')}
                    </select>
                    <span class="sur-meter-hint">Choose your Sa, then sing or play a note.</span>
                </div>
                <div class="sur-dial-wrap">
                    <svg class="sur-dial" viewBox="0 0 360 360" role="img" aria-label="Circular pitch dial relative to Sa">
                        <defs>
                            <linearGradient id="surDialRimGradient" x1="0" y1="0" x2="1" y2="1">
                                <stop offset="0%" stop-color="var(--primary)" />
                                <stop offset="50%" stop-color="var(--primary-hover)" />
                                <stop offset="100%" stop-color="var(--primary)" />
                            </linearGradient>
                        </defs>
                        <circle class="sur-dial-face" cx="180" cy="180" r="118" />
                        <circle class="sur-dial-inner-ring" cx="180" cy="180" r="90" />
                        <g id="surDialMarks">${dialMarkers(tonic)}</g>
                        <g class="sur-dial-needle" id="surMeterNeedle">
                            <line x1="180" y1="180" x2="180" y2="88" />
                            <circle cx="180" cy="88" r="6" />
                        </g>
                        <circle class="sur-dial-hub" cx="180" cy="180" r="9" />
                    </svg>
                </div>
                <div class="sur-dial-readout" aria-live="polite" aria-atomic="true">
                    <div class="sur-meter-name" id="surMeterName">—</div>
                    <div class="sur-meter-note" id="surMeterNote">Waiting</div>
                    <div class="sur-meter-deviation" id="surMeterDeviation"></div>
                </div>
                <p class="sur-meter-key-label" id="surMeterKeyLabel">Sa = C · dial position is relative to Sa</p>
                <div class="sur-note-section">
                <p class="sur-note-instruction">Tap a note to play a continuous harmonium-like tone.</p>
                    <div class="sur-note-grid" id="surNoteButtons">${noteButtons()}</div>
                </div>
                <div class="sur-meter-action-row">
                    <button class="btn btn-primary sur-meter-button" id="surMeterButton" type="button" onclick="toggleSurMeter()">Start Meter</button>
                    <label class="sur-tanpura-sync"><input id="surTanpuraSync" type="checkbox"${syncWithTanpura ? ' checked' : ''} onchange="setSurTanpuraSync(this.checked)"> <span>Sync with Tanpura</span></label>
                    <p class="sur-meter-status" id="surMeterStatus" role="status">Tap Start Meter to listen.</p>
                </div>
            </div>
        </section>`;
    }

    function setSa(value) {
        if (!NOTE_NAMES.includes(value)) return;
        tonic = value;
        const select = document.getElementById('surSaSelect');
        if (select) select.value = tonic;
        const marks = document.getElementById('surDialMarks');
        if (marks) marks.innerHTML = dialMarkers(tonic);
        renderNoteButtons();
        if (toneOscillators.length && toneContext) {
            const midi = 60 + NOTE_NAMES.indexOf(tonic) + selectedToneIndex;
            const fundamental = 440 * Math.pow(2, (midi - 69) / 12);
            const ratios = [1, 1, 2, 3, 4];
            toneOscillators.forEach((oscillator, index) => {
                oscillator.frequency.setTargetAtTime(fundamental * ratios[index], toneContext.currentTime, 0.03);
            });
        }
        display('surMeterKeyLabel', `Sa = ${tonic} · dial position is relative to Sa`);
        if (syncWithTanpura) setTanpuraNote?.(tonic);
    }

    function setSyncWithTanpura(enabled) {
        syncWithTanpura = Boolean(enabled);
        const checkbox = document.getElementById('surTanpuraSync');
        if (checkbox) checkbox.checked = syncWithTanpura;
        if (syncWithTanpura) {
            if (!canPlayTanpura?.()) {
                syncWithTanpura = false;
                if (checkbox) checkbox.checked = false;
                display('surMeterStatus', 'Tanpura samples are not ready yet.');
                return;
            }
            setTanpuraNote?.(tonic);
            if (!isTanpuraPlaying?.()) playTanpura?.();
        } else {
            stopTanpura?.();
        }
    }

    function display(id, text) {
        const element = document.getElementById(id);
        if (element) element.textContent = text;
    }

    function updatePitch() {
        if (!running || !analyser || !samples) return;
        const now = performance.now();
        if (now - lastAnalysisAt >= 50) {
            lastAnalysisAt = now;
            analyser.getFloatTimeDomainData(samples);
            const { frequency, clarity, rms } = detectPitch(samples, context.sampleRate);
            if (frequency && clarity > 0.78 && rms > 0.008) {
                const midiFloat = 69 + 12 * Math.log2(frequency / 440);
                const midi = Math.round(midiFloat);
                const pitchClass = ((midi % 12) + 12) % 12;
                const cents = Math.round((midiFloat - midi) * 100);
                const tonicIndex = NOTE_NAMES.indexOf(tonic);
                const relativeSemitones = ((midiFloat - tonicIndex) % 12 + 12) % 12;
                const noteIndex = Math.round(relativeSemitones) % 12;
                display('surMeterName', MAIN_NOTE_LABELS[noteIndex] || NOTE_NAMES[(tonicIndex + noteIndex) % 12]);
                display('surMeterNote', `${NOTE_NAMES[pitchClass]} · octave ${Math.floor(midi / 12) - 1}`);
                display('surMeterDeviation', cents === 0 ? 'In tune' : `${Math.abs(cents)} cents ${cents < 0 ? 'flat' : 'sharp'}`);
                const needle = document.getElementById('surMeterNeedle');
                if (needle) {
                    const angle = (-90 + relativeSemitones * 30) * Math.PI / 180;
                    const x = 180 + Math.cos(angle) * 92;
                    const y = 180 + Math.sin(angle) * 92;
                    const line = needle.querySelector('line');
                    const tip = needle.querySelector('circle');
                    line?.setAttribute('x2', x.toFixed(1));
                    line?.setAttribute('y2', y.toFixed(1));
                    tip?.setAttribute('cx', x.toFixed(1));
                    tip?.setAttribute('cy', y.toFixed(1));
                }
                document.querySelectorAll('.sur-dial-mark').forEach(mark => {
                    mark.classList.toggle('active', Number(mark.dataset.noteIndex) === noteIndex);
                    mark.classList.toggle('in-range', Number(mark.dataset.noteIndex) === noteIndex && Math.abs(cents) <= 15);
                });
                const readout = document.querySelector('.sur-dial-readout');
                if (readout) readout.classList.toggle('in-tune', Math.abs(cents) <= 15);
            } else if (rms < 0.008) {
                display('surMeterName', '—');
                display('surMeterNote', 'Listening…');
                display('surMeterDeviation', 'Sing or play a steady note');
                document.querySelectorAll('.sur-dial-mark.active').forEach(mark => {
                    mark.classList.remove('active', 'in-range');
                });
            }
        }
        frame = requestAnimationFrame(updatePitch);
    }

    function detectPitch(buffer, sampleRate) {
        let rms = 0;
        for (let i = 0; i < buffer.length; i++) rms += buffer[i] * buffer[i];
        rms = Math.sqrt(rms / buffer.length);
        if (rms < 0.006) return { frequency: 0, clarity: 0, rms };
        let bestOffset = -1;
        let bestCorrelation = 0;
        const minOffset = Math.floor(sampleRate / 1000);
        const maxOffset = Math.min(Math.floor(sampleRate / 65), buffer.length - 1);
        const correlationAt = offset => {
            let correlation = 0;
            for (let i = 0; i < buffer.length - offset; i++) correlation += buffer[i] * buffer[i + offset];
            return correlation / (buffer.length - offset);
        };
        for (let offset = minOffset; offset <= maxOffset; offset++) {
            const correlation = correlationAt(offset);
            if (correlation > bestCorrelation) {
                bestCorrelation = correlation;
                bestOffset = offset;
            }
        }
        if (bestOffset < 0) return { frequency: 0, clarity: 0, rms };
        const before = bestOffset > minOffset ? correlationAt(bestOffset - 1) : bestCorrelation;
        const after = bestOffset < maxOffset ? correlationAt(bestOffset + 1) : bestCorrelation;
        const denominator = before - 2 * bestCorrelation + after;
        const correction = denominator ? 0.5 * (before - after) / denominator : 0;
        const period = bestOffset + Math.max(-0.5, Math.min(0.5, correction));
        return { frequency: sampleRate / period, clarity: bestCorrelation / (rms * rms), rms };
    }

    async function start() {
        if (running || starting) return;
        starting = true;
        const token = ++startToken;
        const status = document.getElementById('surMeterStatus');
        const button = document.getElementById('surMeterButton');
        let microphone = null;
        let audioContext = null;
        if (button) { button.disabled = true; button.textContent = 'Starting…'; }
        if (status) status.textContent = 'Requesting microphone access…';
        try {
            if (!navigator.mediaDevices?.getUserMedia) throw new Error('Microphone access is unavailable in this browser.');
            microphone = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
            if (token !== startToken) {
                microphone.getTracks().forEach(track => track.stop());
                return;
            }
            audioContext = new (window.AudioContext || window.webkitAudioContext)();
            await audioContext.resume();
            if (token !== startToken) {
                microphone.getTracks().forEach(track => track.stop());
                audioContext.close();
                return;
            }
            stream = microphone;
            context = audioContext;
            analyser = context.createAnalyser();
            analyser.fftSize = 4096;
            analyser.smoothingTimeConstant = 0;
            samples = new Float32Array(analyser.fftSize);
            source = context.createMediaStreamSource(stream);
            source.connect(analyser);
            running = true;
            starting = false;
            if (button) { button.disabled = false; button.textContent = 'Stop Meter'; }
            document.getElementById('surLiveBadge')?.removeAttribute('hidden');
            if (status) status.textContent = 'Listening live. Audio stays on this device.';
            updatePitch();
        } catch (error) {
            microphone?.getTracks().forEach(track => track.stop());
            if (audioContext && audioContext !== context) audioContext.close();
            if (token === startToken) {
                stop();
                if (status) status.textContent = error.name === 'NotAllowedError'
                    ? 'Microphone permission was denied. Allow access in your browser settings and try again.'
                    : error.message || 'Could not start the microphone meter.';
            }
        }
    }

    function stop() {
        startToken += 1;
        starting = false;
        running = false;
        cancelAnimationFrame(frame);
        source?.disconnect();
        source = null;
        stream?.getTracks().forEach(track => track.stop());
        stream = null;
        context?.close();
        context = null;
        analyser = null;
        samples = null;
        const button = document.getElementById('surMeterButton');
        if (button) { button.disabled = false; button.textContent = 'Start Meter'; }
        document.getElementById('surLiveBadge')?.setAttribute('hidden', '');
        const needle = document.getElementById('surMeterNeedle');
        needle?.querySelector('line')?.setAttribute('x2', '180');
        needle?.querySelector('line')?.setAttribute('y2', '88');
        needle?.querySelector('circle')?.setAttribute('cx', '180');
        needle?.querySelector('circle')?.setAttribute('cy', '88');
        document.querySelector('.sur-dial-readout')?.classList.remove('in-tune');
        document.querySelectorAll('.sur-dial-mark.active').forEach(mark => mark.classList.remove('active'));
        display('surMeterName', '—');
        display('surMeterNote', 'Waiting');
        display('surMeterDeviation', '');
        document.querySelectorAll('.sur-dial-mark.active').forEach(mark => {
            mark.classList.remove('active', 'in-range');
        });
        const status = document.getElementById('surMeterStatus');
        if (status) status.textContent = 'Tap Start Meter to listen.';
    }

    function toggle() { return running ? stop() : start(); }

    return { renderTool, setSa, toggle, toggleNote, setSyncWithTanpura, stop };
}
