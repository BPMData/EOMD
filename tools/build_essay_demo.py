# tools/build_essay_demo.py: BUILD THE DEMO ESSAY. Run in Thonny (the Run button; no command-line arguments).
# The demo shows what the kit's essay engine does, with placeholder words and made-up numbers (labelled so on
# screen). Its words are language tracks (engine/essay-demo/tracks/*.json), inlined as JSON. It inlines the KIT copies (kit/, what ProofEr gets) into engine/essay-demo/dev.html, so it is built the
# way a ProofEr essay would be: one offline HTML file, nothing loaded from the internet.
#   engine/essay-demo/dev.html + essay.js + kit/*.js  ->  dist/essay-demo.html, copied to players/essay-demo.html
# Run tools/build_kit.py first after changing an engine source (this script stops if a kit copy is stale).
import os, re, json, shutil, sys

# ===================== SETTINGS =====================
PROJECT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # the repo root
DEV_PAGE = os.path.join(PROJECT_DIR, 'engine', 'essay-demo', 'dev.html')
OUT = os.path.join(PROJECT_DIR, 'dist', 'essay-demo.html')
PUBLISH = os.path.join(PROJECT_DIR, 'players', 'essay-demo.html')  # None to skip publishing
TITLE = 'Placeholder Motion Essay (EOMD kit demo)'
# ====================================================

# a dev-page script path -> the kit file inlined in its place
KIT_FOR = {
    '../src/essay/beats.js': 'essay/beats.js',
    '../src/essay/track.js': 'essay/track.js',
    '../src/audio/dsp.js': 'audio/dsp.js',
    '../src/audio/bed.js': 'audio/bed.js',
    '../src/fx/lens.js': 'fx/lens.js',
    '../src/gl/gl.js': 'gl/gl.js',
    '../src/gl/transitions.js': 'gl/transitions.js',
    '../src/gl/scenes.js': 'gl/scenes.js',
    '../src/gl/host.js': 'gl/host.js',
    '../src/gl/type.js': 'gl/type.js',
    '../src/essay/text.js': 'essay/text.js',
    '../src/essay/player.js': 'essay/player.js',
}


def main():
    sys.path.insert(0, os.path.join(PROJECT_DIR, 'tools'))
    import build_kit

    problems = build_kit.check(log=lambda m: None)
    if problems:
        print('Stopped: the kit is not up to date. Run tools/build_kit.py first:')
        for p in problems:
            print('  ' + p)
        return False
    with open(DEV_PAGE, encoding='utf-8') as f:
        html = f.read()

    def inline(m):
        src = m.group(1)
        if src in KIT_FOR:
            path = os.path.join(PROJECT_DIR, 'kit', *KIT_FOR[src].split('/'))
        else:
            path = os.path.join(os.path.dirname(DEV_PAGE), src)
        with open(path, encoding='utf-8') as f:
            code = f.read()
        return '<script>\n' + code.replace('</script', '<\\/script') + '\n</script>'

    html = re.sub(r'<script src="([^"]+)"></script>', inline, html)

    # language tracks: the JSON goes inside its tag (a single file can't fetch files next to it)
    def track(m):
        with open(os.path.join(os.path.dirname(DEV_PAGE), m.group(2)), encoding='utf-8') as f:
            data = json.load(f)
        body = json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
        return f'<script type="application/json" data-eo-track="{m.group(1)}">{body}</script>'

    html = re.sub(r'<script type="application/json" data-eo-track="([^"]+)" data-src="([^"]+)"></script>', track, html)
    html = re.sub(r'<title>.*?</title>', '<title>' + TITLE + '</title>', html)
    html = re.sub(r'<!-- Dev page.*?-->\n', '', html, flags=re.S)
    if re.search(r'(src|href)="(https?:)?//', html):
        print('Stopped: the page would load something from the internet.')
        return False
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w', encoding='utf-8', newline='\n') as f:
        f.write(html)
    print(f'Built {os.path.relpath(OUT, PROJECT_DIR)} ({len(html) // 1024} KB)')
    if PUBLISH:
        shutil.copyfile(OUT, PUBLISH)
        print(f'Published {os.path.relpath(PUBLISH, PROJECT_DIR)}')
    return True


if __name__ == '__main__':
    main()
