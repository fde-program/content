"""The minutes a learner sees in Weeks 2 to 5, counted again from the source pages.

The builder counts them in next/tools/core30-minutes.cjs. This counts them a second time, in Python, and reads the
figures off the built pages. Only the numbers in next/tools/core30-minutes.json are shared.
"""

from __future__ import annotations

import json
import math
import re
import unittest

import core30

ROOT = core30.ROOT
DAYS = [f"w{week:02d}d{day}" for week in (2, 3, 4, 5) for day in range(1, 6)]
NUMBER = re.compile(r"about (\d+) min")


def heading(section: core30.Element) -> str:
    return core30.text_of(section.find_all("h2")[0])


class Day:
    def __init__(self, day: str) -> None:
        self.root = core30.parse(ROOT / "weeks" / day[:3] / f"{day}.html")
        self.article = core30.reading_article(self.root)
        self.clouds = core30.quiz_clouds(self.root)
        self.page = core30.parse(ROOT / "next" / f"{day}.html")
        self.chapters = [s for s in self.page.find_all("section") if {"step", "core"} <= s.classes() and s.attrs["id"] != "project"]
        steps = {heading(s): s for s in self.article.find_all(attr="data-step") if s.find_all("h2")}
        self.sources = [steps[heading(s)] for s in self.chapters]
        self.checks = [len([f for f in s.find_all("fieldset") if "q" in f.classes()]) for s in self.chapters]

    def questions(self, selection: str | None) -> int:
        return sum(1 for cloud in self.clouds if selection is None or cloud in (None, selection))

    def work(self, selection: str | None) -> dict:
        """The day's required work: the required path, plus chapters the page numbers but the source wraps as optional."""
        parts = [core30.work_in(self.article, selection)]
        on_path = core30.required_nodes(self.article, selection)
        parts += [core30.work_in(s, selection) for s in self.sources if not any(s is node for node in on_path)]
        return {key: sum(part[key] for part in parts) for key in ("words", "code", "tasks")}

    def total(self, selection: str | None) -> int:
        work = self.work(selection)
        return core30.total_minutes(work["words"], work["tasks"], self.questions(selection), work["code"])

    def shown(self) -> list[int]:
        kickers = [[p for p in s.find_all("p") if "step-kicker" in p.classes()][0] for s in self.chapters]
        return [int(NUMBER.search(core30.text_of(k)).group(1)) for k in kickers]


class LessonMinutes(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.days = {day: Day(day) for day in DAYS}

    def test_ac_min_rule_every_label_is_the_counted_total(self) -> None:
        for name, day in self.days.items():
            for selection in core30.SELECTIONS:
                with self.subTest(day=name, cloud=selection):
                    said = re.search(r"~(\d+) min required", core30.label_for(day.article, selection))
                    self.assertIsNotNone(said)
                    self.assertEqual(int(said.group(1)), day.total(selection))

    def test_ac_min_rule_the_page_says_the_same_and_what_both_clouds_take(self) -> None:
        for name, day in self.days.items():
            with self.subTest(day=name):
                text = core30.text_of(day.page)
                self.assertIn(f"About {day.total('aws')} minutes of required work", text)
                one, both = day.total("aws"), day.total(None)
                self.assertIn(f"Core 30, required about {one} min" + (f", or {both} with both clouds" if both != one else ""), text)

    def test_ac_min_chapter_each_chapter_counts_its_words_code_tasks_and_checks(self) -> None:
        rule = core30.MINUTES
        for name, day in self.days.items():
            questions = day.questions("aws")
            check = rule["check"][str(questions)]
            for section, source, checks, shown in zip(day.chapters, day.sources, day.checks, day.shown(), strict=True):
                with self.subTest(day=name, chapter=section.attrs["id"]):
                    work = core30.work_in(source, "aws")
                    exact = (work["words"] / core30.WPM + work["code"] / rule["codeLinesPerMinute"]
                             + rule["interaction"] * work["tasks"] + check * checks / questions)
                    self.assertGreaterEqual(shown, max(1, math.floor(exact)))
                    self.assertLessEqual(shown, max(1, math.ceil(exact)))

    def test_ac_min_chapter_chapters_and_the_first_and_last_pages_make_the_total(self) -> None:
        rule = core30.MINUTES
        for name, day in self.days.items():
            with self.subTest(day=name):
                questions, whole = day.questions("aws"), day.work("aws")
                own = [core30.work_in(s, "aws") for s in day.sources]
                left = {key: whole[key] - sum(o[key] for o in own) for key in whole}
                self.assertTrue(all(value >= 0 for value in left.values()), left)
                rest = (rule["diagram"] + left["words"] / core30.WPM + left["code"] / rule["codeLinesPerMinute"]
                        + rule["interaction"] * left["tasks"]
                        + rule["check"][str(questions)] * (questions - sum(day.checks)) / questions)
                self.assertLess(abs(day.total("aws") - sum(day.shown()) - rest), 1)

    def test_ac_min_home_home_has_the_same_minutes(self) -> None:
        source = (ROOT / "next" / "hub-core.js").read_text(encoding="utf-8")
        home = json.loads(re.search(r"window\.HUB_CORE = (\{.*\});", source).group(1))
        self.assertEqual({day: home[day]["req"] for day in DAYS}, {day: self.days[day].total("aws") for day in DAYS})


if __name__ == "__main__":
    unittest.main()
