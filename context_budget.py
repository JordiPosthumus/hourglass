"""Identify recorded pre-generation context-budget failures; never hide crashes."""
import re

def recorded_budget_failure(row):
    if row.get('status') != 'error': return False
    text = str(row.get('error') or '')
    match = re.search(r"maximum context length is (\d+) tokens.*?requested (\d+) output tokens.*?prompt contains at least (\d+) input tokens", text, re.S)
    return bool(match and 'BadRequestError' in text and 'input_tokens' in text
                and int(match[2]) > 0 and 0 < int(match[3]) < int(match[1])
                and int(match[2]) + int(match[3]) > int(match[1]))
