"""Stage-read log (context plan step 9). A PostToolUse hook: NEVER blocks anything.

After every Read, Grep, Glob or Bash call, if a new piece is in a design stage (the newest proj/*/brief.md whose
status line says Stage: interview, brief, concepts or storyboard), append one JSON line to proj/<name>/access.jsonl:
time, stage, mode, tool and the paths touched (for Bash, the command). tools/check_stage_reads.py reads the logs.
Only restricted reads are logged (the checker's own restricted() / bash_hits() decide), so ordinary reads such as
STATUS files, briefs or git history no longer dirty the log; if the checker can't be loaded, every read is logged.
Bash commands made only of git bookkeeping (add, commit, push, status) plus cd/echo are skipped: they read no piece
content, and logging them left the log dirty after every commit. Other git commands (show, diff, log) are logged.
Any error is swallowed: the hook must never get in the way of the session.
"""
import importlib.util, json, os, re, sys, time, glob

DESIGN = ('interview', 'brief', 'concepts', 'storyboard')


def piece_in_design(root):
    best = None
    for f in glob.glob(os.path.join(root, 'proj', '*', 'brief.md')):
        try:
            with open(f, encoding='utf-8') as fh:
                head = fh.read(1500)
        except OSError:
            continue
        m = re.search(r'Stage:\s*([a-z]+)', head)
        if not m or m.group(1) not in DESIGN:
            continue
        mode = re.search(r'Mode:\s*(efficient|full creative)\b', head)
        mt = os.path.getmtime(f)
        if best is None or mt > best[0]:
            best = (mt, os.path.basename(os.path.dirname(f)), m.group(1), mode.group(1) if mode else '')
    return best


BOOKKEEPING = re.compile(r'^(cd\b|echo\b|git\s+(add|commit|push|status)\b)')


def bookkeeping_only(cmd):
    # Drop quoted text (commit messages) first, then every segment must be bookkeeping.
    bare = re.sub(r'"(?:\\.|[^"\\])*"|\'[^\']*\'', '""', cmd)
    segments = [s.strip() for s in re.split(r'&&|\|\||;|\||\n', bare)]
    return all(not s or BOOKKEEPING.match(s) for s in segments)


def elsewhere(root, cmd):
    # A command that starts by cd-ing out of this repo (say, into a sister repo's checkout) reads no file here.
    m = re.match(r'\s*cd\s+("[^"]+"|\'[^\']+\'|\S+)', cmd)
    if not m:
        return False
    d = os.path.expanduser(m.group(1).strip('"\''))
    if not os.path.isabs(d):
        return False
    r = os.path.relpath(os.path.abspath(d), os.path.abspath(root))
    return r == '..' or r.startswith('..' + os.sep)


def rel(root, p):
    if not p:
        return p
    a = os.path.abspath(os.path.join(root, p)) if not os.path.isabs(p) else os.path.abspath(p)
    r = os.path.relpath(a, root)
    return p if r.startswith('..') else r.replace(os.sep, '/')


def load_checker(root):
    spec = importlib.util.spec_from_file_location('check_stage_reads', os.path.join(root, 'tools', 'check_stage_reads.py'))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def main():
    ev = json.load(sys.stdin)
    root = os.environ.get('CLAUDE_PROJECT_DIR') or ev.get('cwd') or os.getcwd()
    tool = ev.get('tool_name', '')
    if tool not in ('Read', 'Grep', 'Glob', 'Bash'):
        return
    if tool == 'Bash' and bookkeeping_only(str((ev.get('tool_input') or {}).get('command', ''))):
        return
    if tool == 'Bash' and elsewhere(root, str((ev.get('tool_input') or {}).get('command', ''))):
        return
    found = piece_in_design(root)
    if not found:
        return
    _, name, stage, mode = found
    ti = ev.get('tool_input') or {}
    rec = {'t': time.strftime('%Y-%m-%dT%H:%M:%S%z'), 'stage': stage, 'mode': mode, 'tool': tool}
    if tool == 'Bash':
        rec['cmd'] = str(ti.get('command', ''))[:1000]
    else:
        paths = [ti.get('file_path'), ti.get('path')]
        if tool == 'Glob':
            paths.append(ti.get('pattern'))
        if tool == 'Grep' and ti.get('glob'):
            paths.append(ti.get('glob'))
        rec['paths'] = [rel(root, p) for p in paths if p] or ['.']
    try:
        chk = load_checker(root)
        if tool == 'Bash':
            hits = chk.bash_hits(rec['cmd'], name)
        else:
            hits = [p for p in rec['paths'] if chk.restricted(p, name)]
    except Exception:
        hits = True   # checker missing or broken: log everything, as before
    if not hits:
        return
    with open(os.path.join(root, 'proj', name, 'access.jsonl'), 'a', encoding='utf-8') as fh:
        fh.write(json.dumps(rec, ensure_ascii=False) + '\n')


try:
    main()
except Exception:
    pass
sys.exit(0)
