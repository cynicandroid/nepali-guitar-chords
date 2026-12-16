const G_CHORD_MIDI = [43, 47, 50, 55, 59, 67];
const SCHEDULER_INTERVAL_MS = 25;
const SCHEDULE_AHEAD_SECONDS = 0.1;
const START_DELAY_SECONDS = 0.08;
const LOOP_PAUSE_SECONDS = 2;

export function createStrummingPlayer({ getContext, getSampledGuitar, onStroke }) {
    let playing = false;
    let nextStrokeIndex = 0;
    let strokes = [];
    let schedulerId = null;
    let strokeIntervalSeconds = 60 / 90 / 2;
    let nextStrokeTime = 0;
    let lastScheduledStrokeTime = 0;
    let lastPatternStrokeTime = 0;
    let loopPausePending = false;
    let scheduleGeneration = 0;
    const highlightTimers = new Set();
    let webAudioFontPlayer = null;
    let webAudioFontReady = false;

    function prepareGuitar(context) {
        const guitar = getSampledGuitar();
        if (!guitar?.instrument || !guitar?.Player) return guitar;
        webAudioFontPlayer ||= new guitar.Player();
        if (!webAudioFontReady) {
            webAudioFontPlayer.loader.decodeAfterLoading(context, guitar.instrumentName);
            webAudioFontReady = true;
        }
        return guitar;
    }

    function playStrokeTone(stroke, when, context) {
        if (!stroke || stroke.trim() === '' || !context) return;
        if (context.state === 'suspended') context.resume().catch(() => {});

        const guitar = prepareGuitar(context);
        if (guitar?.instrument && guitar?.Player) {
            if (stroke === 'D') webAudioFontPlayer.queueStrumDown(context, context.destination, guitar.instrument, when, G_CHORD_MIDI, 1.2, 0.7);
            else if (stroke === 'U') webAudioFontPlayer.queueStrumUp(context, context.destination, guitar.instrument, when, G_CHORD_MIDI, 1.2, 0.7);
            else if (stroke === 'S' || stroke === 'C') webAudioFontPlayer.queueSnap(context, context.destination, guitar.instrument, when, G_CHORD_MIDI, 0.35, 0.6);
            else if (stroke === 'M' || stroke === 'X') webAudioFontPlayer.queueStrumDown(context, context.destination, guitar.instrument, when, G_CHORD_MIDI, 0.12, 0.3);
            return;
        }

        const muted = 'MXSC'.includes(stroke);
        const direction = stroke === 'U' ? -1 : 1;
        [82.41, 110, 146.83, 196, 246.94, 329.63].forEach((frequency, index) => {
            const start = when + (direction > 0 ? index : 5 - index) * 0.012;
            const duration = muted ? 0.12 : 1.15 - index * 0.06;
            const filter = context.createBiquadFilter();
            const gain = context.createGain();
            filter.type = 'lowpass';
            filter.frequency.setValueAtTime(muted ? 900 : 4200, start);
            filter.frequency.exponentialRampToValueAtTime(900, start + duration);
            gain.gain.setValueAtTime(0.0001, start);
            gain.gain.exponentialRampToValueAtTime(muted ? 0.018 : 0.045, start + 0.006);
            gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
            filter.connect(gain).connect(context.destination);
            [1, 2, 3].forEach((partial, partialIndex) => {
                const oscillator = context.createOscillator();
                const partialGain = context.createGain();
                oscillator.type = partialIndex === 0 ? 'triangle' : 'sine';
                oscillator.frequency.value = frequency * partial;
                partialGain.gain.value = partial === 1 ? 1 : 0.25 / partial;
                oscillator.connect(partialGain).connect(filter);
                oscillator.start(start);
                oscillator.stop(start + duration + 0.02);
            });
        });
    }

    function scheduleHighlight(index, when, context, generation) {
        const delay = Math.max(0, (when - context.currentTime) * 1000);
        const timer = setTimeout(() => {
            highlightTimers.delete(timer);
            if (!playing || generation !== scheduleGeneration) return;
            onStroke(index);
        }, delay);
        highlightTimers.add(timer);
    }

    function scheduleAhead() {
        if (!playing || !strokes.length) return;
        const context = getContext();
        if (!context) return;

        if (nextStrokeTime < context.currentTime - SCHEDULE_AHEAD_SECONDS) {
            // Recover cleanly if the browser throttled the scheduler in the background.
            nextStrokeIndex = 0;
            nextStrokeTime = context.currentTime + START_DELAY_SECONDS;
        }

        const scheduleThrough = context.currentTime + SCHEDULE_AHEAD_SECONDS;
        while (playing && nextStrokeTime <= scheduleThrough) {
            const index = nextStrokeIndex;
            const when = nextStrokeTime;
            const generation = scheduleGeneration;
            playStrokeTone(strokes[index], when, context);
            scheduleHighlight(index, when, context, generation);
            lastScheduledStrokeTime = when;
            loopPausePending = false;

            if (index === strokes.length - 1) {
                nextStrokeIndex = 0;
                lastPatternStrokeTime = when;
                loopPausePending = true;
                nextStrokeTime = when + strokeIntervalSeconds + LOOP_PAUSE_SECONDS;
            } else {
                nextStrokeIndex += 1;
                nextStrokeTime = when + strokeIntervalSeconds;
            }
        }
    }

    function start(pattern, bpm) {
        stop();
        strokes = pattern;
        if (!strokes.length) return false;

        const context = getContext();
        if (!context) return false;
        if (context.state === 'suspended') context.resume().catch(() => {});
        prepareGuitar(context);

        strokeIntervalSeconds = 60 / (Number(bpm) || 90) / 2;
        nextStrokeIndex = 0;
        loopPausePending = false;
        nextStrokeTime = context.currentTime + START_DELAY_SECONDS;
        lastScheduledStrokeTime = nextStrokeTime;
        playing = true;
        scheduleAhead();
        schedulerId = setInterval(scheduleAhead, SCHEDULER_INTERVAL_MS);
        return true;
    }

    function restart(bpm) {
        if (!playing) return;
        const context = getContext();
        if (!context) return;
        strokeIntervalSeconds = 60 / (Number(bpm) || 90) / 2;
        nextStrokeTime = loopPausePending
            ? Math.max(context.currentTime + 0.02, lastPatternStrokeTime + strokeIntervalSeconds + LOOP_PAUSE_SECONDS)
            : Math.max(context.currentTime + 0.02, lastScheduledStrokeTime + strokeIntervalSeconds);
    }

    function stop() {
        playing = false;
        scheduleGeneration += 1;
        clearInterval(schedulerId);
        schedulerId = null;
        highlightTimers.forEach(clearTimeout);
        highlightTimers.clear();
    }

    return { start, restart, stop, get isPlaying() { return playing; } };
}
