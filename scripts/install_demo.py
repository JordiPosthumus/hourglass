#!/usr/bin/env python3
"""Install the public setup demo without touching an existing local task.

Pass `--starter-bank` to install and certify the full 3-modality starter pack.
"""
from pathlib import Path
import shutil
import subprocess
import sys

root=Path(__file__).resolve().parents[1]
if '--starter-bank' in sys.argv[1:]:
    extra=[a for a in sys.argv[1:] if a!='--starter-bank']
    raise SystemExit(subprocess.call([sys.executable,str(root/'hourglass.py'),'init-demo',*extra]))
destination=root/'tasks/hello-world'
if destination.exists():
    raise SystemExit('tasks/hello-world already exists; no files changed.')
destination.parent.mkdir(exist_ok=True)
shutil.copytree(root/'examples/hello-world',destination)
print('Installed hello-world. Refresh the UI to select this setup demo.')
