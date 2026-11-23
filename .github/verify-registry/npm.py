from base64 import b64encode
import hashlib
import io
import json
from pathlib import Path
import tarfile
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

base = Path(__file__).resolve().parent
local = dict((p.parent.name, json.loads(p.read_text())) for p in (Path('packages')).glob('*/package.json'))
expected = {pkg['name']:pkg['version'] for pkg in local.values()}
def get(url):
    req = urllib.request.Request(url, headers={'User-Agent':'release-verification', 'Cache-Control':'no-cache'})
    with urllib.request.urlopen(req,timeout=24) as resp:
        return resp.read()
def verify(item):
    _, pkg = item
    name, v = pkg['name'], pkg['version']
    uri = 'https://registry.npmjs.org/'+name
    registry=json.loads(get(uri+'?release_check='+str(time.time_ns())))
    published=registry['versions'].get(v)
    if not published or registry['dist-tags']['latest'] != v:
        raise OSError(f'Registry still propagating {name}@{v}')
    dist=published['dist']
    assert dist['tarball'].startswith('https://registry.npmjs.org/')
    data=get(dist['tarball'])
    sha='sha512-'+b64encode(hashlib.sha512(data).digest()).decode()
    assert sha == dist['integrity'], name
    with tarfile.open(fileobj=io.BytesIO(data),mode='r:gz') as tar:
        file=tar.extractfile('package/package.json')
        embedded=json.load(file)
        assert [embedded['name'], embedded['version']]==[name,v], name
        entries=tar.getnames()
        assert any(x.startswith('package/dist/') for x in entries), name
        def targets(x):
            if isinstance(x,str): yield x
            elif isinstance(x,dict):
                for val in x.values():yield from targets(val)
        exports=list(targets(embedded['exports']))
        assert all('package/'+ref.removeprefix('./') in entries for ref in exports)
        deps={**embedded.get('dependencies',{}),**embedded.get('peerDependencies',{})}
        assert all(not ver.startswith(('workspace:','catalog:','link:','file:')) for ver in deps.values())
        internal={n:s for n,s in deps.items() if n in expected}
        for n,s in internal.items(): assert s.lstrip('^~')==expected[n],(name,n,s)
    return dict(package=name,version=v,latest=v,tarball=dist['tarball'],sha512=sha,exports=exports,internalDependencies=internal,attestations=dist.get('attestations',{}).get('url'))
with ThreadPoolExecutor(max_workers=4) as pool:
    rows=list(pool.map(verify,local.items()))
(Path('ai-ui-npm-verification.json')).write_text(json.dumps(rows,indent=2,ensure_ascii=False)+'\n')
for row in rows:print(row['package'],row['version'],len(row['exports']),row['internalDependencies'],row['attestations'])
