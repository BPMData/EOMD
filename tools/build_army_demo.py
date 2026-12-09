# tools/build_army_demo.py: BUILD THE LETTER ARMY SAMPLER. Run in Thonny (the Run button; no command-line arguments).
# The sampler shows the kit's letter army (kit/gl/army.js, the Phantom Tollbooth crowd effect) in every formation
# from kit/gl/army-presets.js, a pink army of letters over a blue army of numbers, with placeholder words.
# It inlines the KIT copies and the font, so it is built the way another project would use it: one offline HTML file.
#   engine/army-demo/dev.html + kit/gl/type.js, kit/gl/army-presets.js, kit/gl/army.js
#   + fonts/Fraunces-SoftBlack-Latin.ttf  ->  dist/army-demo.html, copied to players/army-demo.html
# Run tools/build_kit.py first after changing engine/src/gl/army.js, army-presets.js or type.js (this script stops
# if a kit copy is stale).
import os, re, shutil, sys, base64

# ===================== SETTINGS =====================
PROJECT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # the repo root
DEV_PAGE = os.path.join(PROJECT_DIR, 'engine', 'army-demo', 'dev.html')
OUT = os.path.join(PROJECT_DIR, 'dist', 'army-demo.html')
PUBLISH = os.path.join(PROJECT_DIR, 'players', 'army-demo.html')  # None to skip publishing
TITLE = 'Letter Army Sampler (EOMD kit demo)'
# ====================================================

KIT_FOR = {
    '../src/gl/type.js': 'gl/type.js',
    '../src/gl/army-presets.js': 'gl/army-presets.js',
    '../src/gl/army.js': 'gl/army.js',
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
        path = os.path.join(PROJECT_DIR, 'kit', *KIT_FOR[m.group(1)].split('/'))
        with open(path, encoding='utf-8') as f:
            code = f.read()
        return '<script>\n' + code.replace('</script', '<\\/script') + '\n</script>'

    html = re.sub(r'<script src="([^"]+)"></script>', inline, html)

    def font(m):
        path = os.path.normpath(os.path.join(os.path.dirname(DEV_PAGE), m.group(1)))
        with open(path, 'rb') as f:
            data = base64.b64encode(f.read()).decode('ascii')
        return "url('data:font/ttf;base64," + data + "')"

    html = re.sub(r"url\('(\.\./[^']+\.ttf)'\)", font, html)
    html = re.sub(r'<title>.*?</title>', '<title>' + TITLE + '</title>', html)
    html = re.sub(r'<!-- Dev page.*?-->\n', '', html, flags=re.S)
    if re.search(r'(src|href)="(https?:)?//', html) or re.search(r"url\('(?!data:)", html):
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
