import { CHORD_REGEX, transposeChord } from '../music/chords.js';

export function renderSongContent({ song, transposeOffset, currentFontSize, metronomeSettings, rhythmSettings, showRhythmSamplers, escapeHtml }) {
    let htmlContent = '';
    let scrollGroup = 0;
    let linesInScrollGroup = 0;
    song.lines.forEach(lineObj => {
        const lineText = String(lineObj.text ?? '');
        if (!lineText.trim()) {
            htmlContent += '<span class="song-line song-line-break" aria-hidden="true"> </span>\n';
            scrollGroup++;
            linesInScrollGroup = 0;
            return;
        }
        let text = lineText;
        text = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        
        if (lineObj.is_chord) {
            text = text.replace(CHORD_REGEX, (match) => {
                const transposed = transposeChord(match, transposeOffset);
                const safeChord = escapeHtml(transposed);
                return `<span class="chord" data-chord="${safeChord}" role="button" tabindex="0" aria-label="Show ${safeChord} chord diagram">${safeChord}</span>`;
            });
        }
        if (linesInScrollGroup === 4) { scrollGroup++; linesInScrollGroup = 0; }
        htmlContent += `<span class="song-line" data-scroll-group="${scrollGroup}">${text}</span>\n`;
        linesInScrollGroup++;
    });

    return `
        <section class="performance-panel" aria-label="Controls"${showRhythmSamplers ? '' : ' hidden'}>
            <div class="performance-heading" onclick="togglePerformanceControls()" onkeydown="if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); togglePerformanceControls(); }" role="button" tabindex="0">
                <h5>🎵 Controls</h5>
                <div class="performance-heading-actions"><button class="drum-machine-toggle" id="performanceControlsToggle" onclick="event.stopPropagation(); togglePerformanceControls()" aria-label="Expand controls" aria-expanded="false" aria-controls="performanceControlsBody">+</button></div>
            </div>
            <div class="performance-controls controls-sections" id="performanceControlsBody" hidden>
                <section class="controls-subsection metronome-section" aria-label="Metronome">
                    <h5>Metronome</h5>
                    <div class="controls-subsection-content">
                        <label>Tempo <span id="metronomeBpmLabel">${metronomeSettings.bpm} BPM</span>
                            <input id="metronomeBpmInput" type="range" min="30" max="220" value="${metronomeSettings.bpm}" oninput="setMetronomeBpm(this.value)">
                        </label>
                        <label class="metronome-accent"><input id="metronomeAccentInput" type="checkbox" ${metronomeSettings.accent ? 'checked' : ''} onchange="setMetronomeAccent(this.checked)"> Accent first beat</label>
                        <button class="btn btn-primary" id="metronomePlayBtn" onclick="toggleMetronome()">▶ Start metronome</button>
                    </div>
                </section>
                <section class="controls-subsection drum-section" aria-label="Drum beat sampler">
                    <h5>🥁 Drum Beat Sampler</h5>
                    <div class="controls-subsection-content drum-machine-controls">
                        <label class="drum-tempo-control">Tempo <span id="drumBpmLabel">${rhythmSettings.drumBpm} BPM</span>
                            <input id="drumBpmInput" type="range" min="60" max="180" value="${rhythmSettings.drumBpm}" oninput="setDrumBpm(this.value)">
                        </label>
                        <label>Beat
                            <select id="drumBeatSelect" onchange="selectDrumBeat(this.value)">
                                <option value="pop-44">Pop · 4/4</option><option value="rock-44">Rock · 4/4</option>
                                <option value="pop-34">Pop · 3/4</option><option value="rock-34">Rock · 3/4</option>
                                <option value="pop-24">Pop · 2/4</option><option value="rock-24">Rock · 2/4</option>
                                <option value="jazz-44">Jazz · 4/4</option><option value="jazz-34">Jazz · 3/4</option><option value="jazz-24">Jazz · 2/4</option>
                                <option value="funk-44">Funk · 4/4</option><option value="funk-34">Funk · 3/4</option><option value="funk-24">Funk · 2/4</option>
                                <option value="disco-44">Disco · 4/4</option><option value="disco-34">Disco · 3/4</option><option value="disco-24">Disco · 2/4</option>
                                <option value="hiphop-44">Hip Hop · 4/4</option><option value="hiphop-34">Hip Hop · 3/4</option><option value="hiphop-24">Hip Hop · 2/4</option>
                            </select>
                        </label>
                        <button class="btn btn-primary" id="drumPlayBtn" onclick="toggleDrumMachine()">▶ Play beat</button>
                    </div>
                    <div class="drum-beat-indicator" id="drumBeatIndicator" aria-live="off"></div>
                </section>
            </div>
        </section>
        <div class="strumming-player-panel" id="strummingPlayerPanel">
            <div class="strumming-header">
                <h3>🎸 Strumming Pattern Visualizer: <span id="strumPatternTitle">${escapeHtml(song.strumming || '')}</span></h3>
                <button class="btn" onclick="toggleStrummingPlayer()">✕ Close</button>
            </div>
            <div class="strumming-strokes-row" id="strokesRow">
                <!-- Populated dynamically -->
            </div>
            <div class="strumming-controls">
                <button class="btn btn-primary" id="strumPlayPauseBtn" onclick="toggleStrummingPlayback()">▶️ Play Rhythm</button>
                <button class="btn" onclick="adjustStrumBpm(-10)">🐢 Slower</button>
                <span id="strumBpmLabel" style="font-weight: 600; font-size: 0.9rem;">90 BPM</span>
                <button class="btn" onclick="adjustStrumBpm(10)">🐇 Faster</button>
            </div>
        </div>
        <div class="content-card">
        <pre id="songPre" style="font-size: ${currentFontSize}px;">${htmlContent}</pre>
        <div class="song-footer-back-wrap">
            <button class="btn song-footer-back" onclick="goBackToSongList()"><span aria-hidden="true">←</span><span>Back</span></button>
        </div>
        </div>
    `;
}
