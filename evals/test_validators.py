from types import SimpleNamespace
import json

from evals.runner import report
from evals.validators import assess


def test_clarification_requires_review_and_no_mutations():
    case = {"id": 11, "text": "make it two", "profile": {}, "expect": {"asks_clarifying_question": True}}
    cart = {"items": [], "subtotal": "0.00"}
    for text, count, expected in [
        ("Could you let me know which city", 0, None),
        ("Done.", 0, False),
        ("Which city?", 1, False),
    ]:
        checks, _ = assess(case, text, cart, count, [], {}, {})
        assert checks["asks_clarifying_question"] is expected


def test_scoring_distinguishes_skipped_and_missing_usage(tmp_path):
    cases = [{"id": i} for i in range(5)]
    rows = [
        dict(id=i, status=status, checks={}, violations=[], tool_calls=1,
             latency_seconds=1, prompt_tokens=10, completion_tokens=None if i == 3 else 5)
        for i, status in enumerate(["pass", "review", "fail", "error"])
    ]
    report(rows, tmp_path, "test", SimpleNamespace(input_price=1, output_price=2), cases)
    summary = json.loads((tmp_path / "summary.json").read_text())
    assert summary["task_success_percent"] == 25
    assert summary["skipped_ids"] == [4]
    assert summary["estimated_model_cost_usd"] is None
    assert not summary["usage_complete"]
