from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
import hashlib
import io
import json
import time
import urllib.request
import xml.etree.ElementTree as ET
import zipfile

base=Path(__file__).resolve().parent
versions=dict(line.split('=',1) for line in (base/'module-versions.properties').read_text().splitlines() if line and not line.startswith('#'))
group='io.github.guanxiangkai'
prefix='https://repo.maven.apache.org/maven2/'+group.replace('.','/')+'/'
def get(url):
    for attempt in range(3):
        try:
            req=urllib.request.Request(url+'?release_check='+str(time.time_ns()),headers={'User-Agent':'framework-release-verification'})
            with urllib.request.urlopen(req,timeout=14) as response:
                return response.read()
        except Exception:
            if attempt==2:raise
            time.sleep(1+attempt)
def verify(item):
    name,version=item
    url=prefix+f'{name}/{version}/{name}-{version}'
    result={'artifact':name,'version':version,'url':url+'.pom'}
    pom=ET.fromstring(get(url+'.pom'))
    ns={'m':'http://maven.apache.org/POM/4.0.0'}
    for key,value in [('groupId',group),('artifactId',name),('version',version)]:
        assert pom.findtext('m:'+key,namespaces=ns)==value,(name,key)
    deps={}
    for dep in pom.findall('.//m:dependency',ns):
        if dep.findtext('m:groupId',namespaces=ns)==group:
            artifact=dep.findtext('m:artifactId',namespaces=ns)
            v=dep.findtext('m:version',namespaces=ns)
            assert versions.get(artifact)==v,(name,artifact,v)
            deps[artifact]=v
    raw=get(url+'.jar')
    with zipfile.ZipFile(io.BytesIO(raw)) as jar: assert 'META-INF/MANIFEST.MF' in jar.namelist(), name
    module=json.loads(get(url+'.module'))['component']
    assert (module['group'],module['module'],module['version'])==(group,name,version),name
    for suffix in ('.pom.asc','.jar.asc'):
        assert get(url+suffix).lstrip().startswith(b'-----BEGIN PGP SIGNATURE-----'),(name,suffix)
    result.update(jarSHA256=hashlib.sha256(raw).hexdigest(),internalPOMDependencies=deps,gradleModule=True,pomAndJarDetachedSignatures=True)
    return result
if __name__=='__main__':
    with ThreadPoolExecutor(max_workers=6) as executor:
        rows=list(executor.map(verify,versions.items()))
    path=Path('ai-plus-release-45121110216.json')
    path.write_text(json.dumps(dict(workflow=45121110216,verifiedUTC=datetime.now(timezone.utc).isoformat(),newCount=43,existing='artifact-plus-core:1.0.0',modules=rows),indent=2)+'\n')
    print('Verified modules',len(rows),'internal POM dependencies',sum(len(r['internalPOMDependencies']) for r in rows))
