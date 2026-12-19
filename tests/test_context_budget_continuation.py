import sys,importlib.util,unittest,json
from pathlib import Path
from unittest.mock import patch
r=Path(__file__).resolve().parents[1];sys.path.insert(0,str(r))
spec=importlib.util.spec_from_file_location('deadline_fixture',r/'tests/test_question_deadline.py');m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
error='400: '+json.dumps({'type':'BadRequestError','param':'input_tokens','message':'maximum context length is 600000 tokens. requested 574216 output tokens and prompt contains at least 25785 input tokens'})
insert="""if tid=='budget':
 row={'task':tid,'run':1,'status':'error','solved':False,'evaluation_id':'fixture','error':%r,'ts':__import__('datetime').datetime.now(__import__('datetime').timezone.utc).isoformat()}
 with (root/'results/results.jsonl').open('a') as f:f.write(json.dumps(row)+'\\n')
 sys.exit(1)
""" % error
fixture=m.FIXTURE.replace(" if tid=='a':", "\n".join(" "+line for line in insert.rstrip().splitlines())+"\n if tid=='a':")
class Test(unittest.TestCase):
 def test_recorded_budget_failure_stops_the_run(self):
  # A recorded context-budget rejection ends the run as an error so the
  # benchmark never silently continues over a subset of the bank.
  with patch.object(m,'FIXTURE',fixture):job,rows,_=m.QuestionDeadlineTests().exercise(tasks=('budget','b'),question_limit=2)
  self.assertEqual(job['state'],'error',job)
  self.assertIn('context-budget rejection',job.get('error') or '')
  self.assertEqual([(x['task'],x['status']) for x in rows],[('budget','error')])
 def test_unrecorded_crash_still_stops(self):
  job,rows,_=m.QuestionDeadlineTests().exercise(tasks=('fail','b'),question_limit=2)
  self.assertEqual(job['state'],'error');self.assertFalse(rows)
if __name__=='__main__':unittest.main()
