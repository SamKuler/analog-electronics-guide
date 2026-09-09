import re
import subprocess
import sys
import tempfile
import tomllib
import unittest
import xml.etree.ElementTree as ET
from html.parser import HTMLParser
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from scripts.mkdocs_hooks import on_page_content
from scripts.render_latex_figures import _run


ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / "docs"


class UnrenderedMathParser(HTMLParser):
    """Find TeX left as prose after Markdown, excluding intentional code/math."""

    def __init__(self):
        super().__init__()
        self.stack = []
        self.fragments = []

    def handle_starttag(self, tag, attrs):
        if tag in {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"}:
            return
        classes = dict(attrs).get("class", "").split()
        ignored = tag in {"code", "pre", "script", "style", "svg"} or "arithmatex" in classes
        self.stack.append((tag, ignored))

    def handle_endtag(self, tag):
        for index in range(len(self.stack) - 1, -1, -1):
            if self.stack[index][0] == tag:
                del self.stack[index:]
                break

    def handle_data(self, data):
        if any(tag == "article" for tag, _ in self.stack) and not any(ignore for _, ignore in self.stack):
            if re.search(r"\\(?:frac|boxed|quad|mathrm|begin|sqrt)\b", data):
                self.fragments.append(data.strip()[:180])


class RenderingContractTests(unittest.TestCase):
    NEW_LABS = (
        "diode-waveforms.html",
        "transistor-amplifier.html",
        "bode-stability.html",
        "rectifier-filter.html",
    )
    TEACHING_FIGURES = (
        "reference-directions.svg",
        "pn-junction.svg",
        "diode-models-loadline.svg",
        "diode-waveforms.svg",
        "bjt-regions.svg",
        "mosfet-regions.svg",
        "small-signal-models.svg",
        "amplifier-topologies.svg",
        "opamp-feedback.svg",
        "bode-stability.svg",
        "differential-power.svg",
        "rectifier-filter.svg",
    )

    def markdown_sources(self):
        return sorted(DOCS.rglob("*.md"))

    def test_repeated_inline_svgs_have_disjoint_locally_resolving_ids(self):
        tag = '<img class="ae-figure" src="../assets/figures/rc-transient.svg">'
        html = on_page_content(tag + tag, None, SimpleNamespace(docs_dir=DOCS), None)
        root = [ET.fromstring(svg) for svg in re.findall(r"<svg\b.*?</svg>", html, re.DOTALL)]
        id_sets = []
        for svg in root:
            ids = {node.attrib["id"] for node in svg.iter() if "id" in node.attrib}
            self.assertTrue(ids)
            for node in svg.iter():
                for name, value in node.attrib.items():
                    if name.rsplit("}", 1)[-1] == "href" and value.startswith("#"):
                        self.assertIn(value[1:], ids)
                    for target in re.findall(r"url\(#([^)]+)\)", value):
                        self.assertIn(target, ids)
            id_sets.append(ids)
        self.assertEqual(2, len(id_sets))
        self.assertFalse(id_sets[0] & id_sets[1])

    def test_missing_glyph_fails_even_when_latex_returns_zero(self):
        result = subprocess.CompletedProcess(["xelatex"], 0, stdout="")
        for character, codepoint in (("⁺", "U+207A"), ("\n", "U+000A")):
            result.stdout = f"Missing character: There is no {character} ({codepoint}) in font Latin Modern Roman!\n"
            with self.subTest(codepoint=codepoint):
                with patch("scripts.render_latex_figures.subprocess.run", return_value=result):
                    with self.assertRaises(RuntimeError) as caught:
                        _run(["xelatex"], cwd=ROOT)
                self.assertIn(codepoint, str(caught.exception))
                self.assertIn("Latin Modern Roman", str(caught.exception))
        result.stdout = "Output written on figure.pdf (1 page).\n"
        with patch("scripts.render_latex_figures.subprocess.run", return_value=result):
            _run(["xelatex"], cwd=ROOT)

    def test_material_admonitions_do_not_use_github_alert_syntax(self):
        offenders = []
        pattern = re.compile(r"^> \[![A-Z]+\]", re.MULTILINE)

        for path in self.markdown_sources():
            if pattern.search(path.read_text(encoding="utf-8")):
                offenders.append(path.relative_to(ROOT).as_posix())

        self.assertEqual([], offenders)

    def test_native_details_enable_markdown_for_answers_and_math(self):
        offenders = []
        pattern = re.compile(r"<details[^>]*>")

        for path in self.markdown_sources():
            text = path.read_text(encoding="utf-8")
            for tag in pattern.findall(text):
                if 'markdown="1"' not in tag and "markdown='1'" not in tag:
                    offenders.append(path.relative_to(ROOT).as_posix())
                    break

        self.assertEqual([], offenders)

    def test_navigation_uses_a_dedicated_high_contrast_palette(self):
        css = (DOCS / "assets" / "stylesheets" / "extra.css").read_text(
            encoding="utf-8"
        )

        self.assertGreaterEqual(css.count("--ae-nav-bg:"), 2)
        self.assertGreaterEqual(css.count("--ae-nav-fg:"), 2)
        self.assertIn("background-color: var(--ae-nav-bg);", css)
        self.assertIn("color: var(--ae-nav-fg);", css)

    def test_mermaid_fences_use_material_native_renderer(self):
        config = (ROOT / "mkdocs.yml").read_text(encoding="utf-8")

        self.assertIn("- pymdownx.superfences:", config)
        self.assertIn("custom_fences:", config)
        self.assertIn("- name: mermaid", config)
        self.assertIn("class: mermaid", config)
        self.assertIn(
            "format: !!python/name:pymdownx.superfences.fence_code_format",
            config,
        )

    def test_header_links_the_public_github_repository(self):
        config = (ROOT / "mkdocs.yml").read_text(encoding="utf-8")

        self.assertIn(
            "repo_url: https://github.com/SamKuler/analog-electronics-guide",
            config,
        )
        self.assertIn("repo: fontawesome/brands/github", config)

    def test_homepage_hero_separates_actions_from_metrics(self):
        index = (DOCS / "index.md").read_text(encoding="utf-8")
        css = (DOCS / "assets" / "stylesheets" / "extra.css").read_text(
            encoding="utf-8"
        )

        self.assertIn('class="ae-hero__actions"', index)
        self.assertIn('class="ae-route"', index)
        self.assertIn("先看学习路线", index)
        self.assertNotIn('class="ae-hero__panel"', index)
        self.assertLess(index.index("ae-hero__actions"), index.index("ae-metrics"))
        self.assertIn(".ae-hero__actions", css)
        self.assertIn(".ae-route", css)
        self.assertIn("border-top: 1px solid var(--ae-line);", css)
        self.assertIn("border-bottom: 1px solid var(--ae-line);", css)

    def test_public_navigation_has_no_agent_course_page(self):
        config = (ROOT / "mkdocs.yml").read_text(encoding="utf-8")
        index = (DOCS / "index.md").read_text(encoding="utf-8")

        self.assertNotIn("agent-systems.md", config)
        self.assertNotIn("智能系统中的模拟边界", config)
        self.assertNotIn("agent-systems.md", index)
        self.assertNotIn("智能系统中的模拟边界", index)

    def test_homepage_signal_chain_stays_inside_analog_scope(self):
        index = (DOCS / "index.md").read_text(encoding="utf-8")

        for stage in ("信号源 / 传感器", "偏置与保护", "模拟放大 / 滤波", "负载与驱动", "电源与接地"):
            with self.subTest(stage=stage):
                self.assertIn(stage, index)
        self.assertNotIn("数字处理 / 控制", index)

    def test_new_labs_expose_accessible_interactive_contract(self):
        for filename in self.NEW_LABS:
            with self.subTest(filename=filename):
                html = (DOCS / "labs" / filename).read_text(encoding="utf-8")
                self.assertIn('type="module"', html)
                self.assertIn('aria-live="polite"', html)
                self.assertIn('role="img"', html)
                self.assertIn("<title", html)
                self.assertIn("<desc", html)
                self.assertIn("@media (prefers-color-scheme:", html)
                self.assertIn("@media (prefers-reduced-motion:", html)
                self.assertIn("先预测", html)
                self.assertIn("一次只改一个参数", html)
                self.assertIn("模型限制", html)

    def test_new_labs_are_linked_from_navigation_and_curriculum(self):
        config = (ROOT / "mkdocs.yml").read_text(encoding="utf-8")
        curriculum = "\n".join(
            (DOCS / path).read_text(encoding="utf-8")
            for path in (
                "index.md",
                "sprint/week-2.md",
                "sprint/week-3.md",
                "sprint/week-4.md",
                "guide/02-二极管与半导体基础.md",
                "guide/04-基本放大电路.md",
                "guide/06-反馈与频率响应.md",
                "guide/07-差分功放与电源.md",
            )
        )

        for filename in self.NEW_LABS:
            with self.subTest(filename=filename):
                self.assertIn(f"labs/{filename}", config)
                self.assertIn(filename, curriculum)

    def test_teaching_svgs_are_accessible_and_self_contained(self):
        figure_paths = sorted((DOCS / "assets" / "figures").glob("*.svg"))
        self.assertTrue(figure_paths)

        for path in figure_paths:
            filename = path.name
            with self.subTest(filename=filename):
                root = ET.parse(path).getroot()
                local_name = root.tag.rsplit("}", 1)[-1]
                children = {
                    child.tag.rsplit("}", 1)[-1]: (child.text or "").strip()
                    for child in root
                }
                all_elements = list(root.iter())

                self.assertEqual("svg", local_name)
                self.assertTrue(root.attrib.get("viewBox"))
                self.assertEqual(root.attrib.get("role"), "img")
                self.assertTrue(root.attrib.get("aria-label"))
                self.assertNotIn("title", children)
                self.assertTrue(children.get("desc"))
                self.assertFalse(
                    any(element.tag.rsplit("}", 1)[-1] == "image" for element in all_elements)
                )
                self.assertFalse(
                    any(
                        str(value).startswith(("http://", "https://"))
                        for element in all_elements
                        for value in element.attrib.values()
                    )
                )
                self.assertTrue(
                    any(element.attrib.get("class") == "bg" for element in all_elements),
                    f"{filename} 必须自带背景，避免站点主题与系统主题不一致时失去对比度",
                )
                svg = path.read_text(encoding="utf-8")
                self.assertIn("@media(prefers-color-scheme:dark)", svg)
                self.assertIn("currentColor", svg)

    def test_latex_manifest_owns_every_figure_source_and_output(self):
        manifest = tomllib.loads(
            (ROOT / "figures" / "manifest.toml").read_text(encoding="utf-8")
        )
        entries = manifest["figures"]
        declared_outputs = {entry["output"] for entry in entries}
        actual_outputs = {
            path.relative_to(ROOT).as_posix()
            for path in (DOCS / "assets" / "figures").glob("*.svg")
        }

        self.assertEqual(len(entries), len(declared_outputs))
        self.assertEqual(actual_outputs, declared_outputs)

        for entry in entries:
            with self.subTest(output=entry["output"]):
                source = ROOT / "figures" / entry["source"]
                output = ROOT / entry["output"]
                self.assertTrue(source.is_file())
                self.assertTrue(output.is_file())
                svg = output.read_text(encoding="utf-8")
                self.assertIn('data-generator="latex"', svg)
                root = ET.fromstring(svg)
                self.assertEqual(root.attrib.get("role"), "img")
                self.assertEqual(root.attrib.get("aria-label"), entry["title"])
                self.assertNotIn("<title>", svg)
                self.assertNotIn("<style>:root", svg)
                self.assertIn("--ae-figure-bg", svg)
                self.assertIn("--ae-figure-teal", svg)
                self.assertIn("--ae-figure-orange", svg)
                self.assertIn(
                    f'data-source="{entry["source"]}"',
                    svg,
                )
                self.assertNotIn("<text", svg)
                self.assertNotRegex(
                    svg, r'(?:fill|stroke)(?::|=")rgb\(0%,\s*0%,\s*0%\)'
                )
                self.assertNotRegex(
                    svg,
                    r'fill(?:\:|=")rgb\(100%,\s*100%,\s*100%\)',
                )
                self.assertNotIn("rgb(0%, 43.499756%, 47.099304%)", svg)
                self.assertNotIn("rgb(67.799377%, 30.999756%, 8.599854%)", svg)

    def test_transistor_lab_calls_its_limits_an_abstract_output_window(self):
        html = (DOCS / "labs" / "transistor-amplifier.html").read_text(
            encoding="utf-8"
        )

        self.assertIn("抽象输出窗口", html)
        self.assertNotIn("截止/饱和或三极管区被截断", html)

    def test_pages_ci_runs_browser_model_tests(self):
        workflow = (ROOT / ".github" / "workflows" / "pages.yml").read_text(
            encoding="utf-8"
        )

        self.assertIn("node --test tests/**/*.test.mjs", workflow)

    def test_lab_plots_scroll_locally_at_narrow_widths(self):
        css = (DOCS / "assets" / "stylesheets" / "lab.css").read_text(
            encoding="utf-8"
        )

        self.assertRegex(css, r"figure\s*\{[^}]*overflow-x:\s*auto;")
        self.assertRegex(
            css,
            r"@media \(max-width: 760px\)[\s\S]*?\.lab-plot\s*\{[^}]*min-width: 60rem;",
        )
        self.assertRegex(css, r"#stepPlot\s*\{[^}]*min-width: 42rem;")
        self.assertNotIn("min-height: 330px;", css)

    def test_rectifier_lab_disambiguates_center_tap_rms_and_line_styles(self):
        html = (DOCS / "labs" / "rectifier-filter.html").read_text(
            encoding="utf-8"
        )

        self.assertIn("每半绕组 RMS", html)
        self.assertGreaterEqual(html.count('"stroke-dasharray"'), 2)

    def test_teaching_figure_css_is_responsive(self):
        css = (DOCS / "assets" / "stylesheets" / "extra.css").read_text(
            encoding="utf-8"
        )

        self.assertIn(".ae-figure", css)
        self.assertIn("width: 100%;", css)
        self.assertIn("height: auto;", css)
        self.assertIn("overflow-x: auto;", css)
        self.assertRegex(
            css,
            r"\.md-typeset \.ae-figure-frame\s*\{[^}]*width: 100%;",
        )
        self.assertIn(".ae-figure-frame > p", css)
        self.assertRegex(
            css,
            r"@media \(max-width: 52rem\)[\s\S]*?"
            r"\.md-typeset \.ae-figure\s*\{[^}]*min-width: 38rem;",
        )

    def test_math_scrolls_instead_of_expanding_the_page(self):
        css = (DOCS / "assets" / "stylesheets" / "extra.css").read_text(
            encoding="utf-8"
        )

        self.assertIn('mjx-container[jax="CHTML"][display="true"]', css)
        self.assertIn(".md-typeset span.arithmatex", css)
        self.assertIn("overflow-x: auto;", css)
        self.assertIn("max-width: 100%;", css)

    def test_teaching_figures_are_embedded_in_public_pages_with_alt_text(self):
        public_pages = "\n".join(
            path.read_text(encoding="utf-8")
            for path in sorted(DOCS.rglob("*.md"))
        )

        for filename in self.TEACHING_FIGURES:
            with self.subTest(filename=filename):
                figure = re.compile(
                    rf"!\[([^\]\n]+)\]\(\.\./assets/figures/{re.escape(filename)}\)"
                    r"\{\s*\.ae-figure\s*\}"
                )
                match = figure.search(public_pages)
                self.assertIsNotNone(match)
                self.assertTrue(match.group(1).strip())


class BuiltSiteRenderingTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls._temporary_site = tempfile.TemporaryDirectory()
        cls.site_dir = Path(cls._temporary_site.name)
        subprocess.run(
            [
                sys.executable,
                "-m",
                "mkdocs",
                "build",
                "--strict",
                "--site-dir",
                str(cls.site_dir),
            ],
            cwd=ROOT,
            check=True,
            capture_output=True,
            text=True,
        )

    @classmethod
    def tearDownClass(cls):
        cls._temporary_site.cleanup()

    def test_teaching_figures_are_inlined_for_site_theme_control(self):
        html = (
            self.site_dir / "guide" / "03-BJT与MOSFET" / "index.html"
        ).read_text(encoding="utf-8")

        self.assertRegex(
            html,
            r'<svg\b[^>]*class="[^"]*\bae-figure\b[^"]*"',
        )
        self.assertNotRegex(
            html,
            r'<img\b[^>]*\bsrc="[^"]*/assets/figures/[^"]+\.svg"',
        )

    def test_absolute_value_math_survives_markdown_table_parsing(self):
        html = (
            self.site_dir / "guide" / "03-BJT与MOSFET" / "index.html"
        ).read_text(encoding="utf-8")

        self.assertIn(
            r'<span class="arithmatex">\(\lvert\tilde v_{be}\rvert\ll V_T\)</span>',
            html,
        )
        self.assertNotIn("<td>边界：正向有源、低频、(</td>", html)

    def test_course_math_does_not_escape_into_plain_paragraphs(self):
        failures = []
        for path in self.site_dir.rglob("*.html"):
            parser = UnrenderedMathParser()
            parser.feed(path.read_text(encoding="utf-8"))
            if parser.fragments:
                failures.append((path.relative_to(self.site_dir).as_posix(), parser.fragments))
        self.assertEqual([], failures)


if __name__ == "__main__":
    unittest.main()
