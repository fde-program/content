"""Contracts for the source-remapped Week 7–8 Core-30 curriculum."""

from html.parser import HTMLParser
from pathlib import Path
import json
import subprocess
import unittest
from urllib.parse import urlparse

from support.chrome import LessonPageChecks, read_pages, view

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "assets/js/curriculum-lessons-w07-w08.js"
RENDERER = ROOT / "assets/js/platform-lesson.js"
DAY_IDS = [f"w{week:02}d{day}" for week in (7, 8) for day in range(1, 6)]


def node_json(source):
    result = subprocess.run(
        ["node", "-e", source], cwd=ROOT, text=True, capture_output=True, check=True
    )
    return json.loads(result.stdout)


RENDERED_ROUTE_PROBE = r"""
(doc, win) => {
  const BLACK = 'rgb(0, 0, 0)';
  const meta = doc.querySelector('#lesson-root .core30-meta');
  const drill = doc.querySelectorAll('#lesson-root [data-platform-drill]');
  const svgs = doc.querySelectorAll('#lesson-root svg.fde-archify');
  const paint = [];
  const svg = svgs[0];
  if (svg) {
    svg.querySelectorAll('[class]').forEach(el => {
      const style = win.getComputedStyle(el);
      for (const name of el.classList) {
        const kind = name.slice(0, 2);
        if (!['c-', 'a-', 'm-', 't-'].includes(kind)) continue;
        if (name === 'c-grid') {
          if (style.fill !== 'none') paint.push([name, 'fill', style.fill]);
        } else if (name === 'c-mask') {
          continue;
        } else if (kind === 'a-') {
          if (style.stroke === 'none') paint.push([name, 'stroke', style.stroke]);
          if (style.fill !== 'none') paint.push([name, 'fill', style.fill]);
        } else {
          if (style.fill === 'none' || style.fill === BLACK) paint.push([name, 'fill', style.fill]);
          if (kind === 'c-' && style.stroke === 'none') paint.push([name, 'stroke', style.stroke]);
        }
      }
    });
    svg.querySelectorAll('[stroke="var(--mask)"]').forEach(el => {
      const stroke = win.getComputedStyle(el).stroke;
      if (stroke !== 'rgb(255, 255, 255)') paint.push(['mask-halo', 'stroke', stroke]);
    });
  }
  doc.documentElement.dataset.theme = 'dark';
  const darkCanvas = svg ? win.getComputedStyle(svg).backgroundColor : null;
  const lessons = win.FDE_PLATFORM_LESSONS || {};
  const lesson = lessons[doc.body.getAttribute('data-lesson')];
  const result = {};
  if (drill[0] && lesson) {
    const host = drill[0];
    const status = host.querySelector('.capstone-drill-status');
    const pick = value => host.querySelector('input[value="' + value + '"]').click();
    const wrong = [0, 1, 2].find(value => value !== lesson.drill.answer);
    pick(wrong); host.querySelector('[data-drill-check]').click();
    result.wrong = status.classList.contains('is-correct');
    host.querySelector('[data-drill-reset]').click();
    pick(lesson.drill.answer); host.querySelector('[data-drill-check]').click();
    result.right = status.classList.contains('is-correct');
  }
  return {
    meta: meta ? meta.innerText.replace(/\s+/g, ' ').trim() : '',
    drills: drill.length,
    options: drill[0] ? drill[0].querySelectorAll('input[type=radio]').length : 0,
    future: doc.querySelectorAll('.ix-future').length,
    svgs: svgs.length,
    shapes: svg ? svg.querySelectorAll('[class^="c-"]').length : 0,
    paint: paint,
    darkCanvas: darkCanvas,
    drillResult: result,
    unavailable: !!doc.querySelector('#lesson-root .lesson-load-error')
  };
}
"""


SURFACE_PROBE = r"""doc => ({
  text: doc.body.textContent.replace(/\s+/g, ' ').trim(),
  links: [...doc.querySelectorAll('a[href]')].map(a => a.getAttribute('href')),
})"""


class PageParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.scripts = []
        self.links = []
        self.noscript_depth = 0
        self.noscript_text = []
        self.meta = {}
        self.archify_visuals = 0

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if "data-archify-visual" in attrs:
            self.archify_visuals += 1
        if tag == "script" and attrs.get("src"):
            self.scripts.append(attrs["src"].split("?", 1)[0])
        if tag == "a" and attrs.get("href"):
            self.links.append(attrs["href"])
        if tag == "meta" and attrs.get("name"):
            self.meta[attrs["name"]] = attrs.get("content", "")
        if tag == "noscript":
            self.noscript_depth += 1

    def handle_endtag(self, tag):
        if tag == "noscript":
            self.noscript_depth -= 1

    def handle_data(self, data):
        if self.noscript_depth:
            self.noscript_text.append(data)


class PlatformCore30Test(LessonPageChecks, unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.lessons = node_json(
            "const d=require('./assets/js/curriculum-lessons-w07-w08.js');"
            "const r=require('./assets/js/platform-lesson.js');"
            "for(const [k,v] of Object.entries(d)){v._pacing=r.pacingFor(v)};"
            "console.log(JSON.stringify(d));"
        )

    def test_authoritative_data_has_all_ten_days_and_source_topics(self):
        self.assertEqual(list(self.lessons), DAY_IDS)
        expected = {
            "w07d1": ("Terraform", "state", "plan"),
            "w07d2": ("Modules", "drift", "AI"),
            "w07d3": ("Ansible", "inventory", "idempotence"),
            "w07d4": ("CI/CD", "security", "rollback"),
            "w07d5": ("Project 2", "primary-cloud", "rebuild"),
            "w08d1": ("SLO", "quality", "cost"),
            "w08d2": ("OTel", "traces", "drift"),
            "w08d3": ("Correlate", "Kafka", "root cause"),
            "w08d4": ("Evaluations", "circuit", "degradation"),
            "w08d5": ("Incident", "runbook", "readout"),
        }
        for day_id, needles in expected.items():
            lesson = self.lessons[day_id]
            blob = json.dumps(lesson)
            for needle in needles:
                self.assertIn(needle.lower(), blob.lower(), (day_id, needle))
            self.assertEqual(len(lesson["sections"]), 7)
            self.assertEqual(len(lesson["checks"]), 6)
            self.assertGreaterEqual(len(lesson["concepts"]), 4)
            self.assertRegex(lesson["sources"][0]["href"], rf"docs/research/w{lesson['week']:02}/w{lesson['week']:02}d{lesson['day']}\.md$")

    def test_core_30_pacing_and_checks_are_honest(self):
        for day_id, lesson in self.lessons.items():
            pacing = lesson["_pacing"]
            self.assertGreaterEqual(pacing["words"], 550, day_id)
            self.assertLessEqual(pacing["words"], 1800, day_id)
            self.assertLessEqual(pacing["requiredMinutes"], 30, day_id)
            self.assertEqual(len(lesson["drill"]["options"]), 3)
            answers = [q["answer"] for q in lesson["checks"]]
            self.assertGreater(len(set(answers)), 2, day_id)
            for question in lesson["checks"]:
                self.assertEqual(question["type"], "scq")
                self.assertEqual(len(question["options"]), 4)
                self.assertIn(question["answer"], range(4))
                self.assertTrue(question["explain"].strip())

    def test_route_shells_load_shared_assets_and_no_retired_runtime(self):
        for day_id, lesson in self.lessons.items():
            page = ROOT / "weeks" / f"w{lesson['week']:02}" / f"{day_id}.html"
            parser = PageParser()
            parser.feed(page.read_text(encoding="utf-8"))
            self.assertEqual(parser.meta["fde-day"], day_id)
            self.assertIn("../../assets/js/curriculum-lessons-w07-w08.js", parser.scripts)
            self.assertIn("../../assets/js/platform-lesson.js", parser.scripts)
            self.assertNotIn("../../assets/js/interactive-w7-trace.js", parser.scripts)
            self.assertNotIn("../../assets/js/interactive-security.js", parser.scripts)
            self.assertEqual(parser.archify_visuals, 1, day_id)

    def test_rendered_routes_expose_pacing_drill_and_readable_visual(self):
        pages = {
            day_id: view(ROOT / "weeks" / f"w{lesson['week']:02}" / f"{day_id}.html")
            for day_id, lesson in self.lessons.items()
        }
        rendered = read_pages(pages, RENDERED_ROUTE_PROBE)
        self.assertEqual(set(rendered), set(DAY_IDS))
        for day_id, page in rendered.items():
            with self.subTest(day=day_id):
                self.assertFalse(page["unavailable"])
                lesson = self.lessons[day_id]
                self.assertIn("Core 30", page["meta"])
                self.assertIn(f"{lesson['_pacing']['interactions']} interactions", page["meta"])
                self.assertIn("6-Q check", page["meta"])
                self.assertIn(f"~{lesson['_pacing']['requiredMinutes']} min required", page["meta"])
                self.assertEqual(page["drills"], 1)
                self.assertEqual(page["options"], 3)
                self.assertEqual(page["drillResult"], {"wrong": False, "right": True})
                self.assertEqual(page["future"], 0)
                self.assertEqual(page["svgs"], 1)
                self.assertGreater(page["shapes"], 0)
                self.assertEqual(page["paint"], [])
                self.assertEqual(page["darkCanvas"], "rgb(255, 255, 255)")

    def test_no_javascript_path_contains_every_required_section_and_check(self):
        for day_id, lesson in self.lessons.items():
            page = ROOT / "weeks" / f"w{lesson['week']:02}" / f"{day_id}.html"
            parser = PageParser()
            parser.feed(page.read_text(encoding="utf-8"))
            fallback = " ".join("".join(parser.noscript_text).split())
            self.assertIn(lesson["title"], fallback)
            self.assertIn("text alternative", fallback)
            self.assertIn("Comprehension check", fallback)
            for title, _ in lesson["sections"]:
                self.assertIn(title, fallback, (day_id, title))
            for question in lesson["checks"]:
                self.assertIn(question["stem"], fallback, (day_id, question["stem"]))
                self.assertIn(question["options"][question["answer"]], fallback)

    def test_local_route_links_exist(self):
        for day_id, lesson in self.lessons.items():
            page = ROOT / "weeks" / f"w{lesson['week']:02}" / f"{day_id}.html"
            parser = PageParser()
            parser.feed(page.read_text(encoding="utf-8"))
            for href in parser.links:
                if href.startswith(("http:", "https:", "#")):
                    continue
                target = (page.parent / href.split("?", 1)[0].split("#", 1)[0]).resolve()
                self.assertTrue(target.exists(), (day_id, href))

    def test_renderer_routes_and_shuffle_preserve_answer_identity(self):
        result = node_json(
            "const d=require('./assets/js/curriculum-lessons-w07-w08.js');"
            "const r=require('./assets/js/platform-lesson.js');"
            "console.log(JSON.stringify({"
            "a:r.route('w07d5'),b:r.route('w08d5'),"
            "order:r.drillOrder(3,()=>0),"
            "ok:r.assessDrill(d.w07d1,1),bad:r.assessDrill(d.w07d1,0)}));"
        )
        self.assertEqual(result["a"], "../w08/w08d1.html")
        self.assertEqual(result["b"], "../w09/w09d1.html")
        self.assertEqual(sorted(result["order"]), [0, 1, 2])
        self.assertTrue(result["ok"]["correct"])
        self.assertFalse(result["bad"]["correct"])

    def test_lessons_adapt_to_phone_dark_and_reduced_motion(self):
        for route in ("weeks/w07/w07d4.html", "weeks/w08/w08d3.html"):
            self.check_modes(ROOT / route, self.check_rendered_lesson)

    def check_rendered_lesson(self, dom):
        self.assertIn("Core 30", dom)
        self.assertIn('data-platform-drill=""', dom)
        self.assertIn('data-core="optional"', dom)
        self.assertIn('class="fde-archify"', dom)
        self.assertIn("<figcaption>", dom)
        self.assertNotIn("Lesson unavailable", dom)
        self.assertNotIn("data-answer", dom)

    def test_without_javascript_the_static_lesson_is_complete(self):
        self.check_static_lesson(
            ROOT / "weeks/w08/w08d5.html",
            "Incident response and reliability evidence", "text alternative", "Defensible response",
            "Comprehension check",
        )

    def test_hub_client_and_week9_continuity_surfaces(self):
        pages = {
            "hub": view(ROOT / "next/index.html"),
            "client7": view(ROOT / "next/client-lead.html", "?w=7&p=healthcare"),
            "client8": view(ROOT / "next/client-lead.html", "?w=8&p=finance"),
            "client9h": view(ROOT / "next/client-lead.html", "?w=9&p=healthcare"),
            "client9f": view(ROOT / "next/client-lead.html", "?w=9&p=finance"),
            "alt7": view(ROOT / "next/alt-research.html", "?w=7"),
            "alt8": view(ROOT / "next/alt-research.html", "?w=8"),
            "alt9": view(ROOT / "next/alt-research.html", "?w=9"),
            "week9": view(ROOT / "weeks/w09/w09d1.html"),
        }
        trainer = json.dumps({"code": "T", "name": "Trainer Test", "role": "trainer"})
        rendered = read_pages(pages, SURFACE_PROBE, storage={"fde_identity": trainer})
        for surface in ("hub", "client7", "alt7"):
            self.assertIn("Terraform + Ansible", rendered[surface]["text"], surface)
        for surface in ("hub", "client8", "alt8"):
            self.assertIn("AI Observability", rendered[surface]["text"], surface)
        self.assertNotIn("Week 7 Observability, SRE & Guardrails", rendered["hub"]["text"])
        self.assertNotIn("Week 8 Security, Governance & Responsible AI", rendered["hub"]["text"])
        # Old healthcare/finance deep links must land honestly on the active
        # Week 9 engagement (Morrowfield owns Weeks 6-10) with its governance
        # evidence anchors, not on a retired client case.
        for legacy in ("client9h", "client9f"):
            self.assertIn("Morrowfield Payment Control", rendered[legacy]["text"], legacy)
            self.assertIn("GOV-09-03", rendered[legacy]["text"], legacy)
            self.assertIn("SEC-09-01", rendered[legacy]["text"], legacy)
        self.assertIn("Security, Governance & Responsible AI", rendered["alt9"]["text"])
        self.assertIn("Week 8 made the inherited system operable", rendered["week9"]["text"])
        links = [urlparse(link).path for link in rendered["week9"]["links"]]
        for day in (1, 5):
            archive = f"docs/research/w09/archive-week8-security/w08d{day}.md"
            self.assertTrue(any(path.endswith("/" + archive) for path in links), archive)
        self.assertFalse((ROOT / "assets/js/interactive-w7-trace.js").exists())
        self.assertFalse((ROOT / "assets/js/interactive-security.js").exists())
        self.assertTrue((ROOT / "assets/js/archive/interactive-w7-trace-observability-v1.js").exists())
        self.assertTrue((ROOT / "assets/js/archive/interactive-w8-security-v1.js").exists())


if __name__ == "__main__":
    unittest.main()
