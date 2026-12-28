"""What the program of Google says of its plan. The program is a stand-in, and every answer is invented: how the real one lays out its answer was not seen."""
import json
import threading
import unittest
from datetime import datetime, timedelta
from unittest import mock

from ant_farm import __main__ as window
from ant_farm import land, usage
from test_dev import Shared

NOW = datetime.now().astimezone().replace(microsecond=0)
SOON, GONE = (NOW + timedelta(hours=2)).isoformat(), (NOW - timedelta(hours=1)).isoformat()


def said(more: dict | None = None, **left) -> str:
    """An answer with what is left of each bucket: `gemini_5h` is "gemini-5h", and `x3p_5h` is "3p-5h"."""
    return json.dumps({"account": "ana@demo.example", "groups": [{"buckets": [
        {"bucket_id": name.replace("_", "-").removeprefix("x"), "remaining_fraction": share, "reset_time": SOON} | (more or {}) for name, share in left.items()]}]})


ALL = said(gemini_5h=0.36, gemini_weekly=0.8, x3p_5h=1, x3p_weekly=0)


class Google(Shared):
    def asked(self, *answers, one: usage.Usage | None = None) -> usage.Usage:
        one = one or usage.Google()
        one.command = "agy"
        with mock.patch.object(usage, "run", side_effect=[*answers, *[answers[-1]] * (usage.TIMES - len(answers))]) as run:
            one._ask(True)
        self.assertEqual({tuple(call.args[0]) for call in run.call_args_list}, {("agy", "usage", "--json")})
        return one

    def shares(self, one: usage.Usage) -> dict:
        return {name: bucket["share"] for name, bucket in one.last["windows"].items()}

    def test_both_accounts_say_what_is_used_and_when_it_renews(self):
        one = self.asked(ALL)
        found = land.google(one.last, NOW)
        self.assertEqual({name: [fit["share"] for fit in account.values()] for name, account in found.items()}, {"gemini": [0.64, 0.2], "others": [0, 1]})
        for fit in (*found["gemini"].values(), *found["others"].values()):
            self.assertEqual((fit["resets"].isoformat(), fit["fits"], fit["tasks"], fit["over"]), (SOON, None, 0, False))  # none of its tasks was measured
        self.assertTrue(land.google(one.last, NOW + timedelta(hours=3))["gemini"]["five_hour"]["over"])

    def test_a_bucket_is_found_by_its_name_wherever_it_lies(self):
        self.assertEqual(usage.buckets(json.dumps({"gemini-5h": {"remaining_fraction": 0.5}, "other": {"remaining_fraction": 0.1}})), {"gemini-5h": {"share": 0.5, "resets": None}})

    def test_what_was_not_read_is_never_zero(self):
        for text in (said(gemini_5h=0.5), said(gemini_5h=0.5, gemini_weekly=1.2), said(gemini_5h=0.5, gemini_weekly=-0.1), said(gemini_5h=0.5, gemini_weekly=None),
                     said(gemini_5h=0.5, gemini_weekly=True), said(gemini_5h=0.5, gemini_weekly=float("nan"))):
            with self.subTest(text=text):
                self.assertIsNone(land.google(self.asked(text).last, NOW)["gemini"]["seven_day"])
        nothing = {"five_hour": None, "seven_day": None}
        self.assertEqual(land.google(None, NOW), {"gemini": nothing, "others": nothing})

    def test_a_renewal_in_a_form_nobody_knows_is_not_guessed(self):
        for when in (None, 7200, "2h", SOON[:19]):  # the last: of no zone
            self.assertIsNone(usage.buckets(said({"reset_time": when}, gemini_5h=0.5))["gemini-5h"]["resets"], when)

    def test_of_answers_that_differ_the_one_with_the_least_left_counts(self):
        one = self.asked(said(gemini_5h=0.9, gemini_weekly=0.3), RuntimeError("gone"), said(gemini_5h=0.4, gemini_weekly=0.7))
        self.assertEqual((self.shares(one), one.failed), ({"gemini-5h": 0.6, "gemini-weekly": 0.7}, None))
        one = self.asked(said({"reset_time": GONE}, gemini_5h=0.1), said(gemini_5h=0.9))  # the first is of before the renewal
        self.assertEqual(self.shares(one), {"gemini-5h": 0.1})

    def test_a_failure_leaves_the_reading_of_before_and_that_of_claude(self):
        self.write("usage.json", json.dumps({"at": SOON, "windows": {}}))
        first = self.asked(ALL).last
        for answer in (RuntimeError("signed in as ana@demo.example"), OSError("gone"), "not json", "{}", said(gemini_5h=2)):
            one = self.asked(answer)
            self.assertEqual((one.last, one.reading, one.failed), (first, False, "Antigravity did not say how much of the plan is used"))
        self.assertEqual((usage.Google().last, usage.Usage().last["windows"], usage.Usage().failed), (first, {}, None))

    def test_only_shares_and_times_are_kept(self):
        self.asked(ALL)
        kept = json.loads((self.folder / "usage-google.json").read_text(encoding="utf-8"))
        self.assertEqual((kept.keys(), kept["windows"].keys()), ({"at", "windows", "asked", "busy"}, set(usage.BUCKETS)))
        self.assertEqual({key for bucket in kept["windows"].values() for key in bucket}, {"share", "resets"})

    def test_nobody_asks_by_itself_twice_in_ten_minutes_also_when_a_window_opens(self):
        for minutes, asks in ((6, False), (9, False), (11, True)):
            at = (datetime.now().astimezone() - timedelta(minutes=minutes)).isoformat()
            self.write("usage-google.json", json.dumps({"asked": at, "busy": False, "at": at, "windows": {}}))
            one = usage.Google()
            one.command = "agy"
            with mock.patch.object(usage, "run", return_value=ALL) as run:
                one.look()
                for _ in range(1000):
                    if not one.reading:
                        break
                    threading.Event().wait(0.01)
                one.look()  # and not at each look
            self.assertEqual(run.called, asks, minutes)

    def test_a_computer_without_the_program_asks_nothing(self):
        with mock.patch.object(usage.shutil, "which", return_value=None), mock.patch.object(usage, "run") as run:
            one = usage.Google()
            one.look()
            one.ask()
        self.assertEqual((one.state(), run.called), ({"can": False, "reading": False, "failed": None}, False))

    def test_a_click_asks_the_ai_it_is_about(self):
        api = window.Api(self.folder / "none.json")
        with mock.patch.object(api._usage, "ask") as claude, mock.patch.object(api._google, "ask") as google:
            api.refresh_limit({"ai": "google"})
        self.assertEqual((claude.called, google.called), (False, True))


if __name__ == "__main__":
    unittest.main()
