"""Sets up the page's Python once: installs LangChain from PyPI, or falls back to the built-in splitter copy.
Pins match what was tested in Pyodide 314.0.8 (Dec 8 2026)."""
import os
import sys

import micropip

LESSON, RUNNER = "/home/pyodide/lesson", "/home/pyodide/_runner"
for d in (LESSON, RUNNER):
    os.makedirs(d, exist_ok=True)
sys.path[:0] = [LESSON, RUNNER]
REAL = False
NOTE = ""


async def install():
    global REAL, NOTE
    try:
        # Two workarounds from the Dec 8 spike: langchain-core wants a newer certifi than Pyodide bundles,
        # and langsmith pins a uuid-utils that has no browser build, so it goes in without its pins.
        await micropip.install("certifi==2026.11.20", reinstall=True)
        await micropip.install(["anyio", "distro", "httpx2", "orjson", "packaging", "pydantic", "requests-toolbelt", "requests",
                                "sniffio", "typing-extensions", "uuid-utils", "websockets", "xxhash", "zstandard"])
        await micropip.install("langsmith", deps=False)
        await micropip.install(["langchain-core==1.9.2", "langchain-text-splitters==1.2.0"])
        import langchain_text_splitters  # noqa: F401
        REAL = True
    except Exception as e:  # offline or PyPI blocked: keep going with the built-in copy
        NOTE = f"{type(e).__name__}: {str(e)[:120]}"
        pkg = os.path.join(RUNNER, "langchain_text_splitters")
        os.makedirs(pkg, exist_ok=True)
        with open(os.path.join(RUNNER, "standin_splitter.py")) as f, open(os.path.join(pkg, "__init__.py"), "w") as g:
            g.write(f.read())
    return REAL
