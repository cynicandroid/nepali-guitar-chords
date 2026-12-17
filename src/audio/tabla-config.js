export const TABLA_SAMPLE_FILES = [
    'ghe', 'ghe-2', 'ghe-3', 'ghe-4', 'ghe-5', 'ghe-6', 'ghe-7', 'ghe-8',
    'ke', 'ke-2', 'ke-3', 'na', 'na-open', 're',
    'te', 'te-2', 'te-middlefinger', 'tun', 'tun-2', 'tun-3'
];

// The reference player varies these strokes across multiple recordings.
// Cycle through the equivalent takes already included in this project.
export const TABLA_SAMPLE_ALTERNATES = {
    ghe: ['ghe', 'ghe-2', 'ghe-3', 'ghe-4', 'ghe-5', 'ghe-6', 'ghe-7', 'ghe-8'],
    ke: ['ke', 'ke-2', 'ke-3'],
    te: ['te', 'te-2'],
    tun: ['tun', 'tun-2', 'tun-3']
};

export const TABLA_BOL_SAMPLES = {
    // Reference bol pairings: Dha = Ghe + Na; Dhin = Ghe + Tin. Tin uses open Na here.
    Dha: ['ghe', 'na'], Dhin: ['ghe', 'na-open'], Dhi: ['ghe', 'te'],
    Ge: ['ghe'], Ke: ['ke'], Ka: ['ke'], Ki: ['ke'],
    Na: ['na'], Tin: ['na-open'],
    Tun: ['tun'], Tu: ['tun'], Ti: ['te'], Ta: ['te-middlefinger'], Te: ['te'],
    Re: ['re']
};

export const TABLA_BOL_PATTERNS = {
    DhaGe: ['Dha', 'Ge'],
    Tirakita: ['Ti', 'Re', 'Ki', 'Ta'],
    Kat: ['Ka', 'Ta'],
    Kit: ['Ke', 'Ta'],
    Tit: ['Ti', 'Ta'],
    Gadi: ['Ge', 'Dhi'],
    Ghen: ['Ge', 'Na']
};
