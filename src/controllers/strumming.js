import { getAudioContext } from '../audio/audio-context.js';
import { parseStrummingPattern } from '../audio/strumming-config.js';
import { createStrummingPlayer } from '../audio/strumming-player.js';

export function createStrummingController({ getSong }) {
    let playing = false;
    let strokes = [];
    let bpm = 90;
    const player = createStrummingPlayer({
        getContext: getAudioContext,
        getSampledGuitar: () => ({
            instrument: window._tone_0250_SoundBlasterOld_sf2,
            instrumentName: '_tone_0250_SoundBlasterOld_sf2',
            Player: window.WebAudioFontPlayer
        }),
        onStroke: highlightStroke
    });

    function togglePanel() {
        const panel = document.getElementById('strummingPlayerPanel');
        if (!panel) return;
        if (panel.classList.toggle('active')) buildStrokesCards();
        else stop();
    }

    function buildStrokesCards() {
        const song = getSong();
        if (!song) return;
        strokes = parseStrummingPattern(song.strumming);
        const row = document.getElementById('strokesRow');
        if (!row) return;
        row.innerHTML = strokes.map((stroke, index) => {
            const isRest = stroke.trim() === '';
            let icon = '↓';
            let label = 'Down';
            if (isRest) { icon = '—'; label = 'Rest'; }
            else if (stroke === 'U') { icon = '↑'; label = 'Up'; }
            else if (stroke === 'C') { icon = '✋'; label = 'Chuck / Slap'; }
            else if (stroke === 'M' || stroke === 'X') { icon = '✖'; label = 'Mute'; }
            else if (stroke === 'S') { icon = '✋'; label = 'Slap'; }
            return `<div class="stroke-card${isRest ? ' stroke-rest' : ''}" id="stroke-${index}"><div class="stroke-icon">${icon}</div><div class="stroke-label">${label}</div></div>`;
        }).join('');
    }

    function togglePlayback() {
        const button = document.getElementById('strumPlayPauseBtn');
        if (!player.isPlaying) {
            if (!strokes.length) buildStrokesCards();
            playing = player.start(strokes, bpm);
            if (playing && button) button.innerText = '⏸️ Pause';
        } else stop();
    }

    function highlightStroke(index) {
        document.querySelectorAll('.stroke-card').forEach((card, cardIndex) => {
            card.classList.toggle('active', cardIndex === index);
        });
    }

    function stop() {
        playing = false;
        player.stop();
        const button = document.getElementById('strumPlayPauseBtn');
        if (button) button.innerText = '▶️ Play Rhythm';
        document.querySelectorAll('.stroke-card').forEach(card => card.classList.remove('active'));
    }

    function adjustBpm(delta) {
        bpm = Math.max(40, Math.min(200, bpm + delta));
        document.getElementById('strumBpmLabel').innerText = `${bpm} BPM`;
        if (playing) player.restart(bpm);
    }

    return { togglePanel, togglePlayback, stop, adjustBpm, buildStrokesCards, highlightStroke, getBpm: () => bpm };
}
