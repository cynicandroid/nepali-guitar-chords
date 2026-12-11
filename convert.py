import os
import re
import json
import glob
import zipfile
import xml.etree.ElementTree as ET

namespaces = {'w': 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}

CHORD_REGEX = re.compile(
    r'^[A-G][#b]?(?:m|min|maj|dim|aug|sus|add|m7|maj7|7|9|11|13|add9|sus2|sus4|2|4|5|6)*(?:/[A-G][#b]?)?$'
)

KEY_CHORD_REGEX = re.compile(r'^([A-G](?:#|b)?)(m|min|maj|dim|aug|sus|add|m7|maj7|7|9|11|13|add9|sus2|sus4|2|4|5|6)*(?:/[A-G](?:#|b)?)?$')
NOTE_FLATS = {'Db': 'C#', 'Eb': 'D#', 'Gb': 'F#', 'Ab': 'G#', 'Bb': 'A#'}

def infer_language(singer, genre):
    genre_text = str(genre or '')
    if str(singer or '').strip().casefold() == 'kishore kumar':
        return 'Hindi'
    if re.search(r'\bhindi\b', genre_text, re.IGNORECASE):
        return 'Hindi'
    if re.search(r'\benglish\b', genre_text, re.IGNORECASE):
        return 'English'
    return 'Nepali'

def genre_for_display(singer, genre):
    genre_text = str(genre or '')
    if infer_language(singer, genre_text) != 'Hindi':
        return genre_text
    genre_text = re.sub(r'\bhindi\b', '', genre_text, flags=re.IGNORECASE)
    genre_text = re.sub(r'\s*,\s*', ', ', genre_text)
    genre_text = re.sub(r',\s*,+', ',', genre_text)
    return genre_text.strip(' ,')

def trim_song_edges(lines):
    lines = list(lines)
    while lines and not lines[0].strip():
        lines.pop(0)
    while lines and not lines[-1].strip():
        lines.pop()
    return lines

def infer_key(body_lines):
    counts = {}
    qualities = {}
    order = []
    for line in body_lines:
        if not is_chord_line(line):
            continue
        for token in line.split():
            token = token.strip('[]()r,[]xX1234567890-|:—')
            match = KEY_CHORD_REGEX.match(token)
            if not match:
                continue
            root = NOTE_FLATS.get(match.group(1), match.group(1))
            counts[root] = counts.get(root, 0) + 1
            qualities.setdefault(root, []).append(match.group(2) or '')
            if root not in order:
                order.append(root)
    if not counts:
        return 'N/A'
    tonic = max(counts, key=lambda root: (counts[root], -order.index(root)))
    minor_count = sum(q.startswith(('m', 'min')) for q in qualities[tonic])
    return tonic + ('m' if minor_count > len(qualities[tonic]) / 2 else '')

def is_chord_line(line):
    if not line.strip():
        return False
    words = line.split()
    chord_count = 0
    non_empty_words = 0
    for word in words:
        clean_word = word.strip('[]()r,[]xX1234567890-|:—')
        if not clean_word:
            continue
        non_empty_words += 1
        if CHORD_REGEX.match(clean_word):
            chord_count += 1
            
    if non_empty_words == 0:
        return False
    return (chord_count / non_empty_words) >= 0.7

def parse_docx(filepath):
    try:
        with zipfile.ZipFile(filepath) as docx:
            xml_content = docx.read('word/document.xml')
            root = ET.fromstring(xml_content)
            paragraphs = root.findall('.//w:p', namespaces)
            
            lines = []
            for p in paragraphs:
                # Copy paragraph content literally. Joining only w:t nodes
                # loses Word tabs; expanding them or normalizing whitespace
                # changes the source layout. Markdown code blocks preserve
                # both tabs and spaces.
                text_parts = []
                for node in p.iter():
                    if node.tag == f"{{{namespaces['w']}}}t":
                        value = node.text or ''
                        text_parts.append(value)
                    elif node.tag == f"{{{namespaces['w']}}}tab":
                        text_parts.append('\t')
                    elif node.tag == f"{{{namespaces['w']}}}br":
                        text_parts.append('\n')
                text = ''.join(text_parts)
                lines.append(text)
                
            metadata = {'capo': 'None', 'genre': 'N/A', 'strumming': 'N/A'}
            body_start_idx = 0
            
            for i, line in enumerate(lines[:6]):
                clean = line.strip()
                if not clean:
                    continue
                
                capo_match = re.match(r'^(?:Capo\s*:\s*|No\s+Capo\s*:?)\s*(.*)$', clean, re.IGNORECASE)
                genre_match = re.match(r'^Genre\s*:\s*(.*)$', clean, re.IGNORECASE)
                strumming_match = re.match(r'^Strumming\s*:\s*(.*)$', clean, re.IGNORECASE)
                
                if capo_match:
                    metadata['capo'] = capo_match.group(1).strip() or 'None'
                    body_start_idx = i + 1
                elif genre_match:
                    metadata['genre'] = genre_match.group(1).strip()
                    body_start_idx = i + 1
                elif strumming_match:
                    metadata['strumming'] = strumming_match.group(1).strip()
                    body_start_idx = i + 1
                else:
                    break
                    
            body_lines = trim_song_edges(lines[body_start_idx:])
                
            return metadata, body_lines
    except Exception as e:
        print(f"Error parsing {filepath}: {e}")
        return None, []

def main():
    os.makedirs('songs', exist_ok=True)

    # Singer credits are curated separately from the DOCX charts. Keep them
    # across conversions without requiring changes to the source documents.
    try:
        with open('singers.json', encoding='utf-8') as f:
            singer_credits = json.load(f)
    except FileNotFoundError:
        singer_credits = {}
    
    # Find all .docx files in Guitar Tabs/
    docx_files = sorted(glob.glob('Guitar Tabs/*.docx'))
    songs = []
    
    for filepath in docx_files:
        basename = os.path.basename(filepath)
        if basename.startswith(('_', '~$')):
            continue  # Skip utility files
            
        title = basename[:-5].strip()
        metadata, body_lines = parse_docx(filepath)
        if metadata is None:
            continue
        metadata['key'] = infer_key(body_lines)
            
        # Clean title for filename (replace spaces with underscores and remove special characters)
        safe_title = re.sub(r'[^a-zA-Z0-9_\-]', '', title.replace(' ', '_'))
        filename = f"{safe_title}.md"
        
        songs.append({
            'title': title,
            'filename': filename,
            'metadata': metadata,
            'body_lines': body_lines,
            'filepath': filepath
        })
        
    print(f"Found and parsed {len(songs)} songs.")
    
    # Sort songs alphabetically by title
    songs.sort(key=lambda x: x['title'].lower())
    
    # Generate songs.json (without file-specific metadata to keep it small)
    json_songs = []
    for s in songs:
        lines_data = []
        for line in s['body_lines']:
            line_data = {'text': line}
            if is_chord_line(line):
                line_data['is_chord'] = True
            lines_data.append(line_data)
        singer = singer_credits.get(s['filename'], 'None')
        json_songs.append({
            'title': s['title'],
            'filename': s['filename'],
            'capo': s['metadata']['capo'],
            'genre': genre_for_display(singer, s['metadata']['genre']),
            'strumming': s['metadata']['strumming'],
            'key': s['metadata']['key'],
            'singer': singer,
            'language': infer_language(singer, s['metadata']['genre']),
            'lines': lines_data
        })
        
    with open('songs.json', 'w', encoding='utf-8') as f:
        json.dump(json_songs, f, indent=2, ensure_ascii=False)
    print("Generated songs.json")
    
    # Generate individual markdown files in songs/
    for i, s in enumerate(songs):
        md_content = []
        md_content.append(f"# {s['title']}\n")
        
        # Metadata
        md_content.append(f"**Capo:** {s['metadata']['capo']}  ")
        singer = singer_credits.get(s['filename'], 'None')
        md_content.append(f"**Singer:** {singer}<br>")
        md_content.append(f"**Language:** {infer_language(singer, s['metadata']['genre'])}<br>")
        md_content.append(f"**Key:** {s['metadata']['key']}<br>")
        md_content.append(f"**Genre:** {genre_for_display(singer, s['metadata']['genre'])}")
        md_content.append(f"**Strumming:** {s['metadata']['strumming']}  \n")
        md_content.append("---\n")
        
        # Song text body (rendered inside markdown code block to preserve exact character spacing)
        md_content.append("```text")
        for line in s['body_lines']:
            md_content.append(line)
        md_content.append("```\n")
        
        with open(os.path.join('songs', s['filename']), 'w', encoding='utf-8') as f:
            f.write('\n'.join(md_content))
            
    print(f"Generated {len(songs)} markdown files in songs/")
    
    # Generate main README.md
    readme_content = []
    readme_content.append("# 🎶 Nepali Guitar Chords & Tabs Collection 🎸\n")
    readme_content.append("[License: GNU GPL v3 or later](LICENSE.md) · [Full license text](LICENSE)\n")
    readme_content.append(f"Welcome to the **Nepali Guitar Chords & Tabs Collection**! This project includes {len(songs)} Nepali, Hindi, and English song charts, a searchable browser songbook, and practice tools for guitar and tabla.\n")
    
    readme_content.append("## 🌟 Features\n")
    readme_content.append("- **Search and navigation:** Browse alphabetically or search by song, genre, and capo. Song charts include capo, likely key, genre, strumming pattern, and lyrics/chords.")
    readme_content.append("- **Practice tools:** Transpose chords, use adjustable auto-scroll and metronome, and play drum, tabla, and strumming-pattern accompaniments.")
    readme_content.append("- **Favorites and history:** Save favorite songs, see play counts, and revisit recently opened songs.")
    readme_content.append("- **Performance support:** Use the Circle of Fifths key reference, fullscreen, screen-awake mode, themes, and adjustable text size where supported.")
    readme_content.append("- **Installable and offline capable:** The progressive web app caches the app and practice audio and offers an update prompt when a new version is ready.\n")
    
    readme_content.append("## 🖥️ Interactive Web Companion (GitHub Pages)\n")
    readme_content.append("The app is a static site and can be hosted on **GitHub Pages** or another static web host. Run it from a local HTTP server; opening `index.html` directly as a `file://` URL does not support JavaScript modules and data loading.\n")
    readme_content.append("Start locally with `python3 server.py` and open `http://localhost:8000`, or use `just serve`. Use HTTPS on a public host for service workers, installation, fullscreen, and Screen Wake Lock where supported.\n")
    readme_content.append("### Dependencies and Installation\n")
    readme_content.append("Required:\n")
    readme_content.append("- Python 3.9 or newer — used by `server.py` and `convert.py`")
    readme_content.append("- A modern browser such as Safari, Chrome, Firefox, or Edge\n")
    readme_content.append("Optional:\n")
    readme_content.append("- [Just](https://github.com/casey/just) — provides the short commands in `justfile`")
    readme_content.append("- Microsoft Word or Google Docs — only needed when adding or editing source `.docx` files\n")
    readme_content.append("The project has no Python packages or Node.js packages to install. The guitar audio resources are included locally under `assets/webaudiofont/`.\n")
    readme_content.append("On macOS with Homebrew:\n\n```bash\nbrew install python just\n```\n")
    readme_content.append("Verify the installation:\n\n```bash\npython3 --version\njust --version   # optional\n```\n")
    readme_content.append("If Homebrew is not installed, install Python from [python.org](https://www.python.org/downloads/) or use the Python installation already available on your Mac. Just can be installed separately using its [installation instructions](https://github.com/casey/just#installation).\n")
    readme_content.append("#### Linux\n\nOn Debian or Ubuntu:\n\n```bash\nsudo apt update\nsudo apt install python3 just\n```\n\nOn Fedora:\n\n```bash\nsudo dnf install python3\n```\n\nJust can be installed separately on distributions that do not package it. Verify with `python3 --version` and `just --version`. Start the server with:\n\n```bash\njust serve\n```\n")
    readme_content.append("#### Windows\n\nInstall Python 3 from [python.org](https://www.python.org/downloads/windows/) and enable **Add Python to PATH** during installation. In PowerShell, verify it with:\n\n```powershell\npy --version\n```\n\nInstall Just using [Scoop](https://scoop.sh/):\n\n```powershell\nscoop install just\n```\n\nOr install it using [Chocolatey](https://chocolatey.org/install):\n\n```powershell\nchoco install just\n```\n\nStart the server without Just:\n\n```powershell\npy server.py\n```\n\nOr with Just:\n\n```powershell\njust serve\n```\n")
    readme_content.append("### App updates\n")
    readme_content.append("The service worker precaches a versioned application shell and practice audio. New versions are staged and offered through an in-app prompt; choosing **Update now** activates the staged version and reloads the page. Increment `CACHE_NAME` in `sw.js` when changing precached files. The song directory (`songs.json`) refreshes from the network when available and falls back to its cached copy offline.\n")
    
    # Check if chord chart images exist in Guitar Tabs/
    readme_content.append("## 📊 Reference Charts\n")
    readme_content.append("Here are some useful visual references included in this project:\n")
    if os.path.exists('Guitar Tabs/guitar-chord-chart.png'):
        readme_content.append("- [🎸 Chord Reference Chart](Guitar%20Tabs/guitar-chord-chart.png)")
    if os.path.exists('Guitar Tabs/guitar-chords.jpg'):
        readme_content.append("- [🎼 Standard Chords Diagram](Guitar%20Tabs/guitar-chords.jpg)")
    if os.path.exists('Guitar Tabs/circle-of-fifths.webp'):
        readme_content.append("- [🔄 Circle of Fifths Diagram](Guitar%20Tabs/circle-of-fifths.webp)")
    readme_content.append("\n## Credits for third-party resources\n")
    readme_content.append("These are the non-FOSS resources currently identified in the project:\n")
    readme_content.append("- The 19 chord diagrams in `assets/chords/` are from [Life in 12 Keys’ Beginner Guitar Chords](https://lifein12keys.com/20-essential-guitar-chords-for-beginners/).")
    readme_content.append("- `Guitar Tabs/guitar-chord-chart.png` is the TrueFire “Ultimate Guitar Chord Chart” ([TrueFire chord charts](https://truefire.com/guitar-chord-charts/)).")
    readme_content.append("- `Guitar Tabs/guitar-chords.jpg` is a chart reposted with Reddit branding and an Adobe Stock watermark (asset ID 67045247). The original Reddit post and Adobe Stock listing/license have not been identified, so its attribution is incomplete.")
    readme_content.append("- The source and license for `Guitar Tabs/circle-of-fifths.webp` were not recorded and could not be verified.\n")
    readme_content.append("FOSS resources are not repeated here; their source and license notes are kept alongside the files where available. These credits identify asset sources but do not grant reuse rights.\n")
    readme_content.append("\n---\n")
    
    # Generate A-Z index header links
    letters = sorted(list(set([s['title'][0].upper() for s in songs if s['title'] and s['title'][0].isalpha()])))
    readme_content.append("## 🎵 Songs Directory\n")
    
    letter_links = " | ".join([f"[{let}](#{let.lower()})" for let in letters])
    readme_content.append(f"**Browse by letter:**  \n{letter_links}\n")
    
    current_letter = None
    for s in songs:
        first_char = s['title'][0].upper() if s['title'] else ''
        if not first_char.isalpha():
            first_char = '#'
            
        if first_char != current_letter:
            current_letter = first_char
            readme_content.append(f"\n### <a name='{current_letter.lower()}'></a>{current_letter}\n")
            
        capo_str = f" (Capo: {s['metadata']['capo']})" if s['metadata']['capo'] and s['metadata']['capo'].lower() != 'none' else ""
        readme_content.append(f"- [{s['title']}](songs/{s['filename']}){capo_str}")
        
    readme_content.append("\n---\n")
    readme_content.append("## 🛠️ Regenerating the Database\n")
    readme_content.append("If you add or update `.docx` files in the `Guitar Tabs/` directory, you can easily rebuild the markdown directory and JSON database by running:\n")
    readme_content.append("```bash\npython3 convert.py\n```\n")
    
    with open('README.md', 'w', encoding='utf-8') as f:
        f.write('\n'.join(readme_content))
    print("Generated README.md")

if __name__ == '__main__':
    main()
