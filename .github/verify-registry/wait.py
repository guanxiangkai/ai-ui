from datetime import datetime, timezone
from pathlib import Path
import json
import sys
import time
from urllib.request import Request, urlopen

targets={
    'maven': {
        'https://repo.maven.apache.org/maven2/io/github/guanxiangkai/'+f'{a}/{v}/{a}-{v}.pom':v
        for a,v in [('artifact-plus-gradle-plugin','1.0.1'),('jpa-plus-core','1.0.4'),('redis-plus-core','1.0.3'),('web-plus-starter','8.2.2')]
    },
    'npm': {
        'https://registry.npmjs.org/'+p['name']:p['version'] for p in
        (json.loads(f.read_text()) for f in Path('packages').glob('*/package.json'))
    },
}
kind=sys.argv[1]
remaining=dict(targets[kind])
for attempt in range(49):
    for url,version in list(remaining.items()):
        try:
            req=Request(url+'?release_check='+str(time.time_ns()),headers={'Cache-Control':'no-cache'})
            with urlopen(req,timeout=8) as r: data=r.read()
            if kind=='maven' or json.loads(data)['dist-tags']['latest']==version:
                print('Available',url,version,flush=True)
                del remaining[url]
        except (OSError, ValueError) as e:
            if attempt%5==0:print(url, str(e),flush=True)
    if not remaining:break
    print(datetime.now(timezone.utc).isoformat(), 'Awaiting',len(remaining),'registry entries',flush=True)
    time.sleep(50)
else:
    raise SystemExit('Timed out awaiting registry propagation')
