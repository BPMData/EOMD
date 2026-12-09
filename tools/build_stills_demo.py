# tools/build_stills_demo.py: BUILD THE HOSTED-STILLS DEMO. Run in Thonny (the Run button; no command-line arguments).
# Builds a light HTML player (~200 KB) that loads its JPGs via relative URLs (../media/stills-demo/) or ?mediaBase=
# rather than base64-inlining megabytes of raster images.
#   engine/stills-demo/dev.html + essay.js + kit/*.js  ->  dist/stills-demo.html, copied to players/stills-demo.html
# Run tools/build_kit.py first after changing an engine source (this script stops if a kit copy is stale).
import os, re, json, shutil, sys

# ===================== SETTINGS =====================
PROJECT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # the repo root
DEV_PAGE = os.path.join(PROJECT_DIR, 'engine', 'stills-demo', 'dev.html')
OUT = os.path.join(PROJECT_DIR, 'dist', 'stills-demo.html')
PUBLISH = os.path.join(PROJECT_DIR, 'players', 'stills-demo.html')  # None to skip publishing
TITLE = 'Hosted Stills Demo (EOMD kit demo)'
# ====================================================

KIT_FOR = {
    '../src/essay/beats.js': 'essay/beats.js',
    '../src/essay/track.js': 'essay/track.js',
    '../src/audio/dsp.js': 'audio/dsp.js',
    '../src/audio/bed.js': 'audio/bed.js',
    '../src/fx/lens.js': 'fx/lens.js',
    '../src/gl/gl.js': 'gl/gl.js',
    '../src/gl/transitions.js': 'gl/transitions.js',
    '../src/gl/stills.js': 'gl/stills.js',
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

    def track(m):
        with open(os.path.join(os.path.dirname(DEV_PAGE), m.group(2)), encoding='utf-8') as f:
            data = json.load(f)
        body = json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
        return f'<script type="application/json" data-eo-track="{m.group(1)}">{body}</script>'

    html = re.sub(r'<script type="application/json" data-eo-track="([^"]+)" data-src="([^"]+)"></script>', track, html)
    # Published player sits in players/, so its mediaBase is ../media/stills-demo/ (from essay.js)
    html = html.replace("mediaBase: '../../media/stills-demo/'", "mediaBase: '../media/stills-demo/'")
    html = re.sub(r'<title>.*?</title>', '<title>' + TITLE + '</title>', html)
    html = re.sub(r'<!-- Dev page.*?-->\n', '', html, flags=re.S)
    if 'data:image/' in html:
        print('Stopped: stills demo must not inline base64 raster images.')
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
