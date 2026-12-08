"""Sets up the page's Python once: installs LangChain from our own host, or falls back to the built-in splitter copy.
Everything comes from the runtime/ folder on our R2 host and is checked before use:
- PYODIDE_PKGS load through Pyodide, which checks each file against the sha256 in pyodide-lock.json.
- WHEELS are fetched here and refused unless their sha256 matches the pin below.
The set and the pins come from a tested install in Pyodide 314.0.8 (Dec 8 2026) and match
tools/runner-runtime/runtime.json, which tests/next-runner.test.cjs checks."""
import hashlib
import os
import sys

import micropip
import pyodide_js
from pyodide.ffi import to_js
from pyodide.http import pyfetch

LESSON, RUNNER, WHEEL_DIR = "/home/pyodide/lesson", "/home/pyodide/_runner", "/tmp/runner-wheels"
for d in (LESSON, RUNNER, WHEEL_DIR):
    os.makedirs(d, exist_ok=True)
sys.path[:0] = [LESSON, RUNNER]
REAL = False
NOTE = ""

# Pyodide's own builds of LangChain's dependencies.
PYODIDE_PKGS = ["sniffio", "typing-extensions", "distro", "anyio", "orjson", "packaging", "annotated-types", "typing-inspection", "pydantic", "charset-normalizer", "xxhash", "urllib3", "requests", "pycparser", "cffi", "pydantic-core", "zstandard", "jsonpointer", "jsonpatch", "pyyaml", "httpx"]

# Wheels from PyPI, mirrored to our host. langchain-core wants a newer certifi than Pyodide bundles, and langsmith
# pins a uuid-utils with no browser build, so every wheel goes in exactly as listed, without resolving dependencies.
WHEELS = [
    ("certifi-2026.11.20-py3-none-any.whl", "7422df25243767b9877031a2248cb14d09ddac9beee846f4cef3d5c9191d488f"),
    ("httpx2-2.18.1-py3-none-any.whl", "72412b3d2491b60287ed0d261b197e3b1b884212a2054925cc486a8f3d878372"),
    ("httpx2_jsfetch-1.0-py3-none-any.whl", "cb916b707601e69a07721aabc8f3f6659be3a6893bc1ff5c6f9e02241df2da32"),
    ("idna-3.21-py3-none-any.whl", "387ab0bbea1ee7a196ea5b24eb007bad0242cc3127fe96713939942bc9e720d7"),
    ("langchain_core-1.9.2-py3-none-any.whl", "db029a1725c307cc2f525d03329e1fccec32f347e0293d9ec5afb58b2f123717"),
    ("langchain_protocol-0.0.22-py3-none-any.whl", "d264998a507b735320c15a7b366051cbf41e21f771bea1b03a911f2c58af02e7"),
    ("langchain_text_splitters-1.2.0-py3-none-any.whl", "be4e5b288ee7cd5c20c47f540cb359732cb2c83980ce4bab34120f63d1e40f76"),
    ("langsmith-0.16.10-py3-none-any.whl", "16c659a6cb2a22d070f5b9c39c2c2b034f478e9effbbafaae47025d842a4ab6b"),
    ("requests_toolbelt-1.0.0-py2.py3-none-any.whl", "cccfdd665f0a24fcf4726e690f65639d272bb0637b9b92dfd91a5568ccf6bd06"),
    ("tenacity-9.2.1-py3-none-any.whl", "9e56f17539296baab7beabb08b92f6ee3d7be92d8be72d763360677c2ad6580e"),
    ("uuid_utils-1.3.0-cp310-abi3-pyemscripten_2026_0_wasm32.whl", "f0a9401d4f54414428ebb8249e83e9efcbc5fbff29a04fb599bad978fa57e7a7"),
    ("websockets-17.4-py3-none-any.whl", "c6bd2c9781915592b209160d0f017d4c7c82ad53075e6b0c24d2a89299e7f9e9"),
]


async def install(base):
    global REAL, NOTE
    try:
        await pyodide_js.loadPackage(to_js(PYODIDE_PKGS))
        paths = []
        for name, want in WHEELS:
            resp = await pyfetch(base + name)
            if not resp.ok:
                raise OSError(f"{name}: HTTP {resp.status}")
            data = await resp.bytes()
            if hashlib.sha256(data).hexdigest() != want:
                raise OSError(f"{name}: hash doesn't match the pin")
            path = os.path.join(WHEEL_DIR, name)
            with open(path, "wb") as f:
                f.write(data)
            paths.append("emfs:" + path)
        await micropip.install(paths, deps=False)
        import langchain_text_splitters  # noqa: F401
        REAL = True
    except Exception as e:  # host unreachable or a file changed: keep going with the built-in copy
        NOTE = f"{type(e).__name__}: {str(e)[:120]}"
        pkg = os.path.join(RUNNER, "langchain_text_splitters")
        os.makedirs(pkg, exist_ok=True)
        with open(os.path.join(RUNNER, "standin_splitter.py")) as f, open(os.path.join(pkg, "__init__.py"), "w") as g:
            g.write(f.read())
    return REAL
