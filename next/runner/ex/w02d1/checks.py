"""Week 2 Day 1 sanity checks: runs the learner's ingest.py and grades it. The page shows the results, not this file."""
import contextlib, io, json, os, re, runpy, sys, tomllib, traceback

HOME = "/home/pyodide/lesson"
FACT = "Report water damage within 30 days of discovery."


def _where(e):
    for fr in reversed(traceback.extract_tb(e.__traceback__)):
        name = os.path.basename(fr.filename)
        if name in ("ingest.py", "ask.py"):
            return f"{name}, line {fr.lineno}"
    if isinstance(e, tomllib.TOMLDecodeError):
        return "chunking.toml"
    return ""


def _split():
    os.chdir(HOME)
    sys.modules.pop("ingest", None)
    sys.modules.pop("ask", None)
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        g = runpy.run_path("ingest.py", run_name="__main__")
    return g, out.getvalue()


def _overlap(sp):
    return getattr(sp, "overlap", getattr(sp, "_chunk_overlap", None))


def _follows_config(probe=61):
    """Change the config's overlap for a moment and see whether the splitter follows it."""
    path = os.path.join(HOME, "chunking.toml")
    orig = open(path).read()
    changed, n = re.subn(r"(?m)^(\s*chunk_overlap\s*=\s*)\S+", lambda m: m.group(1) + str(probe), orig, count=1)
    if not n:
        return False
    try:
        open(path, "w").write(changed)
        g, _ = _split()
        return _overlap(g.get("splitter")) == probe
    except Exception:
        return False
    finally:
        open(path, "w").write(orig)


def run():
    res = {"checks": [], "stdout": "", "chunks": [], "error": None, "passed": False}
    try:
        g, res["stdout"] = _split()
        with open(os.path.join(HOME, "chunking.toml"), "rb") as f:
            cfg = tomllib.load(f)["splitter"]
        chunks = g["split_handbook"]()
    except Exception as e:
        res["error"] = {"where": _where(e), "msg": f"{type(e).__name__}: {e}"}
        return json.dumps(res)
    res["chunks"] = chunks
    size, ov = cfg.get("chunk_size"), cfg.get("chunk_overlap")
    lo, hi = round(size * 0.10), round(size * 0.20)
    checks = res["checks"]

    ok = isinstance(ov, int) and lo <= ov <= hi
    checks.append({"name": "Overlap in chunking.toml is 10 to 20% of chunk_size", "ok": ok,
                   "detail": f"{ov} of {size} is {round(100 * ov / size)}%." if ok
                   else f"It's {ov} now. 10 to 20% of {size} is {lo} to {hi}."})

    got = _overlap(g.get("splitter"))
    src = open(os.path.join(HOME, "ingest.py")).read().splitlines()
    line = next((i + 1 for i, s in enumerate(src) if re.search(r"chunk_overlap\s*=", s)), None)
    ok = got == ov and _follows_config()
    checks.append({"name": "ingest.py reads the overlap from chunking.toml", "ok": ok,
                   "detail": f"The splitter got {got} from the config." if ok
                   else f"Line {line} of ingest.py still sets the overlap by hand, so the splitter ignores the config."})

    longest = max((len(c) for c in chunks), default=0)
    ok = longest <= size
    checks.append({"name": "No chunk is longer than chunk_size", "ok": ok,
                   "detail": f"The longest chunk is {longest} of {size} characters."})

    whole = [i + 1 for i, c in enumerate(chunks) if FACT in c]
    if whole:
        detail = f"It's whole in chunk {whole[0]}."
    else:
        a = [i + 1 for i, c in enumerate(chunks) if "Report water" in c]
        b = [i + 1 for i, c in enumerate(chunks) if "of discovery." in c]
        detail = (f"It starts in chunk {a[0]} and ends in chunk {b[0]}, so neither holds it whole."
                  if a and b else "The sentence isn't in any chunk whole.")
    checks.append({"name": "The 30-day water damage rule is whole in at least one chunk",
                   "ok": bool(whole), "detail": detail})
    res["passed"] = all(c["ok"] for c in checks)
    return json.dumps(res)


def ask_preview(question):
    """Which chunks the word match would send, and whether the rule arrives whole (picks the saved answer)."""
    try:
        g, _ = _split()
        chunks = g["split_handbook"]()
    except Exception as e:
        return json.dumps({"error": f"{type(e).__name__}: {e}"})
    words = lambda s: {w for w in re.findall(r"[a-z0-9]+", s.lower()) if len(w) > 3}
    q = words(question)
    idx = sorted(range(len(chunks)), key=lambda i: -len(q & words(chunks[i])))[:2]
    sent = [chunks[i] for i in idx]
    return json.dumps({"picked": [i + 1 for i in idx], "sent": sent, "whole": any(FACT in c for c in sent)})


async def ask_live(question):
    """Runs the learner's ask.py against the FDE gateway with the key held in page memory."""
    try:
        _split()
        sys.modules.pop("ask", None)
        import ask
        return json.dumps({"answer": await ask.ask(question)})
    except Exception as e:
        return json.dumps({"error": f"{type(e).__name__}: {str(e)[:240]}", "where": _where(e)})
