import unittest
from ledger import RollingLedger, format_snapshot


class HiddenRollingLedgerVerification(unittest.TestCase):
    def test_exact_half_open_boundary_eviction(self):
        rl = RollingLedger(window_s=60)
        rl.record(39, 100, weight=1.0, tag="stale")
        rl.record(40, 50, weight=2.0, tag="boundary_expired")
        rl.record(41, 12, weight=1.5, tag="just_inside")
        rl.record(100, 8, weight=1.0, tag="at_now")

        snap = format_snapshot(rl, now=100)
        self.assertEqual(snap["count"], 2)
        self.assertAlmostEqual(snap["weighted_total"], 26.0)
        self.assertEqual(snap["by_tag"], {"just_inside": 18.0, "at_now": 8.0})
        self.assertEqual(snap["top_tag"], "just_inside")

    def test_future_events_beyond_now_are_not_counted_and_empty_window_is_clean(self):
        rl = RollingLedger(window_s=30)
        rl.record(10, 5, weight=1.0, tag="old")
        snap = format_snapshot(rl, now=40)
        self.assertEqual(snap["count"], 0)
        self.assertEqual(snap["weighted_total"], 0.0)
        self.assertIsNone(snap["top_tag"])


if __name__ == "__main__":
    unittest.main()
