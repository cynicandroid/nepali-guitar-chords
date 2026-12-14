export const singerIcon = '<svg class="singer-icon" viewBox="0 0 24 24" aria-hidden="true"><g transform="rotate(45 12 12)"><path d="M7 7a5 5 0 0 1 10 0v5a5 5 0 0 1-10 0V7ZM9 15h6v7H9z"/><path class="mic-grille" d="M8.5 8.5h7m-7 2.5h7m-7 2.5h7"/></g></svg>';

function songLetter(song) {
    const first = song.title?.[0]?.toUpperCase() || '#';
    return /^[A-Z]$/.test(first) ? first : '#';
}

function lettersFor(songs) {
    return Array.from(new Set(songs.map(songLetter))).sort((a, b) => a === '#' ? 1 : b === '#' ? -1 : a.localeCompare(b));
}

function songCard(song, index, letter, escapeHtml, timesPlayed = null, compact = false, sequence = null, showGenre = false) {
    const capo = String(song.capo || '').trim();
    const capoText = capo && !/^(?:none|no\s*capo|n\/a)\b/i.test(capo) ? `Capo: ${capo}` : '';
    const capoIcon = '👆';
    const genre = String(song.genre || '').trim();
    const genreText = genre && !['none', 'n/a'].includes(genre.toLowerCase()) ? genre : '';
    const singer = String(song.singer || '').trim();
    const singerText = singer && !['unknown', 'none', 'n/a'].includes(singer.toLowerCase()) ? singer : '';
    const songMeta = [
        capoText ? `${capoIcon} ${escapeHtml(capoText)}` : '',
        genreText ? `🎵 ${escapeHtml(genreText)}` : '',
        singerText ? `${singerIcon} ${escapeHtml(singerText)}` : ''
    ]
        .filter(Boolean).map(item => `<span>${item}</span>`).join('<span class="directory-song-meta-divider">·</span>');
    return `<div class="directory-song-card${compact ? ' recent-song-card' : ''}${showGenre ? ' song-directory-card' : ''}" onclick="selectSong(${index}, '${letter}')">
        ${sequence !== null ? `<div class="recent-song-sequence">${sequence}.</div>` : ''}
        <div class="directory-song-title">${escapeHtml(song.title)}</div>
        ${!compact && showGenre ? `<div class="directory-song-meta">${songMeta}</div>` : ''}
        ${!compact && !showGenre && capoText ? `<div class="directory-song-capo">${capoIcon} ${escapeHtml(capoText)}</div>` : ''}
        ${timesPlayed !== null ? `<div class="directory-song-play-count">▶ Times played: ${timesPlayed}</div>` : ''}
    </div>`;
}

export function renderDirectory({ songs, listedSongs = songs, escapeHtml, title, description, searchable = false }) {
    const letters = lettersFor(listedSongs);
    const sections = letters.map(letter => {
        const cards = listedSongs.filter(song => songLetter(song) === letter)
            .map(song => songCard(song, songs.indexOf(song), letter, escapeHtml, null, false, null, true)).join('');
        return `<div class="directory-section" id="${searchable ? 'mobile-search-' : ''}letter-${letter}">
            <div class="directory-letter">${letter}</div><div class="directory-songs-grid">${cards}</div></div>`;
    }).join('');
    const sectionPrefix = searchable ? 'mobile-search-' : '';
    const letterLinks = letters.map(letter => `<a href="#${sectionPrefix}letter-${letter}" class="alphabet-btn">${letter}</a>`).join('');
    const navigation = `<div class="alphabet-nav">${letterLinks}</div>
        <nav class="alphabet-nav alphabet-nav-overlay" aria-label="Jump to song letter">${letterLinks}</nav>`;
    return `<div class="content-card" style="max-width: 1000px;">
        <div class="home-hero"><h2>${title}</h2><p>${description}</p></div>
        ${navigation}<div class="directory-container">${sections || '<p class="favorites-empty">No matching songs found.</p>'}</div>
        ${searchable ? '' : '<footer class="collection-credit">Collection from Saroj Poudyal.</footer>'}
    </div>`;
}

export function updateActiveDirectoryLetter(container = document.getElementById('contentContainer')) {
    const overlay = container?.querySelector('.alphabet-nav-overlay');
    const sections = [...(container?.querySelectorAll('.directory-section[id^="letter-"], .directory-section[id^="mobile-search-letter-"]') || [])];
    if (!overlay || !sections.length) return;

    const mobilePageScroll = window.matchMedia('(max-width: 768px)').matches;
    const topEdge = mobilePageScroll ? 0 : container.getBoundingClientRect().top;
    const activeSection = [...sections].reverse().find(section => section.getBoundingClientRect().top <= topEdge + 24) || sections[0];
    const activeLetter = activeSection.id.split('-').at(-1);

    overlay.querySelectorAll('.alphabet-btn').forEach(button => {
        const active = button.textContent.trim() === activeLetter;
        button.classList.toggle('is-active', active);
        if (active) button.setAttribute('aria-current', 'location');
        else button.removeAttribute('aria-current');
    });
}

export function renderFavorites({ songs, favoriteSongs, escapeHtml, songHistory }) {
    const favorites = songs.filter((_, index) => favoriteSongs.has(index));
    const recent = songHistory.getRecent(songs);
    const cards = favorites.map(song => songCard(song, songs.indexOf(song), songLetter(song), escapeHtml, songHistory.getCount(song))).join('');
    const recentCards = recent.map((song, index) => songCard(song, songs.indexOf(song), songLetter(song), escapeHtml, songHistory.getCount(song), true, index + 1)).join('');
    return { favorites, html: `<div class="content-card favorites-card"><div class="help-header"><div><h1>☆ Favorite Songs</h1><p>${favorites.length} song${favorites.length === 1 ? '' : 's'} saved as favorites on this device.</p></div><div class="favorites-header-actions"><button class="btn btn-primary request-songs-btn" onclick="showPersonalSongPage()" title="Add your own songs">✉️ Add Your Own Songs</button><button class="btn btn-primary" onclick="showHome()" title="Return to the song list">🏠 Home</button></div></div>${cards ? `<div class="directory-songs-grid">${cards}</div>` : '<p class="favorites-empty">No favorite songs yet. Open a song and tap ☆ to add it here.</p>'}<section class="recent-songs-section"><h2>Recently Opened</h2>${recentCards ? `<div class="directory-songs-grid">${recentCards}</div>` : '<p class="favorites-empty">Open songs to build your recent list.</p>'}</section></div>` };
}
