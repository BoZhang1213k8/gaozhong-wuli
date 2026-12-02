"""只将ch19标准检查证据写入ch19目录；e2e逻辑原样运行。"""
from pathlib import Path
import subprocess,os,sys,json,hashlib
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'books/gaozhong-wuli/review/ch19';S=Path.home() / '.cc-switch/skills/papermorph/scripts'
for k in list(os.environ):
 if 'proxy' in k.lower():os.environ.pop(k)
os.environ.update(NO_PROXY='127.0.0.1,localhost',BROWSERS='chromium,firefox',CHAPTERS='ch19')
core=[ROOT/'site/gaozhong-wuli/ch19/index.html',ROOT/'site/gaozhong-wuli/ch19/audio/zh/timings.js',ROOT/'content/gaozhong-wuli/ch19/narration.zh.json']
def sha():return {str(p.relative_to(ROOT)):hashlib.sha256(p.read_bytes()).hexdigest() for p in core}
r={'sha_before':sha(),'checks':[]}
cmds=[('lint',[sys.executable,str(S/'lint.py'),str(ROOT/'site/gaozhong-wuli'),'--content',str(ROOT/'content/gaozhong-wuli'),'--brief',str(ROOT/'books/gaozhong-wuli')]),('check',[sys.executable,str(S/'check.py'),'ch19','--url','http://127.0.0.1:8765/gaozhong-wuli/','--browsers','chromium,firefox']),('blank',[sys.executable,str(S/'check_blank.py'),str(ROOT/'site/gaozhong-wuli'),'ch19','--url','http://127.0.0.1:8765/gaozhong-wuli/']),('e2e',[sys.executable,'-c',"from pathlib import Path; import runpy; original=Path.write_text; Path.write_text=lambda self,data,*a,**k: original(Path(str(self).replace('/review/e2e-audit-chromium-firefox-ch19.json','/review/ch19/e2e-audit-chromium-firefox-ch19.json')),data,*a,**k); runpy.run_path('tools/gaozhong-wuli/e2e_audit.py',run_name='__main__')"])]
for name,cmd in cmds:
 p=subprocess.run(cmd,capture_output=True,text=True,cwd=ROOT,env=os.environ);(OUT/(name+'.log')).write_text(p.stdout+'\n'+p.stderr);r['checks'].append({'name':name,'command':cmd,'returncode':p.returncode,'console_clean':('console error ' not in p.stdout),'stdout':p.stdout,'stderr':p.stderr});print(name,p.returncode,flush=True)
r['sha_after']=sha();r['sha_unchanged']=r['sha_before']==r['sha_after'];r['passed']=all(x['returncode']==0 and x['console_clean'] for x in r['checks']) and r['sha_unchanged'];(OUT/'standard.json').write_text(json.dumps(r,ensure_ascii=False,indent=2));sys.exit(0 if r['passed'] else 1)
