import contextlib
import hashlib
import io
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import types
import unittest
from unittest.mock import patch

import hourglass
import question_context
import score_weights
import web


class StarterDemoTests(unittest.TestCase):
    def test_starter_bank_generators_and_summaries_are_certified(self):
        repo_root = Path(hourglass.__file__).resolve().parent
        proc = subprocess.run(
            [sys.executable, str(repo_root / "examples" / "starter-bank" / "verify_starter_bank.py")],
            capture_output=True,
            text=True,
        )
        self.assertEqual(proc.returncode, 0, proc.stderr + proc.stdout)

        entries = question_context.catalog(repo_root)
        for tid in ("demo-repo-bugfix", "demo-chart-vision", "demo-rule-system"):
            task_path = repo_root / "examples" / "starter-bank" / tid / "task.json"
            self.assertTrue(task_path.is_file(), tid)
            entry = entries[tid]
            self.assertTrue(5 <= len(entry["summary"].split()) <= 7, entry)
            self.assertEqual(entry["task_sha"], hashlib.sha256(task_path.read_bytes()).hexdigest()[:16])

    def test_init_demo_installs_certifies_and_protects_private_banks(self):
        repo_root = Path(hourglass.__file__).resolve().parent
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            shutil.copytree(repo_root / "examples", root / "examples")
            shutil.copy2(repo_root / "question-summaries.json", root / "question-summaries.json")

            buf = io.StringIO()
            with patch.object(hourglass, "ROOT", root), \
                 patch.object(hourglass, "TASKS", root / "tasks"), \
                 patch.object(hourglass, "SANDBOX", root / "sandboxes"), \
                 contextlib.redirect_stdout(buf):
                hourglass.cmd_init_demo(types.SimpleNamespace(include_hello=False, append=False))

            output = buf.getvalue()
            self.assertIn("[demo-repo-bugfix] clean passes: True | bug fails: True", output)
            self.assertIn("CERTIFIED ✓", output)
            self.assertIn("[demo-chart-vision] MCQ schema and answer mapping valid; 8 options.", output)
            self.assertIn("[demo-rule-system] MCQ schema and answer mapping valid; 12 options.", output)

            with patch.object(web, "ROOT", root), patch.object(web, "TASKS", root / "tasks"):
                catalog = web.task_catalog()
            self.assertEqual({t["id"] for t in catalog}, {"demo-repo-bugfix", "demo-chart-vision", "demo-rule-system"})
            self.assertTrue(all(not t["issues"] for t in catalog), catalog)
            by_id = {t["id"]: t for t in catalog}
            self.assertTrue(by_id["demo-chart-vision"]["vision"])
            self.assertEqual(by_id["demo-rule-system"]["points"], 2.0)

            # Adding a custom private question blocks accidental init-demo mixing unless --append is passed
            priv_task = root / "tasks" / "private-q1"
            priv_task.mkdir(parents=True)
            (priv_task / "task.json").write_text(json.dumps({
                "id": "private-q1", "kind": "mcq", "mode": "numeric",
                "prompt": "2+2?", "target": 4, "tolerance_abs": 0,
            }))
            with patch.object(hourglass, "ROOT", root), \
                 patch.object(hourglass, "TASKS", root / "tasks"), \
                 patch.object(hourglass, "SANDBOX", root / "sandboxes"), \
                 self.assertRaisesRegex(SystemExit, "Refusing to mix public demo tasks"):
                hourglass.cmd_init_demo(types.SimpleNamespace(include_hello=True, append=False))


if __name__ == "__main__":
    unittest.main()
