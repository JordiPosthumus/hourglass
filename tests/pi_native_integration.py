"""Real pinned-Pi serialization, native SDK parity, retry and compaction."""
import copy
import json
import pathlib
import subprocess
import unittest
from unittest.mock import patch
import pi_explicit_integration as fixtures
ROOT=fixtures.ROOT
import stock_pi
import harness_runner


class StockPi(unittest.TestCase):
    setUp = fixtures.NativeProfiles.setUp
    run_profile = fixtures.NativeProfiles.run_profile

    def cfg(self, backend='vllm'):
        cfg=fixtures.NativeProfiles.cfg(self)
        cfg['model']='qwen3.8-fixture'
        cfg['max_tokens']=262144
        cfg['inference_profile']['backend']=backend
        if backend=='mtplx':
            for key in ('min_p','repetition_penalty','preserve_thinking'):
                cfg['inference_profile']['values'].pop(key,None)
        return stock_pi.migrate(cfg)

    def test_stock_sdk_parity_and_native_context_sizing(self):
        cfg=self.cfg(); request_path=None; popen=subprocess.Popen
        def observe(command,*args,**kwargs):
            nonlocal request_path
            if isinstance(command,list) and len(command)>1 and command[1]==str(ROOT/'harness/pi.mjs'):
                request_path=command[2]
            return popen(command,*args,**kwargs)
        with patch.object(harness_runner.subprocess,'Popen',side_effect=observe):
            _,metrics,answer,_=self.run_profile(cfg)
        self.assertEqual(answer,{'option':'001'})
        actual=copy.deepcopy(self.requests); self.requests.clear(); self.successes=0
        ref=subprocess.run(['node',str(ROOT/'tests/pi-native-reference.mjs'),request_path,str(self.work/'reference-agent')],capture_output=True,text=True,timeout=30)
        self.assertEqual(ref.returncode,0,ref.stderr)
        self.assertEqual(json.loads(ref.stdout)['thinking'],'xhigh')
        self.assertEqual(self.requests,actual,'Full serialized bodies must match a plain pinned-Pi SDK session.')
        self.assertEqual(len(actual),2)
        for request in actual:
            self.assertLess(request['max_tokens'],262144)
            self.assertGreater(request['max_tokens'],60000)
            self.assertEqual(request['chat_template_kwargs']['reasoning_effort'],'xhigh')
            self.assertNotIn('store',request)
        self.assertNotEqual(actual[0]['max_tokens'],actual[1]['max_tokens'])
        session=metrics['pi_session']
        self.assertEqual(session['thinking_level'],'xhigh')
        self.assertEqual(session['http_idle_timeout_ms'],0)
        self.assertEqual(session['compaction'],{'enabled':True,'reserveTokens':16384,'keepRecentTokens':20000})
        self.assertTrue(session['retry']['enabled'])
        self.assertEqual(session['retry']['maxRetries'],3)

    def test_native_mtplx_and_transient_retry(self):
        self.fail_first=True
        _,metrics,answer,_=self.run_profile(self.cfg('mtplx'))
        self.assertEqual(answer,{'option':'001'})
        self.assertEqual(self.raw[0],self.raw[1])
        for request in self.requests:
            self.assertTrue(request['enable_thinking'])
            self.assertEqual(request['reasoning_effort'],'xhigh')
            self.assertNotIn('chat_template_kwargs',request)
        self.assertEqual(len(metrics['requested_settings']),len(self.requests))

    def test_fresh_model_editor_levels_reach_backend(self):
        entries=json.loads(subprocess.check_output(['node','tests/test_inference_profile_editor.js','--thinking-fixtures'],cwd=ROOT,text=True))
        for cfg in entries:
            level=cfg['pi_thinking_level']
            with self.subTest(level=level):
                self.requests.clear();self.raw.clear();self.successes=0
                cfg['base_url']=f'http://127.0.0.1:{self.server.server_port}/v1'
                _,metrics,answer,_=self.run_profile(cfg)
                self.assertEqual(answer,{'option':'001'})
                self.assertEqual(metrics['pi_session']['thinking_level'],level)
                self.assertTrue(metrics['pi_session']['compaction']['enabled'])
                self.assertEqual(metrics['context_window'],262144)
                for request in self.requests:
                    thinking=request['chat_template_kwargs']
                    self.assertEqual(thinking['enable_thinking'],level!='off')
                    if level=='off':self.assertNotIn('reasoning_effort',thinking)
                    else:self.assertEqual(thinking['reasoning_effort'],level)
                    self.assertGreater(request['max_tokens'],0)
                    self.assertLess(request['max_tokens'],262144)

    def test_automatic_compaction_keeps_selected_thinking(self):
        self.reported_prompt_tokens=250000
        _,metrics,answer,_=self.run_profile(self.cfg())
        self.assertEqual(answer,{'option':'001'})
        summaries=[r for r in self.requests if not r.get('tools')]
        self.assertTrue(summaries,'Usage above the native threshold must trigger compaction.')
        for request in self.requests:
            self.assertEqual(request['chat_template_kwargs']['reasoning_effort'],'xhigh')
        self.assertTrue(all(r['max_tokens']<=13107 for r in summaries),'Use Pi’s compaction allowance, not the model output capacity.')
        self.assertEqual(len(metrics['requested_settings']),len(self.requests))

    def test_ds4_editor_choices_reach_native_provider(self):
        entries=json.loads(subprocess.check_output(['node','tests/test_inference_profile_editor.js','--ds4-fixtures'],cwd=ROOT,text=True))
        for cfg in entries:
            level=cfg['pi_thinking_level']
            with self.subTest(level=level):
                self.requests.clear();self.raw.clear();self.successes=0
                cfg['base_url']=f'http://127.0.0.1:{self.server.server_port}/v1'
                _,metrics,answer,_=self.run_profile(cfg)
                self.assertEqual(answer,{'option':'001'})
                self.assertEqual(metrics['pi_session']['thinking_level'],level)
                self.assertTrue(metrics['pi_session']['compaction']['enabled'])
                for request in self.requests:
                    self.assertEqual(request['thinking'],{'type':'disabled' if level=='off' else 'enabled'})
                    if level=='off':self.assertNotIn('reasoning_effort',request)
                    else:self.assertEqual(request['reasoning_effort'],'high')
                    self.assertGreater(request['max_tokens'],0)
                    self.assertLess(request['max_tokens'],262144)

    def test_lmstudio_binary_and_graded_thinking_reach_native_provider(self):
        entries=json.loads(subprocess.check_output(['node','tests/test_inference_profile_editor.js','--lmstudio-fixtures'],cwd=ROOT,text=True))
        for cfg in entries:
            level=cfg['pi_thinking_level']
            with self.subTest(level=level):
                self.requests.clear();self.raw.clear();self.successes=0
                cfg['base_url']=f'http://127.0.0.1:{self.server.server_port}/v1'
                _,metrics,answer,_=self.run_profile(cfg)
                self.assertEqual(answer,{'option':'001'})
                self.assertEqual(metrics['pi_session']['thinking_level'],level)
                self.assertTrue(metrics['pi_session']['compaction']['enabled'])
                for request in self.requests:
                    self.assertEqual(request['reasoning_effort'],'none' if level=='off' else level)
                    self.assertNotIn('thinking',request)
                    self.assertNotIn('chat_template_kwargs',request)
                    self.assertNotIn('store',request)
                    self.assertGreater(request['max_tokens'],60000)
                    self.assertLess(request['max_tokens'],262144)

    def test_llamacpp_template_efforts_reach_native_provider(self):
        entries=json.loads(subprocess.check_output(['node','tests/test_inference_profile_editor.js','--llamacpp-fixtures'],cwd=ROOT,text=True))
        for cfg in entries:
            level=cfg['pi_thinking_level']
            with self.subTest(level=level):
                self.requests.clear();self.raw.clear();self.successes=0
                cfg['base_url']=f'http://127.0.0.1:{self.server.server_port}/v1'
                _,metrics,answer,_=self.run_profile(cfg)
                self.assertEqual(answer,{'option':'001'})
                self.assertEqual(metrics['pi_session']['thinking_level'],level)
                self.assertTrue(metrics['pi_session']['compaction']['enabled'])
                self.assertEqual(metrics['context_window'],262144)
                for request in self.requests:
                    self.assertEqual(request['chat_template_kwargs'],{'enable_thinking':True,'reasoning_effort':level})
                    self.assertNotIn('reasoning_effort',request)
                    self.assertGreater(request['max_tokens'],60000)
                    self.assertLess(request['max_tokens'],262144)

    def test_manual_thinking_formats_serialize_for_an_unknown_model(self):
        entries=json.loads(subprocess.check_output(['node','tests/test_inference_profile_editor.js','--manual-fixtures'],cwd=ROOT,text=True))
        for cfg in entries:
            level=cfg['pi_thinking_level'];fmt=cfg['pi_model']['compat']['thinkingFormat']
            with self.subTest(format=fmt,level=level):
                self.requests.clear();self.raw.clear();self.successes=0
                cfg['base_url']=f'http://127.0.0.1:{self.server.server_port}/v1'
                _,metrics,answer,_=self.run_profile(cfg)
                self.assertEqual(answer,{'option':'001'})
                self.assertEqual(metrics['pi_session']['thinking_level'],level)
                self.assertTrue(metrics['pi_session']['compaction']['enabled'])
                for request in self.requests:
                    if fmt=='chat-template':
                        thinking=request['chat_template_kwargs']
                        self.assertEqual(thinking['enable_thinking'],level!='off')
                        if level=='off':self.assertNotIn('reasoning_effort',thinking)
                        else:self.assertEqual(thinking['reasoning_effort'],level)
                    else:
                        if fmt in ('deepseek','zai'):self.assertEqual(request['thinking']['type'],'disabled' if level=='off' else 'enabled')
                        if fmt=='qwen':self.assertEqual(request['enable_thinking'],level!='off')
                        if fmt=='openai':self.assertEqual(request['reasoning_effort'],'none' if level=='off' else level)
                        elif level=='off':self.assertNotIn('reasoning_effort',request)
                        else:self.assertEqual(request['reasoning_effort'],level)
                    self.assertGreater(request['max_tokens'],0)
                    self.assertLess(request['max_tokens'],262144)


if __name__=='__main__':unittest.main()
