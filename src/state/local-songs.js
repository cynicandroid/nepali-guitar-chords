// Keep this database name stable so existing locally saved songs remain available.
const LOCAL_SONGS_DB = 'nepali-guitar-chords-personal-songs';
const LOCAL_SONGS_STORE = 'songs';

const CHORD_TOKEN = /^[A-G](?:#|b)?(?:maj|min|m|dim|aug|sus\d*|add\d*|\d+)*(?:\/[A-G](?:#|b)?)?$/i;
const INLINE_CHORD = /\[([A-G](?:#|b)?(?:maj|min|m|dim|aug|sus\d*|add\d*|\d+)*(?:\/[A-G](?:#|b)?)?)\]/g;

function openDatabase() {
    if (!('indexedDB' in window)) return Promise.reject(new Error('This browser does not support local song storage.'));

    return new Promise((resolve, reject) => {
        const request = indexedDB.open(LOCAL_SONGS_DB, 1);
        request.onupgradeneeded = () => {
            const database = request.result;
            if (!database.objectStoreNames.contains(LOCAL_SONGS_STORE)) {
                database.createObjectStore(LOCAL_SONGS_STORE, { keyPath: 'filename' });
            }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error || new Error('Could not open local song storage.'));
        request.onblocked = () => reject(new Error('Local song storage is busy in another tab.'));
    });
}

function isChordLine(line) {
    const tokens = line.trim().replace(/[|]/g, ' ').split(/\s+/).filter(Boolean);
    if (!tokens.length) return false;
    return tokens.every(token => CHORD_TOKEN.test(token.replace(/^[()[\]{},;:]+|[()[\]{},;:]+$/g, '')));
}

function splitInlineChords(line) {
    const chords = [];
    let lyrics = '';
    let chordLine = '';
    let lastIndex = 0;
    let match;

    INLINE_CHORD.lastIndex = 0;
    while ((match = INLINE_CHORD.exec(line))) {
        const lyricPart = line.slice(lastIndex, match.index);
        lyrics += lyricPart;
        if (chordLine.length < lyrics.length) chordLine = chordLine.padEnd(lyrics.length, ' ');
        chordLine += match[1];
        chords.push(match[1]);
        lastIndex = INLINE_CHORD.lastIndex;
    }

    if (!chords.length) return null;
    lyrics += line.slice(lastIndex);
    return [
        { text: chordLine.trimEnd(), is_chord: true },
        { text: lyrics.trimEnd() }
    ];
}

export function parseSongText(sourceText) {
    const rawLines = String(sourceText || '').replace(/\r\n?/g, '\n').split('\n');
    while (rawLines.length && !rawLines[0].trim()) rawLines.shift();
    while (rawLines.length && !rawLines.at(-1).trim()) rawLines.pop();

    const lines = [];
    for (const text of rawLines) {
        if (!text.trim()) {
            lines.push({ text: '' });
        } else if (isChordLine(text)) {
            lines.push({ text, is_chord: true });
        } else {
            const split = splitInlineChords(text);
            if (split) lines.push(...split);
            else lines.push({ text });
        }
    }
    return lines;
}

export function guessSongKey(lines) {
    const roots = new Map();
    for (const line of lines) {
        if (!line.is_chord) continue;
        const tokens = line.text.match(/[A-G](?:#|b)?(?:maj|min|m|dim|aug|sus\d*|add\d*|\d+)*(?:\/[A-G](?:#|b)?)?/gi) || [];
        for (const token of tokens) {
            if (!CHORD_TOKEN.test(token)) continue;
            const match = token.match(/^([A-G](?:#|b)?)(.*)$/i);
            if (!match) continue;
            const root = ({ Db: 'C#', Eb: 'D#', Gb: 'F#', Ab: 'G#', Bb: 'A#' })[match[1]] || match[1];
            const entry = roots.get(root) || { count: 0, minor: 0 };
            entry.count++;
            if (/^(?:m|min)(?!aj)/i.test(match[2])) entry.minor++;
            roots.set(root, entry);
        }
    }
    const mostUsed = [...roots.entries()].sort((left, right) => right[1].count - left[1].count)[0];
    if (!mostUsed) return '';
    const [root, quality] = mostUsed;
    return root + (quality.minor > quality.count / 2 ? 'm' : '');
}

export function createLocalSongStore() {
    let databasePromise;
    const database = () => (databasePromise ||= openDatabase());

    async function list() {
        const db = await database();
        return new Promise((resolve, reject) => {
            const request = db.transaction(LOCAL_SONGS_STORE, 'readonly')
                .objectStore(LOCAL_SONGS_STORE)
                .getAll();
            request.onsuccess = () => resolve(request.result.sort((a, b) =>
                a.createdAt - b.createdAt || a.filename.localeCompare(b.filename)
            ));
            request.onerror = () => reject(request.error || new Error('Could not load locally saved songs.'));
        });
    }

    async function save(song) {
        const db = await database();
        return new Promise((resolve, reject) => {
            const transaction = db.transaction(LOCAL_SONGS_STORE, 'readwrite');
            transaction.objectStore(LOCAL_SONGS_STORE).put(song);
            transaction.oncomplete = () => resolve(song);
            transaction.onerror = () => reject(transaction.error || new Error('Could not save this song.'));
            transaction.onabort = () => reject(transaction.error || new Error('Song saving was interrupted.'));
        });
    }

    return { list, save };
}
