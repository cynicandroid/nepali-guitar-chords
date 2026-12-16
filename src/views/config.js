export function renderConfig(settings) {
    return `<div class="content-card config-card">
        <header class="config-header"><div><h1>⚙ Settings</h1><p>Choose how your songbook looks and behaves.</p></div><button class="btn btn-primary" onclick="showHome()">🏠 Home</button></header>
        <section class="config-section"><h2>Appearance</h2>
            <div class="config-setting"><span><strong>Color theme</strong><small>Choose the default light or dark appearance.</small></span><label class="theme-switch" aria-label="Use light theme"><input type="checkbox" ${settings.theme === 'light' ? 'checked' : ''} onchange="updateAppSetting('theme', this.checked ? 'light' : 'dark')"><span class="theme-switch-track"><span class="theme-switch-label-dark">Dark</span><span class="theme-switch-label-light">Light</span><span class="theme-switch-thumb"></span></span></label></div>
            <label class="config-setting"><span><strong>Default song text size</strong><small>Starting size for song lyrics and chords.</small></span><select onchange="updateAppSetting('defaultTextSize', this.value)">${[10, 11, 12, 13, 14, 15, 16, 18, 20, 22, 24].map(size => `<option value="${size}" ${settings.defaultTextSize === size ? 'selected' : ''}>${size}px</option>`).join('')}</select></label>
        </section>
        <section class="config-section"><h2>Song display</h2>
            <div class="config-setting"><span><strong>Scroll start delay</strong><small>Wait this long before auto-scroll starts or resumes.</small></span><div class="scroll-delay-control"><button class="btn" type="button" onclick="adjustScrollDelay(-1)" aria-label="Decrease scroll delay">−</button><input aria-label="Scroll start delay in seconds" type="range" min="5" max="60" step="1" value="${settings.scrollDelaySeconds}" oninput="updateAppSetting('scrollDelaySeconds', this.value)"><button class="btn" type="button" onclick="adjustScrollDelay(1)" aria-label="Increase scroll delay">+</button><output>${settings.scrollDelaySeconds}s</output></div></div>
            <label class="config-setting"><span><strong>Default scroll speed</strong><small>Starting speed for each auto-scroll session.</small></span><select onchange="updateAppSetting('defaultScrollSpeed', this.value)">${[0.1, 0.25, 0.5, 0.75, 1, 2].map(speed => `<option value="${speed}" ${settings.defaultScrollSpeed === speed ? 'selected' : ''}>${speed}×</option>`).join('')}</select></label>
            <label class="config-setting"><span><strong>Rhythm Controls Show/Hide on Songs</strong><small>Show or hide the Metronome and Drum Beat Sampler Controls panel on song pages.</small></span><input type="checkbox" ${settings.showRhythmSamplers ? 'checked' : ''} onchange="updateAppSetting('showRhythmSamplers', this.checked)"></label>
        </section>
        <section class="config-section"><h2>Editing</h2>
            <label class="config-setting"><span><strong>Let me edit songs</strong><small>Show an edit icon on song pages to open and edit the song. Changes are saved as a copy in this browser.</small></span><input type="checkbox" ${settings.allowSongEditing ? 'checked' : ''} onchange="updateAppSetting('allowSongEditing', this.checked)"></label>
        </section>
    </div>`;
}
