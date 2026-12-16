export function renderAddUpdateSongPage({ localSongs, escapeHtml, isEditing = false }) {
    const savedSongs = localSongs.length
        ? `<div class="add-update-song-list">${localSongs.map(song => `<article class="add-update-song-saved-item"><div><h3>${escapeHtml(song.title)}</h3><p>${escapeHtml(song.singer || 'Unknown artist')} · ${escapeHtml(song.language || 'Nepali')}${song.key ? ` · Key: ${escapeHtml(song.key)}` : ''}${song.capo && song.capo !== 'None' ? ` · Capo: ${escapeHtml(song.capo)}` : ''}${song.genre ? ` · ${escapeHtml(song.genre)}` : ''}${song.strumming ? ` · Strumming: ${escapeHtml(song.strumming)}` : ''}</p></div><div class="add-update-song-saved-actions"><button class="btn" type="button" data-add-update-song-preview="${escapeHtml(song.filename)}">Preview</button><button class="btn" type="button" data-add-update-song-open="${escapeHtml(song.filename)}">Open song</button><button class="btn btn-primary" type="button" data-add-update-song-review="${escapeHtml(song.filename)}" disabled>Submit for Review</button></div><pre class="add-update-song-saved-preview" hidden></pre></article>`).join('')}</div>`
        : '<p class="add-update-song-empty">No songs saved locally yet.</p>';
    return `<div class="content-card config-card">
        <header class="config-header"><div><h1>Add/Update Song</h1><p>Add a song, update an existing one, save it in this browser, or submit it for review.</p></div><button class="btn btn-primary" onclick="showHome()">🏠 Home</button></header>
        <div class="config-section add-update-song-saved-section">
            <h2>Songs saved in this browser</h2>
            ${savedSongs}
        </div>
        <section class="config-section add-update-song-section">
            <h2>Song details</h2>
            <p class="add-update-song-intro">Enter song details and text. Preview it, then download a Markdown copy or submit it for review by email. To add the downloaded file to the project, move its .md file into the songs folder and run <code>just generate</code>.</p>
            <form id="addUpdateSongForm" class="add-update-song-form" onsubmit="event.preventDefault(); previewAddUpdateSong();">
                <label class="add-update-song-field">Song title
                    <input id="addUpdateSongTitle" type="text" maxlength="140" autocomplete="off" required>
                </label>
                <label class="add-update-song-field">Singer / artist
                    <input id="addUpdateSongSinger" type="text" maxlength="100" autocomplete="off" placeholder="Optional">
                </label>
                <label class="add-update-song-field">Capo
                    <input id="addUpdateSongCapo" type="text" maxlength="40" autocomplete="off" placeholder="Optional, e.g. 2 or None">
                </label>
                <label class="add-update-song-field">Genre
                    <input id="addUpdateSongGenre" type="text" maxlength="80" autocomplete="off" placeholder="Optional, e.g. Campfire">
                </label>
                <label class="add-update-song-field">Strumming
                    <input id="addUpdateSongStrumming" type="text" maxlength="120" autocomplete="off" placeholder="Optional, e.g. D U SUDU">
                </label>
                <label class="add-update-song-field">Key
                    <select id="addUpdateSongKey">
                        <option value="">Auto-detect</option>
                        <option>C</option><option>C#</option><option>D</option><option>D#</option>
                        <option>E</option><option>F</option><option>F#</option><option>G</option>
                        <option>G#</option><option>A</option><option>A#</option><option>B</option>
                    </select>
                </label>
                <label class="add-update-song-field">Language
                    <select id="addUpdateSongLanguage"><option>Nepali</option><option>Hindi</option><option>English</option></select>
                </label>
                <label class="add-update-song-field add-update-song-field-wide">Song text
                    <textarea id="addUpdateSongText" rows="12" placeholder="Paste chord lines and lyrics here" required></textarea>
                </label>
                <div class="add-update-song-actions add-update-song-field-wide">
                    ${isEditing ? '<button class="btn" type="button" onclick="cancelSongEdit()">Cancel editing</button>' : ''}
                    <button class="btn btn-primary" id="previewAddUpdateSongBtn" type="submit" disabled>Preview song</button>
                    <button class="btn" id="saveAddUpdateSongBtn" type="button" onclick="saveAddUpdateSong()" disabled>Download and open song</button>
                    <button class="btn" id="submitAddUpdateSongBtn" type="button" onclick="submitAddUpdateSongForReview()" disabled>Submit for Review</button>
                </div>
            </form>
            <p class="add-update-song-status" id="addUpdateSongStatus" role="status" aria-live="polite"></p>
            <section class="add-update-song-preview" id="addUpdateSongPreview" aria-label="Song preview" hidden>
                <h2>Preview</h2>
                <p id="addUpdateSongPreviewMeta"></p>
                <pre id="addUpdateSongPreviewText"></pre>
            </section>
        </section>
    </div>`;
}
