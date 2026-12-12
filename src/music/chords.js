export const NOTES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const NOTES_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
export const CHORD_REGEX = /\b([A-G][#b]?(?:m|min|maj|dim|aug|sus|add|m7|maj7|7|9|11|13|add9|sus2|sus4|2|4|5|6)*(?:\/[A-G][#b]?)?)(?![A-Za-z0-9#b])/g;

export function transposeChord(chordStr, semitones) {
    if (semitones === 0) return chordStr;

    if (chordStr.includes('/')) {
        const parts = chordStr.split('/');
        return transposeChord(parts[0], semitones) + '/' + transposeChord(parts[1], semitones);
    }

    const match = chordStr.match(/^([A-G][#b]?)(.*)$/);
    if (!match) return chordStr;

    const root = match[1];
    const suffix = match[2];

    let noteList = root.includes('b') ? NOTES_FLAT : NOTES_SHARP;
    let index = noteList.indexOf(root);
    if (index === -1) {
        index = NOTES_SHARP.indexOf(root);
        noteList = NOTES_SHARP;
    }
    if (index === -1) return chordStr;

    let newIndex = (index + semitones) % 12;
    if (newIndex < 0) newIndex += 12;

    return noteList[newIndex] + suffix;
}
