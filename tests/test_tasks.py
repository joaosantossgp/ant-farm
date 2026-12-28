"""The whole list of tasks of a project, one task's text, and what the AI says of its limit. Everything here is invented."""
import json
import os
import subprocess
import threading
import unittest
from datetime import datetime, timedelta
from unittest import mock

from ant_farm import __main__ as window
from ant_farm import board, github, usage
from test_dev import Shared
from test_records import Demo

DAY = datetime(2030, 1, 8, 12).astimezone()


def listed(number: int, *labels: str, parent: bool = False, blocked=(), title: str | None = None, name: str | None = None) -> dict:
    return {"issue": number, "title": title or f"Paint door {number}", "name": name, "open": True, "labels": list(labels), "blocked": list(blocked),
            "parent": parent, "at": DAY - timedelta(days=number)}


class Tasks(Demo):
    def groups(self) -> dict[str, list]:
        found: dict[str, list] = {}
        for task in self.project.tasks()["tasks"]:
            found.setdefault(task["group"], []).append((task["issue"], task["why"]) if task["why"] else task["issue"])
        return found

    def test_every_task_is_in_one_group(self):
        self.github([(4, ["ready", "size:s"])], closing={6: 60}, waiting=[{"issue": 2, "title": "Old", "since": DAY, "body": "", "comment": None, "outsider": None}])
        self.lock(os.getpid(), 1)
        self.save(3, stopped="the disk is full", stopped_machine=True)
        self.project.listed = {"at": DAY, "open": [
            listed(1, "ready"), listed(2, "mine", "ready"), listed(3, "ready", "size:s"), listed(4, "ready", "size:s", blocked=[9]),
            listed(5, "ready", "size:s"), listed(6, "ready", "size:s"), listed(7), listed(8, "epic"), listed(9, parent=True), listed(10, "epic", "mine")],
            "done": [listed(20), listed(21, "epic")], "done_at": DAY}
        self.assertEqual(self.groups(), {
            "runs": [1], "waits": [2, 10], "queue": [5, (3, "?"), (4, "blocked by #9"), (6, "pull request #60 already closes it")], "unplanned": [7], "done": [20]})
        answer = self.project.tasks()
        self.assertEqual((answer["goals"], answer["at"], answer["reading"]), (2, DAY, False))
        row = {task["issue"]: task for task in answer["tasks"]}
        self.assertEqual((row[2]["at"], row[5]["at"], row[2]["title"]), (DAY, DAY - timedelta(days=5), "Paint door 2"))

    def test_before_the_whole_list_what_the_board_knows_is_there(self):
        self.assertEqual(self.project.tasks()["tasks"], [])
        self.github([(4, ["ready", "size:s"])], waiting=[{"issue": 2, "title": "A color", "since": DAY, "body": "", "comment": None, "outsider": None}])
        self.assertEqual((self.groups(), self.project.tasks()["goals"]), ({"waits": [2], "queue": [4]}, None))

    def test_the_list_alone_does_not_say_that_a_task_can_start(self):
        self.project.listed = {"at": DAY, "open": [listed(4, "ready", "size:s")], "done": [], "done_at": DAY}
        self.assertEqual(self.groups(), {"queue": [(4, "?")]})

    def test_without_the_records_no_task_is_said_to_be_able_to_start(self):
        self.github([(4, ["ready", "size:s"])])
        self.project.listed = {"at": DAY, "open": [listed(4, "ready", "size:s"), listed(5, "mine")], "done": [], "done_at": DAY}
        self.assertEqual(self.groups(), {"waits": [5], "queue": [4]})
        self.assertIsNone(next(task for task in self.project.tasks()["tasks"] if task["issue"] == 5)["at"])  # since when is not known
        self.project.folder = self.root / "gone"
        self.assertEqual(self.groups(), {"waits": [5], "queue": [(4, "the records were not read")]})

    def test_a_task_with_a_plan_is_never_said_to_have_none(self):
        self.save(3)
        self.save(4)
        (self.records / "runs/4/state.json").write_text("{", encoding="utf-8")
        self.github([], prs={103: {"state": "MERGED"}})
        self.project.listed = {"at": DAY, "open": [listed(3, "ready"), listed(4, "ready"), listed(5, "ready"), listed(7)], "done": [], "done_at": DAY}
        self.assertEqual(self.groups(), {"queue": [(5, "needs one size:* label, has 0"), (4, "the records were not read")], "unplanned": [7]})  # 3 just got in

    def look(self, opened, finished=lambda config: []) -> None:
        with mock.patch.object(board.github, "opened", opened), mock.patch.object(board.github, "finished", finished):
            self.project.look_at_tasks()
            self.project.look_at_tasks(now=True)  # it is being read: once is enough
            for _ in range(1000):
                if not self.project.listing:
                    return
                threading.Event().wait(0.01)
        self.fail("it was never read")

    def test_the_last_list_stays_when_github_does_not_answer(self):
        asked = []
        self.look(lambda config: asked.append(1) or [listed(7)])
        at = self.project.listed["at"]
        self.assertEqual((len(asked), self.groups(), self.project.tasks()["done"]), (1, {"unplanned": [7]}, at))
        self.project.look_at_tasks()  # it is new
        self.assertFalse(self.project.listing)
        self.project._list_asked = float("-inf")
        self.look(mock.Mock(side_effect=RuntimeError("no such host")))
        answer = self.project.tasks()
        self.assertEqual((answer["at"], answer["why"], len(answer["tasks"])), (at, "no such host", 1))
        self.assertIsNotNone(answer["failed"])

    def test_the_open_ones_show_while_what_got_ready_is_read(self):
        seen = []
        self.look(lambda config: [listed(7)], lambda config: seen.append((self.groups(), self.project.tasks()["done"])) or [listed(20)])
        self.assertEqual((seen, self.groups()), ([({"unplanned": [7]}, None)], {"unplanned": [7], "done": [20]}))
        self.project._list_asked, at = float("-inf"), self.project.listed["at"]
        self.look(lambda config: [listed(8)], mock.Mock(side_effect=RuntimeError("no such host")))
        self.assertEqual((self.groups(), self.project.tasks()["why"]), ({"unplanned": [8], "done": [20]}, "no such host"))
        self.assertEqual((self.project.tasks()["done"], self.project.tasks()["at"] > at), (at, True))  # those are still of before

    def test_every_task_of_the_list_shows_its_name_in_portuguese(self):
        self.look(lambda config: [listed(7, name="Porta azul"), listed(8)], lambda config: [listed(20, name="Porta velha")])
        self.assertEqual({task["issue"]: (task["title"], task["original"]) for task in self.project.tasks()["tasks"]},
                         {7: ("Porta azul", "Paint door 7"), 8: ("Paint door 8", None), 20: ("Porta velha", "Paint door 20")})

    def test_the_page_gets_the_list_and_then_only_its_stamp(self):
        config = self.root / "demo.json"
        config.write_text(json.dumps({"projects": [self.project.config]}), encoding="utf-8")
        api = window.Api(config)
        with mock.patch.object(board.Project, "look_at_tasks") as look:
            answer = api.tasks({"project": 0, "stamp": None})
            self.assertEqual(api.tasks({"stamp": answer["stamp"], "now": True}), {"stamp": answer["stamp"]})
        self.assertEqual([call.kwargs["now"] for call in look.call_args_list], [False, True])


def node(number: int, state: str = "OPEN", closed: datetime | None = None, reason: str | None = None, children: int = 0) -> dict:
    return {"number": number, "title": f"Paint door {number}", "body": f"### Em português\n\nPorta {number}", "state": state, "createdAt": "2030-01-01T10:00:00Z",
            "closedAt": closed and closed.isoformat(), "stateReason": reason, "labels": {"nodes": [{"name": "ready"}]},
            "blockedBy": {"nodes": [{"number": 3, "state": "OPEN"}, {"number": 4, "state": "CLOSED"}]}, "subIssuesSummary": {"total": children}}


class GitHub(unittest.TestCase):
    PROJECT = {"repo": "demo/doors"}

    def test_the_text_of_a_delivery_is_the_one_of_its_pull_request(self):
        self.assertRegex(github._TEXT, r"issueOrPullRequest\(number: \$number\) \{ \.\.\. on Issue \{ (body .+) \} \.\.\. on PullRequest \{ \1 \} \}")

    def test_every_page_is_read_and_only_what_got_ready_lately_counts(self):
        now = datetime.now().astimezone()
        answers = {"CLOSED": [[node(5, "CLOSED", now - timedelta(days=2), "COMPLETED"), node(6, "CLOSED", now - timedelta(days=1), "NOT_PLANNED")],
                              [node(7, "CLOSED", now - timedelta(days=1), "COMPLETED"), node(8, "CLOSED", now - timedelta(days=40), "COMPLETED"),
                               node(9, "CLOSED", now, "COMPLETED", children=2)]], "OPEN": [[node(2), node(1, children=1)]]}

        def run(command, _):
            pages = answers["CLOSED" if "states: CLOSED" in " ".join(command) else "OPEN"]
            return json.dumps([{"data": {"repository": {"list": {"nodes": page}}}} for page in pages])

        with mock.patch.object(github, "run", run):
            done, opened = github.finished(self.PROJECT), github.opened(self.PROJECT)
        self.assertEqual([(issue["issue"], issue["name"]) for issue in done], [(7, "Porta 7"), (5, "Porta 5")])
        self.assertEqual([issue["name"] for issue in opened], ["Porta 2", "Porta 1"])
        self.assertEqual([(issue["issue"], issue["blocked"], issue["parent"]) for issue in opened], [(2, [3], False), (1, [3], True)])

    def test_the_text_of_a_task_says_who_wrote_and_who_is_from_outside(self):
        answer = {"data": {"repository": {"task": {"body": "Paint it", "authorAssociation": "NONE", "author": {"login": "rui"}, "comments": {"totalCount": 32, "nodes": [
            {"createdAt": "2030-01-01T10:00:00Z", "body": "Blue", "authorAssociation": "OWNER", "author": {"login": "ana"}}, {"createdAt": "2030-01-02T10:00:00Z", "body": "No", "authorAssociation": "CONTRIBUTOR", "author": None}]}}}}}
        with mock.patch.object(github, "run", return_value=json.dumps(answer)):
            found = github.text(self.PROJECT, 7)
        self.assertEqual((found["body"], found["by"], found["outside"], found["more"]), ("Paint it", "rui", True, 30))
        self.assertEqual([(one["by"], one["outside"], one["text"]) for one in found["comments"]], [("ana", False, "Blue"), (None, True, "No")])


REPORT = {"type": "assistant", "usage_report": {"session": {}, "rate_limits": {"limits": [
    {"kind": "session", "percent": 29, "resets_at": "2030-01-08T16:10:00+00:00"}, {"kind": "weekly_all", "percent": 37, "resets_at": None},
    {"kind": "weekly_scoped", "percent": 90, "resets_at": None}]}}}


NOBODY = {"five_hour": None, "seven_day": None}  # no driver said how much is used


class Plan(Shared):
    def asked(self, **run) -> usage.Usage:
        one = usage.Usage()
        one.command = "claude"
        with mock.patch.object(usage, "run", **run):
            one._ask(True)
        return one

    def test_the_reading_is_kept_for_the_next_window(self):
        one = self.asked(return_value="\n".join(["not json", json.dumps({"type": "system"}), json.dumps(REPORT)]))
        self.assertEqual((one.failed, one.last["windows"]["five_hour"]["share"], one.last["windows"]["seven_day"]), (None, 0.29, {"share": 0.37, "resets": None}))
        self.assertEqual(one.last["windows"].keys(), {"five_hour", "seven_day"})
        self.assertEqual(usage.Usage().last, one.last)

    def test_a_reading_that_fails_leaves_the_one_of_before(self):
        first = self.asked(return_value=json.dumps(REPORT)).last
        for run in ({"return_value": json.dumps({"type": "result"})}, {"side_effect": subprocess.SubprocessError("gone")},
                    {"return_value": json.dumps({"usage_report": {"rate_limits": None}})}):
            one = self.asked(**run)
            self.assertEqual((one.last, bool(one.failed), one.reading), (first, True, False))

    def times(self, one: usage.Usage, calls: int, **run) -> None:
        """`one` looks, and asked the AI that many times."""
        one.command, one._due = "claude", float("-inf")
        with mock.patch.object(usage, "run", **(run or {"return_value": json.dumps(REPORT)})) as asked:
            one.look(NOBODY)
            for _ in range(1000):
                if not one.reading:
                    break
                threading.Event().wait(0.01)
        self.assertEqual(asked.call_count, calls)

    def keep(self, at: float | None, asked: float, busy: bool = False) -> None:
        """What the file says: an answer of `at` minutes ago, and somebody who asked `asked` minutes ago."""
        ago = lambda minutes: (datetime.now().astimezone() - timedelta(minutes=minutes)).isoformat()
        self.write("usage.json", json.dumps({"asked": ago(asked), "busy": busy} | ({} if at is None else {"at": ago(at), "windows": {"five_hour": {"share": 0.1, "resets": None}}})))

    def test_an_open_window_asks_by_itself_and_not_more_than_it_should(self):
        for at, asked, calls in ((4, 4, 0), (6, 6, 1), (30, 9, 0), (30, 11, 1), (None, 0.5, 0), (None, 9, 0), (None, 11, 1), (30, -60, 1)):  # the last: the clock went back
            with self.subTest(at=at, asked=asked):
                self.keep(at, asked)
                self.times(usage.Usage(), calls)
        one = usage.Usage()
        self.keep(1, 1)
        self.times(one, 0)
        self.assertGreater(one._due, usage.time.monotonic() + 500)
        self.keep(6, 6)  # it is not the first look any more: every 10 minutes
        self.times(one, 0)
        self.keep(11, 11)
        self.times(one, 1)
        with mock.patch.object(usage, "run") as run:
            one.look(NOBODY)  # it is not time yet
        self.assertFalse(run.called or one.reading)

    def test_while_a_driver_says_it_the_answer_another_window_got_is_still_taken(self):
        self.keep(30, 30)
        one, read = usage.Usage(), {"at": datetime.now().astimezone(), "over": False}
        self.keep(5, 5)
        with mock.patch.object(one, "ask") as ask:
            one.look({"five_hour": read, "seven_day": read})
            self.assertEqual(one.last, usage.Usage().last)
            with mock.patch.object(usage, "_kept") as kept:
                one.look({"five_hour": read, "seven_day": read})  # not at each look
        self.assertFalse(ask.called or kept.called)

    def test_an_old_failure_goes_away_when_a_driver_says_it_but_not_before_it_is_time(self):
        self.keep(30, 30)
        one = usage.Usage()
        self.times(one, 1, side_effect=RuntimeError("gone"))
        read = {"at": datetime.now().astimezone(), "over": False}
        one.look({"five_hour": read, "seven_day": read})
        self.assertEqual(one.failed, "gone")  # it is still seen for 10 minutes
        one._due = float("-inf")
        one.look({"five_hour": read, "seven_day": read})
        self.assertEqual((one.failed, one.reading), (None, False))

    def test_after_a_failure_nobody_asks_again_for_a_while_but_a_click_does(self):
        self.times(usage.Usage(), 1, side_effect=RuntimeError("gone"))
        self.times(usage.Usage(), 0)
        self.keep(30, 2)
        self.assertEqual(self.asked(return_value=json.dumps(REPORT)).last["windows"]["five_hour"]["share"], 0.29)

    def test_a_click_takes_what_another_window_is_asking(self):
        self.keep(30, 0.1, busy=True)
        self.assertEqual(self.asked(side_effect=AssertionError).failed, None)
        self.keep(30, 2, busy=True)  # it died meanwhile
        self.assertEqual(self.asked(return_value=json.dumps(REPORT)).last["windows"]["five_hour"]["share"], 0.29)

    def test_only_the_window_that_is_open_asks_and_never_in_a_replay(self):
        config = self.write("demo.json", json.dumps({"projects": [{"name": "Doors", "repo": "demo/doors", "root": str(self.folder), "labels": {
            "waits": "mine", "ready": "ready", "goal": "epic", "exactly_one": "size:", "priority": "p"}}]}))
        api = window.Api(config)
        with mock.patch.object(board.Project, "look_at_github"), mock.patch.object(usage.Usage, "look") as look, mock.patch.object(window.land, "every", return_value={"limit": NOBODY}):
            asked = []
            for asks, replay in ((False, None), (True, mock.Mock()), (True, None)):
                api._asks, api._replay = asks, replay
                api.land({})
                asked.append(look.called)
        self.assertEqual(asked, [False, False, True])

    def test_a_broken_file_is_mended_and_an_absent_ai_is_not_asked(self):
        self.write("usage.json", '{"at": 3}')
        self.assertEqual((usage.Usage().last, usage.Usage().failed), (None, None))  # a copy: the next answer mends it
        self.assertEqual(self.asked(return_value=json.dumps(REPORT)).last, usage.Usage().last)
        with mock.patch.object(usage.shutil, "which", return_value=None):
            one = usage.Usage()
        one.ask()
        self.assertEqual((one.state()["can"], one.reading), (False, False))


if __name__ == "__main__":
    unittest.main()
