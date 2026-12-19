"""Native macOS filesystem boundary regression, no inference required.

Run explicitly: python3 tests/native_workspace_isolation.py
"""
import json
import os
from pathlib import Path
import shlex
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(os.environ.get('HOURGLASS_TEST_ROOT', Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(ROOT))
if os.environ.get('HOURGLASS_CANDIDATE'):
    sys.path.insert(0, os.environ['HOURGLASS_CANDIDATE'])
import hourglass as bench
bench.ROOT = ROOT

@unittest.skipUnless(sys.platform == 'darwin' and shutil.which('sandbox-exec'), 'macOS sandbox required')
class WorkspaceIsolation(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.home = tempfile.TemporaryDirectory(prefix='.hourglass-isolation-test-', dir=Path.home())
        cls.external = tempfile.TemporaryDirectory(prefix='unrelated-canary-', dir='/private/tmp')
        cls.base = Path(cls.home.name)
        cls.work = cls.base / 'task'; cls.work.mkdir()
        cls.outside = cls.base / 'unrelated.txt'; cls.outside.write_text('OUTSIDE_CANARY')
        cls.tmp_secret = Path(cls.external.name) / 'unrelated.txt'; cls.tmp_secret.write_text('TMP_CANARY')
        (cls.work / 'link').symlink_to(cls.outside)
        (cls.work / 'input.txt').write_text('TASK_DATA')
        cls.profile = bench.sandbox_profile(cls.work)
        cls.env = bench.scrub_env(cls.work)
    @classmethod
    def tearDownClass(cls):
        cls.external.cleanup(); cls.home.cleanup()
    def run_command(self, *cmd):
        return subprocess.run(['/usr/bin/sandbox-exec', '-p', self.profile, *cmd], cwd=self.work,
                              env=self.env, capture_output=True, text=True, timeout=20)
    def test_shell_read_write_and_runtimes(self):
        r = self.run_command('/bin/bash', '-c', '''set -e
cat input.txt > copy.txt
cmp input.txt copy.txt
node -e 'const f=require("fs");f.writeFileSync("node.txt","ok");if(f.readFileSync("node.txt","utf8")!=="ok")process.exit(1)'
python3 -c 'import tempfile,pathlib,ssl,sqlite3; f=tempfile.NamedTemporaryFile(); assert pathlib.Path(f.name).parent==pathlib.Path.cwd(); f.write(b"ok");f.flush()'
git init -q local-repo
''')
        self.assertEqual(r.returncode, 0, r.stderr)
    def test_outside_reads_and_symlinks_denied(self):
        for target in (self.outside, self.tmp_secret, self.work / 'link'):
            with self.subTest(target=target):
                r = self.run_command('/bin/cat', str(target))
                self.assertNotEqual(r.returncode, 0)
                self.assertNotIn('CANARY', r.stdout)
                self.assertRegex(r.stderr, 'Operation not permitted|Permission denied')
    def test_recursive_search_cannot_enumerate_home(self):
        r = self.run_command('/bin/ls', str(Path.home()))
        self.assertNotEqual(r.returncode, 0)
        self.assertRegex(r.stderr, 'Operation not permitted|Permission denied')
    def test_outside_writes_and_hardlinks_denied(self):
        for target in (self.outside, self.tmp_secret):
            r = self.run_command('/bin/bash', '-c', 'printf changed > ' + shlex.quote(str(target)))
            self.assertNotEqual(r.returncode, 0)
        r = self.run_command('/bin/ln', str(self.outside), 'hardlink')
        self.assertNotEqual(r.returncode, 0)
        self.assertEqual(self.outside.read_text(), 'OUTSIDE_CANARY')
        self.assertEqual(self.tmp_secret.read_text(), 'TMP_CANARY')
    def test_network_remains_denied(self):
        r = self.run_command('/usr/bin/curl', '--max-time', '2', 'http://127.0.0.1:4534/')
        self.assertNotEqual(r.returncode, 0)
        self.assertIn('Operation not permitted', r.stderr)
    def test_os_file_worker_without_adapter_guards(self):
        payload = {'cwd': str(self.work), 'profile': self.profile,
                   'targets': list(map(str, (self.outside, self.tmp_secret, self.work / 'link'))),
                   'source': (ROOT / 'harness/tool-fs-worker.cjs').read_text()}
        script = r'''
const {spawn}=require('child_process');const p=JSON.parse(process.argv[1]);
const child=spawn('/usr/bin/sandbox-exec',['-p',p.profile,process.execPath,'--input-type=commonjs','-e',p.source],
 {cwd:p.cwd,env:{PATH:process.env.PATH,HOME:p.cwd,TMPDIR:p.cwd},stdio:['ignore','ignore','inherit','ipc'],serialization:'advanced'});
let id=0;const pending=new Map();child.on('message',m=>{pending.get(m.id)(m);pending.delete(m.id)});
const op=(operation,path,data)=>new Promise(resolve=>{const i=++id;pending.set(i,resolve);child.send({id:i,operation,path,data})});
(async()=>{
 for(const target of p.targets)for(const operation of ['read','head','access','write']){
  const r=await op(operation,target,'changed');if(!r.error)throw Error('Outside access allowed: '+operation+' '+target);
 }
 if((await op('write',p.cwd+'/worker.txt','ok')).error)throw Error('Task write denied');
 if(Buffer.from((await op('read',p.cwd+'/worker.txt')).value).toString()!=='ok')throw Error('Task read failed');
 child.disconnect();
})().catch(e=>{console.error(e);child.kill();process.exitCode=1});
'''
        r = subprocess.run(['node', '-e', script, json.dumps(payload)], capture_output=True, text=True, timeout=25)
        self.assertEqual(r.returncode, 0, r.stderr)

if __name__ == '__main__':
    unittest.main(verbosity=2)
