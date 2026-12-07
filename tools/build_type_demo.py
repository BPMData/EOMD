# tools/build_type_demo.py: BUILD THE GPU TYPE SAMPLER. Run in Thonny (the Run button; no command-line arguments).
# The sampler shows every arrival style of the kit's GPU type (kit/gl/type.js) on a loop, with placeholder words.
# It inlines the KIT copy, so it is built the way another project would use it: one offline HTML file.
#   engine/type-demo/dev.html + kit/gl/type.js  ->  dist/type-demo.html, copied to players/type-demo.html
# Run tools/build_kit.py first after changing engine/src/gl/type.js (this script stops if the kit copy is stale).
import os, re, shutil, sys

# ===================== SETTINGS =====================
PROJECT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # the repo root
DEV_PAGE = os.path.join(PROJECT_DIR, 'engine', 'type-demo', 'dev.html')
OUT = os.path.join(PROJECT_DIR, 'dist', 'type-demo.html')
PUBLISH = os.path.join(PROJECT_DIR, 'players', 'type-demo.html')  # None to skip publishing
TITLE = 'GPU Type Sampler (EOMD kit demo)'
# ====================================================

KIT_FOR = {'../src/gl/type.js': 'gl/type.js'}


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
