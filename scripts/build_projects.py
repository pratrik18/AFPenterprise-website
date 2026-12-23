"""Write the list of Work projects to data/work_projects.json.

Run after adding, replacing or removing photos in images/work_images:

    python scripts/build_projects.py
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from config import WORK_PROJECTS_FILE  # noqa: E402
from services.work_projects import scan_work_projects  # noqa: E402

projects = scan_work_projects()
WORK_PROJECTS_FILE.parent.mkdir(exist_ok=True)
WORK_PROJECTS_FILE.write_text(
    json.dumps(projects, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
print(f'{len(projects)} projects')
