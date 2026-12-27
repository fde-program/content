"""Behavioral, safety, provenance, and accessibility contracts for Week 4."""

from __future__ import annotations

import ast
import json
import re
import subprocess
import sys
import textwrap
import unittest
from datetime import date, datetime, timezone
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
W4_PAGES = sorted((ROOT / "weeks" / "w04").glob("*.html"))
W4_RESEARCH = sorted((ROOT / "docs" / "research" / "w04").glob("*.md"))
W4_CSS = ROOT / "assets" / "css" / "w4-major-refresh.css"
CODEVIEWER = ROOT / "assets" / "js" / "codeviewer.js"
EVIDENCE_DATE = date(2026, 9, 25)
VOID_TAGS = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"}
FORBIDDEN_PYTHON_NODES = (ast.Import, ast.ImportFrom, ast.While, ast.AsyncFor, ast.With, ast.AsyncWith)
FORBIDDEN_CALLS = {"open", "exec", "eval", "compile", "__import__", "input", "breakpoint"}
FORBIDDEN_ATTRIBUTES = {"environ", "getenv", "putenv", "system", "popen", "socket", "urlopen", "request", "write_text", "write_bytes"}
FORBIDDEN_CYPHER = {"CREATE", "MERGE", "SET", "DELETE", "DETACH", "REMOVE", "DROP", "LOAD", "FOREACH", "TERMINATE"}


class Element:
    def __init__(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        self.tag = tag
        self.attrs = dict(attrs)
        self.children: list[Element | str] = []

    def find_all(self, tag: str | None = None, class_name: str | None = None) -> list[Element]:
        classes = set((self.attrs.get("class") or "").split())
        matches = [self] if (tag is None or self.tag == tag) and (class_name is None or class_name in classes) else []
        for child in self.children:
            if isinstance(child, Element):
                matches.extend(child.find_all(tag, class_name))
        return matches

    def text(self) -> str:
        return "".join(child.text() if isinstance(child, Element) else child for child in self.children)


class CurriculumHTMLParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.root = Element("document", [])
        self.stack = [self.root]

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        node = Element(tag, attrs)
        self.stack[-1].children.append(node)
        if tag not in VOID_TAGS:
            self.stack.append(node)

    def handle_startendtag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        self.handle_starttag(tag, attrs)
        if tag not in VOID_TAGS:
            self.stack.pop()

    def handle_endtag(self, tag: str) -> None:
        for index in range(len(self.stack) - 1, 0, -1):
            if self.stack[index].tag == tag:
                del self.stack[index:]
                return
        raise AssertionError(f"closing tag </{tag}> has no matching open tag")

    def handle_data(self, data: str) -> None:
        self.stack[-1].children.append(data)


class ParsedPage:
    def __init__(self, path: Path) -> None:
        parser = CurriculumHTMLParser()
        parser.feed(path.read_text(encoding="utf-8"))
        parser.close()
        if len(parser.stack) != 1:
            raise AssertionError(f"unclosed tags in {path}: {[node.tag for node in parser.stack[1:]]}")
        self.path = path
        self.root = parser.root

    @property
    def embedded_javascript(self) -> str:
        return "\n".join(script.text() for script in self.root.find_all("script") if not script.attrs.get("src") and script.attrs.get("type") != "application/json")


def published_example(path: Path) -> tuple[str, str]:
    page = ParsedPage(path)
    viewer = page.root.find_all("div", "cv")[0]
    raw = page.root.find_all("pre", "cv-raw")[0]
    return raw.text(), raw.attrs.get("data-lang") or viewer.attrs.get("data-lang") or "python"


def validate_python_example(source: str) -> None:
    """Parse authored examples without executing them and reject risky capabilities."""
    tree = ast.parse(source, filename="published-popup")
    for node in ast.walk(tree):
        if isinstance(node, FORBIDDEN_PYTHON_NODES):
            raise AssertionError(f"forbidden Python structure: {type(node).__name__}")
        if isinstance(node, ast.Attribute) and node.attr.lower() in FORBIDDEN_ATTRIBUTES:
            raise AssertionError(f"forbidden Python attribute: {node.attr}")
        if isinstance(node, ast.Name) and node.id.lower() in {"os", "sys", "socket", "subprocess", "pathlib", "urllib", "requests"}:
            raise AssertionError(f"forbidden Python capability name: {node.id}")
        if isinstance(node, ast.Call):
            if isinstance(node.func, ast.Name) and node.func.id in FORBIDDEN_CALLS:
                raise AssertionError(f"forbidden Python call: {node.func.id}")
            if isinstance(node.func, ast.Attribute) and node.func.attr.lower() in FORBIDDEN_ATTRIBUTES:
                raise AssertionError(f"forbidden Python call: {node.func.attr}")


# Dec 22: Week 4 moved to the approved draft (Bramblewick Press, LangGraph and Deep Agents), as Week 3 did in content
# PR 242. Each day still ships one inert, read-only code popup, now the day's own LangChain 1.x code (imports included),
# so the popups are checked as Week 3's are (tests/test_curriculum_currency.py): synthetic, compiles, no direct API or
# network or credential paths. validate_python_example stays for the safety mutations below. The old Day 4 Cypher
# query is kept here as the Cypher validator's fixture; no Week 4 page ships Cypher now (Neo4j is Week 5).
FORBIDDEN_POPUP_PATHS = re.compile(
    r"boto3|\.converse\s*\(|openai|requests\.|urllib|os\.environ|AWS_(?:SECRET|ACCESS|BEARER)|import anthropic|from anthropic",
    re.IGNORECASE,
)
CYPHER_FIXTURE = """// Synthetic parameters: $query_embedding and $tenant_id.
// Index invariant: tenantId is configured as a filterable property.
// Read-only clauses only: no procedure, mutation, driver, or global top-k.
CYPHER 25
MATCH (incident:Incident)
  SEARCH incident IN (
    VECTOR INDEX synthetic_incident_embeddings
    FOR $query_embedding
    WHERE incident.tenantId = $tenant_id
    LIMIT 3
  ) SCORE AS score
MATCH (incident)-[:AFFECTED]->(system:System {tenantId: $tenant_id})
MATCH (team:Team {tenantId: $tenant_id})-[:OWNS]->(system)
WHERE system.tenantId = incident.tenantId
  AND team.tenantId = incident.tenantId
RETURN
  incident.id AS incidentId,
  score,
  collect(DISTINCT system.name) AS affectedSystems,
  collect(DISTINCT team.name) AS owningTeams
ORDER BY score DESC"""


def validate_published_popup(source: str) -> None:
    if "Synthetic" not in source:
        raise AssertionError("the popup does not say its data is synthetic")
    if FORBIDDEN_POPUP_PATHS.search(source):
        raise AssertionError(f"forbidden path in a popup: {FORBIDDEN_POPUP_PATHS.search(source).group(0)}")
    compile(source, "published-popup", "exec")
    if "ChatAnthropic" in source and "langchain_anthropic" not in source:
        raise AssertionError("a model comes from LangChain's ChatAnthropic")


def isolated_python(source: str, *, optimized: bool = False, timeout: float = 3.0) -> subprocess.CompletedProcess[str]:
    """Execute already-validated fixture code with explicit builtins/env and resource caps."""
    runner = textwrap.dedent(
        """
        import resource
        import sys

        resource.setrlimit(resource.RLIMIT_CPU, (1, 1))
        resource.setrlimit(resource.RLIMIT_FSIZE, (1024 * 1024, 1024 * 1024))
        source = sys.stdin.read()
        safe_builtins = {"len": len, "list": list, "print": print, "ValueError": ValueError}
        exec(compile(source, "published-popup", "exec"), {"__builtins__": safe_builtins})
        """
    )
    command = [sys.executable, "-I"]
    if optimized:
        command.append("-O")
    command.extend(["-c", runner])
    return subprocess.run(
        command,
        input=source,
        text=True,
        capture_output=True,
        timeout=timeout,
        env={"PYTHONHASHSEED": "0", "PYTHONIOENCODING": "utf-8"},
    )


def cypher_tokens(source: str) -> list[str]:
    without_comments = re.sub(r"/\*.*?\*/|//[^\n]*", " ", source, flags=re.DOTALL)
    without_strings = re.sub(r"'(?:''|[^'])*'|\"(?:\\.|[^\"\\])*\"|`(?:``|[^`])*`", " STRING ", without_comments)
    return re.findall(r"\$?[A-Za-z_][A-Za-z0-9_]*|\d+(?:\.\d+)?|[(){}.,:=]", without_strings)


def validate_tenant_safe_cypher(source: str) -> None:
    tokens = cypher_tokens(source)
    upper = [token.upper() for token in tokens]
    forbidden = FORBIDDEN_CYPHER.intersection(upper)
    if forbidden:
        raise AssertionError(f"forbidden Cypher token(s): {sorted(forbidden)}")
    if "CALL" in upper:
        call_at = upper.index("CALL")
        procedure = ".".join(upper[call_at + 1: call_at + 8])
        raise AssertionError(f"procedure calls are not allowed in this static query: {procedure}")
    required = {"CYPHER", "MATCH", "SEARCH", "VECTOR", "INDEX", "FOR", "WHERE", "LIMIT", "SCORE", "RETURN", "ORDER", "BY"}
    missing = required.difference(upper)
    if missing:
        raise AssertionError(f"missing Cypher structure: {sorted(missing)}")

    search_at = upper.index("SEARCH")
    try:
        open_at = upper.index("(", search_at)
    except ValueError as error:
        raise AssertionError("SEARCH must contain an index-search body") from error
    depth = 0
    close_at = None
    for index in range(open_at, len(upper)):
        if upper[index] == "(":
            depth += 1
        elif upper[index] == ")":
            depth -= 1
            if depth == 0:
                close_at = index
                break
    if close_at is None:
        raise AssertionError("SEARCH body is unbalanced")
    search_body = upper[open_at:close_at]
    if "WHERE" not in search_body or "TENANTID" not in search_body or "$TENANT_ID" not in search_body:
        raise AssertionError("tenantId must be filtered inside SEARCH before LIMIT")
    if search_body.index("WHERE") > search_body.index("LIMIT"):
        raise AssertionError("the in-search tenant filter must precede LIMIT")

    compact = re.sub(r"\s+", "", re.sub(r"//[^\n]*", "", source))
    if not re.search(r"\(system:System\{tenantId:\$tenant_id\}\)", compact, re.IGNORECASE):
        raise AssertionError("System traversal is not tenant-scoped")
    if not re.search(r"\(team:Team\{tenantId:\$tenant_id\}\)", compact, re.IGNORECASE):
        raise AssertionError("Team traversal is not tenant-scoped")


def parse_css_rules(source: str) -> list[tuple[tuple[str, ...], tuple[str, ...], dict[str, str]]]:
    """Parse stylesheet text into (at-rule context, selectors, declarations) tuples."""
    source = re.sub(r"/\*.*?\*/", "", source, flags=re.DOTALL)
    rules: list[tuple[tuple[str, ...], tuple[str, ...], dict[str, str]]] = []
    context: list[str] = []
    prelude = ""
    index = 0
    while index < len(source):
        char = source[index]
        if char == "{":
            header = " ".join(prelude.split())
            prelude = ""
            if header.startswith("@"):
                context.append(header)
                index += 1
                continue
            close = source.index("}", index)
            declarations: dict[str, str] = {}
            for declaration in source[index + 1:close].split(";"):
                if ":" in declaration:
                    name, value = declaration.split(":", 1)
                    declarations[name.strip()] = " ".join(value.split())
            selectors = tuple(" ".join(part.split()) for part in header.split(","))
            rules.append((tuple(context), selectors, declarations))
            index = close + 1
            continue
        if char == "}":
            if not context:
                raise AssertionError("unbalanced CSS block")
            context.pop()
            prelude = ""
        else:
            prelude += char
        index += 1
    if context:
        raise AssertionError(f"unclosed CSS at-rule(s): {context}")
    return rules


def declarations_for(rules, selector: str, context: tuple[str, ...] = ()) -> dict[str, str]:
    merged: dict[str, str] = {}
    for rule_context, selectors, declarations in rules:
        if rule_context == context and selector in selectors:
            merged.update(declarations)
    return merged


def pixel_value(value: str) -> int:
    match = re.fullmatch(r"(\d+)px", value)
    if not match:
        raise AssertionError(f"expected a pixel length, got {value!r}")
    return int(match.group(1))


def code_button_pairs(w4_css: str, shared_css: str) -> list[tuple[str, str, str]]:
    """The code button's text and background, light and dark, from the shipped rules."""
    w4_rules = parse_css_rules(w4_css)
    light = declarations_for(w4_rules, ".code-cta")
    dark = declarations_for(w4_rules, 'html[data-theme="dark"] .code-cta')
    return [
        ("light .code-cta on --surface", light["color"], declarations_for(parse_css_rules(shared_css), ":root")["--surface"]),
        ("dark .code-cta", dark["color"], dark["background"]),
    ]


def channel(value: int) -> float:
    component = value / 255
    return component / 12.92 if component <= 0.04045 else ((component + 0.055) / 1.055) ** 2.4


def contrast(foreground: str, background: str) -> float:
    def luminance(color: str) -> float:
        raw = color.lstrip("#")
        red, green, blue = (int(raw[index:index + 2], 16) for index in (0, 2, 4))
        return 0.2126 * channel(red) + 0.7152 * channel(green) + 0.0722 * channel(blue)

    first, second = sorted((luminance(foreground), luminance(background)), reverse=True)
    return (first + 0.05) / (second + 0.05)


def validate_contrast_palette(pairs: list[tuple[str, str, str]]) -> None:
    for label, foreground, background in pairs:
        if contrast(foreground, background) < 4.5:
            raise AssertionError(f"contrast below 4.5:1 for {label}: {foreground} on {background}")


def validate_responsive_motion_css(source: str) -> None:
    if "@media (prefers-reduced-motion: reduce)" not in source:
        raise AssertionError("missing reduced-motion contract")
    for value in re.findall(r"min-width\s*:\s*(\d+)px", source):
        if int(value) > 350:
            raise AssertionError(f"fixed minimum width can overflow exact 390 layout: {value}px")
    for property_name, value in re.findall(r"\b(animation|transition)\s*:\s*([^;]+);", source):
        if "none" not in value:
            raise AssertionError(f"motion must not be required: {property_name}: {value}")


class WeekFourMajorRefreshTests(unittest.TestCase):
    def test_each_day_publishes_one_inert_read_only_worked_example(self) -> None:
        self.assertEqual(5, len(W4_PAGES))
        python_examples = 0
        cypher_examples = 0
        for path in W4_PAGES:
            with self.subTest(page=path.name):
                page = ParsedPage(path)
                buttons = page.root.find_all("button", "code-cta")
                modals = page.root.find_all("div", "code-modal")
                viewers = page.root.find_all("div", "cv")
                raw_blocks = page.root.find_all("pre", "cv-raw")
                self.assertEqual(1, len(buttons))
                self.assertEqual(1, len(modals))
                self.assertEqual(1, len(viewers))
                self.assertEqual(1, len(raw_blocks))
                self.assertEqual("dialog", buttons[0].attrs.get("aria-haspopup"))
                target_id = buttons[0].attrs.get("data-modal")
                overlays = [node for node in page.root.find_all("div", "modal-overlay") if node.attrs.get("id") == target_id]
                self.assertEqual(1, len(overlays))
                self.assertEqual(1, len(modals[0].find_all("button", "modal-close")))
                self.assertIn("Read-only", " ".join(modals[0].text().split()))
                self.assertIn("synthetic", modals[0].text().lower())
                self.assertEqual(1, len([script for script in page.root.find_all("script") if "codeviewer.js?v=20260925-w4" in (script.attrs.get("src") or "")]))
                self.assertEqual(1, len([link for link in page.root.find_all("link") if "w4-major-refresh.css" in (link.attrs.get("href") or "")]))

                code, language = published_example(path)
                if language == "python":
                    python_examples += 1
                    validate_published_popup(code)
                else:
                    cypher_examples += 1
        self.assertEqual(5, python_examples)
        self.assertEqual(0, cypher_examples)

    def test_single_file_viewer_is_a_label_and_close_target_is_44px(self) -> None:
        probe = r"""
const fs = require('fs');
const vm = require('vm');
const cases = JSON.parse(fs.readFileSync(0, 'utf8'));
function node(extra) {
  const listeners = {};
  return Object.assign({
    dataset: {}, innerHTML: '', textContent: '',
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    click() { (listeners.click || []).forEach(fn => fn({ type: 'click' })); },
  }, extra);
}
const viewers = cases.map(files => {
  const raws = files.map(file => node({ dataset: { file: file.file, lang: file.lang }, textContent: file.code }));
  const viewer = node({ tabs: [], body: node() });
  viewer.querySelectorAll = selector => {
    if (selector === '.cv-raw') return raws;
    if (selector === '.cv-tab') {
      viewer.tabs = [...viewer.innerHTML.matchAll(/<button[^>]*class="cv-tab([^"]*)"[^>]*data-i="(\d+)"/g)].map(match => {
        const classes = new Set(['cv-tab', ...match[1].split(' ').filter(Boolean)]);
        return node({ dataset: { i: match[2] }, classes, classList: { toggle: (name, on) => on ? classes.add(name) : classes.delete(name) } });
      });
      return viewer.tabs;
    }
    return [];
  };
  viewer.querySelector = selector => selector === '.cv-body' ? viewer.body : null;
  return viewer;
});
const ready = [];
const document = {
  addEventListener: (type, fn) => type === 'DOMContentLoaded' && ready.push(fn),
  querySelectorAll: selector => selector === '.cv' ? viewers : [],
};
vm.runInNewContext(fs.readFileSync(process.argv[1], 'utf8'), { document }, { filename: 'codeviewer.js', timeout: 1000 });
ready.forEach(fn => fn());
process.stdout.write(JSON.stringify(viewers.map(viewer => {
  const before = viewer.innerHTML;
  const last = viewer.tabs[viewer.tabs.length - 1];
  if (last) last.click();
  return {
    html: before,
    switchedBody: last ? viewer.body.innerHTML : null,
    active: viewer.tabs.map(tab => tab.classes.has('on')),
  };
})));
"""
        cases = []
        for path in W4_PAGES:
            code, language = published_example(path)
            cases.append([{"file": path.stem + ".example", "lang": language, "code": code}])
        cases.append([
            {"file": "first.py", "lang": "python", "code": "first_value = 1"},
            {"file": "second.py", "lang": "python", "code": "second_value = 2"},
        ])
        result = subprocess.run(
            ["node", "-e", probe, str(CODEVIEWER)], input=json.dumps(cases), text=True, capture_output=True, check=True, timeout=3
        )
        rendered = json.loads(result.stdout)

        def tabs_of(html: str) -> list[Element]:
            parser = CurriculumHTMLParser()
            parser.feed(html)
            parser.close()
            return parser.root.find_all(class_name="cv-tab")

        for path, output in zip(W4_PAGES, rendered[:-1]):
            with self.subTest(page=path.name):
                tabs = tabs_of(output["html"])
                self.assertEqual(1, len(tabs))
                self.assertNotEqual("button", tabs[0].tag)
                self.assertIn("cv-file-label", tabs[0].attrs["class"].split())
                self.assertEqual(path.stem + ".example", tabs[0].text())
                self.assertEqual([], output["active"])

        multi = rendered[-1]
        tabs = tabs_of(multi["html"])
        self.assertEqual(["button", "button"], [tab.tag for tab in tabs])
        self.assertEqual(["button", "button"], [tab.attrs.get("type") for tab in tabs])
        self.assertEqual(["first.py", "second.py"], [tab.text() for tab in tabs])
        self.assertFalse(any("cv-file-label" in tab.attrs["class"].split() for tab in tabs))
        self.assertIn("second_value", multi["switchedBody"])
        self.assertEqual([False, True], multi["active"])

        rules = parse_css_rules(W4_CSS.read_text(encoding="utf-8"))
        close = declarations_for(rules, ".code-modal .modal-close")
        for prop in ("width", "min-width", "height", "min-height"):
            with self.subTest(prop=prop):
                self.assertGreaterEqual(pixel_value(close[prop]), 44)
        for context, selectors, declarations in rules:
            if ".code-modal .modal-close" in selectors and context:
                for prop in ("width", "min-width", "height", "min-height"):
                    if prop in declarations:
                        self.assertGreaterEqual(pixel_value(declarations[prop]), 44, (context, prop))

    def test_quizzes_and_embedded_javascript_are_executable_and_current(self) -> None:
        probe = r"""
const vm = require('vm');
let source = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', chunk => source += chunk);
process.stdin.on('end', () => {
  const sandbox = { window: {} };
  vm.runInNewContext(source, sandbox, { filename: 'w4-published-inline.js' });
  process.stdout.write(JSON.stringify({ captions: sandbox.window.DIAGRAM?.captions?.length || 0, quiz: sandbox.window.QUIZ || null }));
});
"""
        retired_model = re.compile(r"\bo3(?:-[\w.-]+)?\b|\bgpt-5(?:[\w.-]+)?\b", re.IGNORECASE)
        for path in W4_PAGES:
            with self.subTest(page=path.name):
                page = ParsedPage(path)
                result = subprocess.run(["node", "-e", probe], input=page.embedded_javascript, text=True, capture_output=True, check=True, timeout=3)
                contract = json.loads(result.stdout)
                self.assertGreater(contract["captions"], 0)
                self.assertEqual(6, len(contract["quiz"]["questions"]))
                self.assertIsNone(retired_model.search(json.dumps(contract["quiz"])))
                for question in contract["quiz"]["questions"]:
                    if isinstance(question.get("answer"), int) and question.get("options"):
                        self.assertIn(question["answer"], range(len(question["options"])))

    def test_utc_provenance_is_truthful_and_not_future_dated(self) -> None:
        self.assertLessEqual(EVIDENCE_DATE, datetime.now(timezone.utc).date())
        utc_today = datetime.now(timezone.utc).date()
        for path in [*W4_RESEARCH, *W4_PAGES]:
            text = path.read_text(encoding="utf-8")
            with self.subTest(path=path):
                for match in re.finditer(r"2026-09-25", text):
                    self.assertEqual(" UTC", text[match.end():match.end() + 4], "evidence date must declare its UTC basis")
                declared_utc_dates = [date.fromisoformat(value) for value in re.findall(r"(\d{4}-\d{2}-\d{2}) UTC", text)]
                self.assertTrue(declared_utc_dates or "2026-09-25" not in text)
                self.assertTrue(all(access_date <= utc_today for access_date in declared_utc_dates))
        # The old Day 3's "rechecked September 25, 2026 UTC" framework note left with it (Dec 22); the version line
        # the new days carry is checked against PyPI in docs/research/w04/w04-live-port-2026-12-22.md.
        day1 = (ROOT / "weeks" / "w04" / "w04d1.html").read_text(encoding="utf-8")
        self.assertIn("This week uses LangChain 1.7.1 and LangGraph 1.3.5, checked on December 22", day1)

    def test_current_w4d4_research_and_tenant_safe_fixture(self) -> None:
        research = (ROOT / "docs" / "research" / "w04" / "w04d4.md").read_text(encoding="utf-8")
        self.assertIn("https://neo4j.com/docs/cypher-manual/25/clauses/search/", research)
        self.assertIn("filterable_properties", research)
        self.assertIn("2026-09-25 UTC", research)

        incidents = [
            {"id": "B-1", "tenant": "B", "distance": 0.01},
            {"id": "B-2", "tenant": "B", "distance": 0.02},
            {"id": "B-3", "tenant": "B", "distance": 0.03},
            {"id": "A-1", "tenant": "A", "distance": 0.04},
            {"id": "A-2", "tenant": "A", "distance": 0.05},
        ]
        unsafe = [row for row in sorted(incidents, key=lambda row: row["distance"])[:3] if row["tenant"] == "A"]
        safe = sorted((row for row in incidents if row["tenant"] == "A"), key=lambda row: row["distance"])[:3]
        self.assertEqual([], unsafe, "global top-k then tenant filtering loses valid same-tenant hits")
        self.assertEqual(["A-1", "A-2"], [row["id"] for row in safe], "in-search filtering preserves same-tenant recall")

        systems = [{"id": "SYS-A", "tenant": "A"}, {"id": "SYS-B", "tenant": "B"}]
        teams = [{"id": "TEAM-A", "tenant": "A"}, {"id": "TEAM-B", "tenant": "B"}]
        edges = [("A-1", "SYS-A", "TEAM-A"), ("A-1", "SYS-B", "TEAM-B")]
        isolated = [
            edge for edge in edges
            if next(row for row in systems if row["id"] == edge[1])["tenant"] == "A"
            and next(row for row in teams if row["id"] == edge[2])["tenant"] == "A"
        ]
        self.assertEqual([("A-1", "SYS-A", "TEAM-A")], isolated)

    def test_python_and_cypher_safety_mutations_are_rejected(self) -> None:
        for path in W4_PAGES:
            code, language = published_example(path)
            self.assertEqual("python", language)
            validate_published_popup(code)
        for leak in ("import boto3", "requests.get('https://example.com')", "import openai", "print(os.environ['KEY'])"):
            with self.subTest(popup_mutation=leak), self.assertRaises(AssertionError):
                validate_published_popup("# Synthetic\n" + leak)
        mutations = {
            "environment read": "import os\nprint(os.environ['PR19_SENTINEL'])",
            "infinite loop": "while True:\n    pass",
            "storage write": "open('leak.txt', 'w').write('x')",
            "network import": "import socket\nsocket.socket()",
        }
        for label, mutation in mutations.items():
            with self.subTest(mutation=label), self.assertRaises(AssertionError):
                validate_python_example(mutation)

        cypher = CYPHER_FIXTURE
        validate_tenant_safe_cypher(cypher)
        for mutation in (
            cypher + "\nCALL { CREATE (n:Leaked) RETURN n }",
            cypher + "\nCALL apoc.create.node(['Leaked'], {}) YIELD node RETURN node",
            cypher.replace("WHERE incident.tenantId = $tenant_id\n    LIMIT", "LIMIT"),
            cypher.replace("(system:System {tenantId: $tenant_id})", "(system:System)"),
        ):
            with self.assertRaises(AssertionError):
                validate_tenant_safe_cypher(mutation)

    def test_isolated_runner_still_stops_a_runaway_example(self) -> None:
        # The old Day 3 owner-check popup this harness ran left with the old Week 4 (Dec 22); the runner's own guard stays.
        result = isolated_python("print(len([1, 2]))")
        self.assertEqual(0, result.returncode, result.stderr)
        self.assertEqual(["2"], result.stdout.splitlines())
        with self.assertRaises(subprocess.TimeoutExpired):
            isolated_python("while True:\n    pass", timeout=0.2)

    def test_w4_ships_the_simulator_and_live_activities_without_placeholders(self) -> None:
        # 2026-10-30 learning-experience correction: all W4 .ix-future
        # placeholders were replaced with shipped lesson activities.
        counts: dict[str, int] = {}
        for path in W4_PAGES:
            page = ParsedPage(path)
            counts[path.name] = len(page.root.find_all("div", "ix-future"))
        self.assertEqual(0, sum(counts.values()))
        # Dec 22: the new Week 4 pages mount no crash-and-resume simulator
        self.assertEqual(0, sum(len(ParsedPage(path).root.find_all("div", "ix-checkpoint")) for path in W4_PAGES))

    def test_the_code_button_reads_in_both_themes_and_no_motion_or_wide_box_is_required(self) -> None:
        css = W4_CSS.read_text(encoding="utf-8")
        shared_css = (ROOT / "assets" / "css" / "style.css").read_text(encoding="utf-8")
        validate_responsive_motion_css(css)
        validate_contrast_palette(code_button_pairs(css, shared_css))
        with self.assertRaises(AssertionError):
            validate_contrast_palette([("muted mutation", "#69707b", "#1d2027")])
        with self.assertRaises(AssertionError):
            validate_responsive_motion_css(css + "\n.mutation { min-width: 600px; }")
        with self.assertRaises(AssertionError):
            validate_responsive_motion_css(css + "\n.mutation { transition: opacity .2s; }")



if __name__ == "__main__":
    unittest.main()
