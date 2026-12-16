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

def read_existing_song_metadata(filename):
    path = os.path.join('songs', filename)
    try:
        with open(path, encoding='utf-8') as f:
            content = f.read()
    except FileNotFoundError:
        return None, None

    singer_match = re.search(r'^\*\*Singer:\*\*\s*(.*?)\s*(?:<br>)?\s*$', content, re.MULTILINE)
    language_match = re.search(r'^\*\*Language:\*\*\s*(.*?)\s*(?:<br>)?\s*$', content, re.MULTILINE)
    singer = singer_match.group(1).strip() if singer_match else None
    language = language_match.group(1).strip() if language_match else None
    return singer, language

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
        existing_singer, existing_language = read_existing_song_metadata(filename)
        singer = existing_singer or 'None'
        language = existing_language or infer_language(singer, metadata['genre'])
        
        songs.append({
            'title': title,
            'filename': filename,
            'metadata': metadata,
            'body_lines': body_lines,
            'singer': singer,
            'language': language,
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
        singer = s['singer']
        json_songs.append({
            'title': s['title'],
            'filename': s['filename'],
            'capo': s['metadata']['capo'],
            'genre': genre_for_display(singer, s['metadata']['genre']),
            'strumming': s['metadata']['strumming'],
            'key': s['metadata']['key'],
            'singer': singer,
            'language': s['language'],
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
        singer = s['singer']
        md_content.append(f"**Singer:** {singer}<br>")
        md_content.append(f"**Language:** {s['language']}<br>")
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
    readme_content.append("# Nepali Guitar Chords & Tabs\n")
    readme_content.append("[License: GNU GPL v3 or later](LICENSE.md) · [Full license text](LICENSE)\n")
    readme_content.append("A collection of guitar chords and tabs for Nepali, Hindi, and English songs. The web app lets you search the collection and use it while you practice.\n")
    readme_content.append("## The web app\n")
    readme_content.append("Search by song title, genre, or capo, or filter by Nepali, Hindi, or English. Browse the song list alphabetically; on mobile, the letter selector stays at the side and follows the section you’re reading.\n")
    readme_content.append("Open a chart to transpose its chords. The displayed key and Circle of Fifths update with the transposition. Auto-scroll has an adjustable start delay and speed, can be paused or resumed from the scroll controls, and highlights the upcoming song lines as you play.\n")
    readme_content.append("Settings lets you choose the light or dark theme, default song text size and scroll speed, set the scroll delay, and show or hide the Metronome and Drum Beat Sampler controls on song pages. Enable ‘Let me edit songs’ to show an edit icon on song pages. Select it to open Add/Update Song with the song loaded for editing; changes are saved as a copy in this browser. Song pages also include strumming playback, favorites, and recently opened songs. The Tools page has background Tanpura and Tabla players. You can keep the screen awake, use fullscreen mode, and share a link to a song. Browser back navigation returns to the previous song or page; at the end of the app history, it asks before exiting.\n")
    readme_content.append("You can install the app on supported browsers. It keeps the app and practice audio available offline; Tanpura samples can be downloaded separately, and song-list updates require a connection. Songs added or updated through Add/Update Song can be downloaded as Markdown and saved locally in the browser.\n")
    readme_content.append("## Run it locally\n")
    readme_content.append("Install Python 3.9 or later, then run this from the project folder:\n\n```bash\npython3 server.py\n```\n\nOn Windows, use `py server.py`. Open <http://localhost:8000> in your browser. If you have [Just](https://github.com/casey/just), `just serve` starts the same server.\n")
    readme_content.append("The app needs to be served over HTTP; opening `index.html` directly won’t load its JavaScript modules or song data. For a public deployment, use HTTPS so service workers and installation can work.\n")
    readme_content.append("The service worker caches the app and practice audio. Update `CACHE_NAME` in `sw.js` when changing precached files so users can receive the new version.\n")
    
    # Check if chord chart images exist in Guitar Tabs/
    readme_content.append("## Reference charts\n")
    readme_content.append("These charts are also available in the app’s help section:\n")
    if os.path.exists('Guitar Tabs/guitar-chord-chart.png'):
        readme_content.append("- [Chord reference chart](Guitar%20Tabs/guitar-chord-chart.png)")
    if os.path.exists('Guitar Tabs/guitar-chords.jpg'):
        readme_content.append("- [Standard chords diagram](Guitar%20Tabs/guitar-chords.jpg)")
    if os.path.exists('Guitar Tabs/circle-of-fifths.webp'):
        readme_content.append("- [Circle of Fifths](Guitar%20Tabs/circle-of-fifths.webp)")
    readme_content.append("\n## Credits\n")
    readme_content.append("- The chord chart is TrueFire’s [Ultimate Guitar Chord Chart](https://truefire.com/guitar-chord-charts/).")
    readme_content.append("- The standard chords diagram has Reddit branding and an Adobe Stock watermark. Its original source and license haven’t been identified.")
    readme_content.append("- The source and license for the Circle of Fifths image weren’t recorded.\n")
    readme_content.append("\n---\n")
    
    # Generate A-Z index header links
    letters = sorted(list(set([s['title'][0].upper() for s in songs if s['title'] and s['title'][0].isalpha()])))
    readme_content.append("## Song directory\n")
    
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
    readme_content.append("## Regenerate the song data\n")
    readme_content.append("After adding or editing `.docx` charts in `Guitar Tabs/`, run:\n")
    readme_content.append("```bash\npython3 convert.py\n```\n")
    
    with open('README.md', 'w', encoding='utf-8') as f:
        f.write('\n'.join(readme_content))
    print("Generated README.md")

if __name__ == '__main__':
    main()
