export function renderPersonalSongPage({ personalSongs, escapeHtml }) {
    const savedSongs = personalSongs.length
        ? `<div class="personal-song-list">${personalSongs.map(song => `<article class="personal-song-saved-item"><div><h3>${escapeHtml(song.title)}</h3><p>${escapeHtml(song.singer || 'Unknown artist')} · ${escapeHtml(song.language || 'Nepali')}${song.key ? ` · Key: ${escapeHtml(song.key)}` : ''}${song.capo && song.capo !== 'None' ? ` · Capo: ${escapeHtml(song.capo)}` : ''}${song.genre ? ` · ${escapeHtml(song.genre)}` : ''}${song.strumming ? ` · Strumming: ${escapeHtml(song.strumming)}` : ''}</p></div><div class="personal-song-saved-actions"><button class="btn" type="button" data-personal-song-preview="${escapeHtml(song.filename)}">Preview</button><button class="btn" type="button" data-personal-song-open="${escapeHtml(song.filename)}">Open song</button><button class="btn btn-primary" type="button" data-personal-song-review="${escapeHtml(song.filename)}" disabled>Submit for Review</button></div><pre class="personal-song-saved-preview" data-personal-song-preview-content="${escapeHtml(song.filename)}" hidden></pre></article>`).join('')}</div>`
        : '<p class="personal-song-empty">No songs saved locally yet.</p>';
    return `<div class="content-card config-card">
        <header class="config-header"><div><h1>Song Contributions</h1><p>Submit songs for review or save them in this browser.</p></div><button class="btn btn-primary" onclick="showHome()">🏠 Home</button></header>
        <div class="config-section personal-song-saved-section">
            <h2>Songs saved on this device</h2>
            ${savedSongs}
        </div>
        <section class="config-section personal-song-section">
            <h2>Add a personal song</h2>
            <p class="personal-song-intro">Paste song text you own or have permission to use. Preview it, then submit the rendered Markdown for review by email or download it. To add a downloaded song to the project, move its .md file into the songs folder and run <code>just generate</code>.</p>
            <form id="personalSongForm" class="personal-song-form" onsubmit="event.preventDefault(); previewPersonalSong();">
                <label class="personal-song-field">Song title
                    <input id="personalSongTitle" type="text" maxlength="140" autocomplete="off" required>
                </label>
                <label class="personal-song-field">Singer / artist
                    <input id="personalSongSinger" type="text" maxlength="100" autocomplete="off" placeholder="Optional">
                </label>
                <label class="personal-song-field">Capo
                    <input id="personalSongCapo" type="text" maxlength="40" autocomplete="off" placeholder="Optional, e.g. 2 or None">
                </label>
                <label class="personal-song-field">Genre
                    <input id="personalSongGenre" type="text" maxlength="80" autocomplete="off" placeholder="Optional, e.g. Campfire">
                </label>
                <label class="personal-song-field">Strumming
                    <input id="personalSongStrumming" type="text" maxlength="120" autocomplete="off" placeholder="Optional, e.g. D U SUDU">
                </label>
                <label class="personal-song-field">Key
                    <select id="personalSongKey">
                        <option value="">Auto-detect</option>
                        <option>C</option><option>C#</option><option>D</option><option>D#</option>
                        <option>E</option><option>F</option><option>F#</option><option>G</option>
                        <option>G#</option><option>A</option><option>A#</option><option>B</option>
                    </select>
                </label>
                <label class="personal-song-field">Language
                    <select id="personalSongLanguage"><option>Nepali</option><option>Hindi</option><option>English</option></select>
                </label>
                <label class="personal-song-field personal-song-field-wide">Song text
                    <textarea id="personalSongText" rows="12" placeholder="Paste chord lines and lyrics here" required></textarea>
                </label>
                <div class="personal-song-actions personal-song-field-wide">
                    <button class="btn btn-primary" id="previewPersonalSongBtn" type="submit" disabled>Preview song</button>
                    <button class="btn" id="savePersonalSongBtn" type="button" onclick="savePersonalSong()" disabled>Download and open song</button>
                    <button class="btn" id="submitPersonalSongBtn" type="button" onclick="submitPersonalSongForReview()" disabled>Submit for Review</button>
                </div>
            </form>
            <p class="personal-song-status" id="personalSongStatus" role="status" aria-live="polite"></p>
            <section class="personal-song-preview" id="personalSongPreview" aria-label="Song preview" hidden>
                <h2>Preview</h2>
                <p id="personalSongPreviewMeta"></p>
                <pre id="personalSongPreviewText"></pre>
            </section>
        </section>
    </div>`;
}
