export function createTablaSamplePlayer({ sampleFiles, bolSamples, bolPatterns = {}, assetPath = 'assets/tabla' }) {
    const buffers = {};
    const warnedBols = new Set();
    let loadingPromise = null;

    async function load(context) {
        if (loadingPromise) return loadingPromise;
        loadingPromise = Promise.all(sampleFiles.map(async name => {
            const response = await fetch(`${assetPath}/${name}.wav`);
            if (!response.ok) throw new Error(`Could not load tabla sample: ${name}.wav`);
            buffers[name] = await context.decodeAudioData(await response.arrayBuffer());
        })).catch(error => {
            loadingPromise = null;
            throw error;
        });
        return loadingPromise;
    }

    function playBol(bol, context, time, playbackRate = 1, volume = 1, beatDuration = 0.5) {
        const strokes = bolPatterns[bol] || [bol];
        const strokeDuration = beatDuration / strokes.length;
        strokes.forEach((stroke, strokeIndex) => {
            const samples = bolSamples[stroke];
            if (!samples) {
                if (!warnedBols.has(stroke)) {
                    console.warn(`No tabla sample mapping for bol: ${stroke}`);
                    warnedBols.add(stroke);
                }
                return;
            }
            samples.forEach((sampleName, sampleIndex) => {
                const buffer = buffers[sampleName];
                if (!buffer) return;
                const source = context.createBufferSource();
                const gain = context.createGain();
                source.buffer = buffer;
                source.playbackRate.value = playbackRate;
                gain.gain.value = (sampleIndex === 0 ? 0.85 : 0.7) * volume;
                source.connect(gain).connect(context.destination);
                source.start(time + strokeDuration * strokeIndex);
            });
        });
    }

    return { load, playBol };
}
