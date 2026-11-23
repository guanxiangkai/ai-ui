import json
from pathlib import Path
import runpy
import sys
import time

source = Path(__file__).parent/(sys.argv[1]+'.py')
for attempt in range(16):
    try:
        runpy.run_path(str(source), run_name='__main__')
        break
    except OSError as exc:
        if attempt == 15:
            raise
        print('Public files still propagating:', exc, flush=True)
        time.sleep(45)
for result in Path('.').glob('ai-*.json'):
    print('VERIFIED_JSON '+json.dumps(json.loads(result.read_text()), separators=(',', ':')))
