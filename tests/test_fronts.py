"""Fronts of a project from the open milestones of GitHub. Every project, milestone, task and time here is invented."""
import json
import os
import unittest
from datetime import datetime, timedelta
from unittest import mock

from ant_farm import __main__ as window
from ant_farm import board, github, land
from ant_farm.board import Project
from test_github import listed, page
from test_land import COUNT, MAYBE_COUNT, MAYBE_TEXT, TEXT, misfits
from test_records import Demo

FRONT_TASK = {"issue": COUNT, "title": TEXT, "original": MAYBE_TEXT}
FRONT = {
    "number": COUNT, "name": TEXT, "original": MAYBE_TEXT, "sentence": MAYBE_TEXT,
    "done": COUNT, "total": COUNT,
    "running": [FRONT_TASK], "waits": [FRONT_TASK],
    "failed": [FRONT_TASK | {"why": TEXT}],
    "to_come": [FRONT_TASK | {"ready": bool, "why": MAYBE_TEXT}],
    "moved": MAYBE_TEXT, "nothing_open": (bool, None), "still_days": MAYBE_COUNT,
    "stuck": [{"kind": {"failed", "blocked"}, "issue": COUNT, "why": TEXT}],
    "cut": bool,
}
LOOSE = FRONT_TASK | {"state": {"runs", "waits", "failed", "to_come"}, "ready": bool, "why": MAYBE_TEXT}
FRONTS = {
    "at": MAYBE_TEXT, "failed": MAYBE_TEXT, "why": MAYBE_TEXT, "reading": bool,
    "stale": bool, "cut": [TEXT], "list": ([FRONT], None), "loose": ([LOOSE], None),
}


def raw_issue(number: int, *labels: str, title: str | None = None, body: str = "", updated: datetime,
              milestone: int | None = None, milestone_state: str = "OPEN", blocked=(), children: int = 0) -> dict:
    return {
        "number": number, "title": title or f"Paint door {number}", "state": "OPEN", "body": body,
        "updatedAt": updated.isoformat(), "subIssuesSummary": {"total": children},
        "labels": {"nodes": [{"name": name} for name in labels]},
        "blockedBy": {"nodes": [{"number": other, "state": "OPEN"} for other in blocked]},
        "milestone": None if milestone is None else {"number": milestone, "state": milestone_state},
    }


def raw_milestone(number: int, title: str, description: str | None, open_count: int = 0,
                  done: list[tuple[str | None, datetime, int]] = (), goals: tuple[int, ...] = ()) -> dict:
    """The closed ones are #901, #902 and so on, in their order. `goals`: which of them have the label of a goal."""
    closed = [{"number": 901 + place, "stateReason": reason, "closedAt": at.isoformat(), "subIssuesSummary": {"total": children}}
              for place, (reason, at, children) in enumerate(done)]
    return {
        "number": number, "title": title, "description": description, "open": {"totalCount": open_count},
        "done": listed(*closed), "goals": {"nodes": [{"number": goal} for goal in goals]},
    }


class Fronts(Demo):
    def setUp(self):
        super().setUp()
        self.project.config["labels"]["parked"] = "parked"

    def fetched(self, answer: dict, *, at: datetime | None = None, issues=(), prs=(), held=()) -> dict:
        def run(command: list[str]) -> str:
            return "" if command[0] == "git" else json.dumps({"data": {"repository": answer}})

        with mock.patch.object(github, "run", run):
            found = github.fetch(self.project.config, set(issues), set(prs), set(held))
        if at is not None:
            found["at"] = at
        self.project.names |= found["names"]
        self.project.github = found
        return found

    def test_fronts_are_ordered_by_number_with_portuguese_names_counts_and_last_movement(self):
        now = datetime.now().astimezone()
        d1, d2, d3 = now - timedelta(days=1), now - timedelta(days=3), now - timedelta(days=5)
        m2 = raw_milestone(2, "Window frame", "### Em português\n\nMoldura da janela\nVocê vê a moldura nova.", open_count=2,
                           done=[("COMPLETED", d3, 0), ("NOT_PLANNED", d1, 0), ("DUPLICATE", d1, 0), ("COMPLETED", d1, 2), ("COMPLETED", d1, 0)], goals=(905,))
        m1 = raw_milestone(1, "Door paint", "### Em português\n\nPintura da porta", open_count=1, done=[(None, d2, 0)])
        m3 = raw_milestone(3, "No Portuguese", "Only English here.", open_count=1)
        m4 = raw_milestone(4, "Pintura da porta", "### Em português\n\nPintura da porta\nMesmo nome.", open_count=0)
        issues = [
            raw_issue(10, "ready", "size:s", body="### Em português\n\nTinta azul", updated=d3, milestone=1),
            raw_issue(11, "ready", "size:s", updated=d2, milestone=2),
            raw_issue(12, "mine", updated=d1, milestone=2),
            raw_issue(13, "ready", "size:s", updated=d2, milestone=3),
            raw_issue(14, "epic", updated=d1, milestone=2),  # goal: excluded
            raw_issue(15, updated=d1, milestone=2, children=2),  # parent: excluded
        ]
        waiting = [issues[2] | {"comments": {"nodes": []}, "timelineItems": {"nodes": []}}]
        ready = [issues[0], issues[1], issues[3]]
        self.fetched(page(milestones=listed(m2, m4, m1, m3), opened=listed(*issues), ready=listed(*ready), waiting=listed(*waiting)))

        fronts = self.project.board()["fronts"]
        self.assertEqual([front["number"] for front in fronts["list"]], [1, 2, 3, 4])
        f1, f2, f3, f4 = fronts["list"]
        # Portuguese name, original title and missing sentence
        self.assertEqual((f1["name"], f1["original"], f1["sentence"]), ("Pintura da porta", "Door paint", None))
        self.assertEqual((f2["name"], f2["original"], f2["sentence"]), ("Moldura da janela", "Window frame", "Você vê a moldura nova."))
        self.assertEqual((f3["name"], f3["original"], f3["sentence"]), ("No Portuguese", None, None))
        self.assertEqual((f4["name"], f4["original"], f4["sentence"]), ("Pintura da porta", None, "Mesmo nome."))
        # Counts exclude NOT_PLANNED, DUPLICATE, closed parents, closed goals with nothing under them, open goals and open parents; legacy None counts as in
        self.assertEqual((f1["done"], f1["total"]), (1, 2))
        self.assertEqual((f2["done"], f2["total"]), (1, 3))
        self.assertEqual([(t["issue"], t["title"], t["original"]) for t in f1["to_come"]], [(10, "Tinta azul", "Paint door 10")])
        self.assertEqual((f1["moved"], f2["moved"]), (d2, d1))
        self.assertEqual((f4["done"], f4["total"], f4["nothing_open"], f4["moved"]), (0, 0, True, None))

    def test_standing_agrees_with_the_list_of_the_day(self):
        now = datetime.now().astimezone()
        d1 = now - timedelta(days=1)
        self.lock(os.getpid(), 1)
        self.lock(999999, 6, "run-2.lock")
        self.save(2, stopped="look at it", held=True)
        self.save(3, stopped="which color?", stage=4, pr=None)
        self.save(4, stopped="look at it", held=True, owner_asked=True)  # waits label gone -> released
        self.save(5, stopped="the disk is full", stopped_machine=True)
        self.save(6, stopped=None, stopped_machine=True)  # dead lock -> failed
        self.save(7, stopped="look at it", held=True)  # closed on GitHub -> neither waits nor failed

        m1 = raw_milestone(1, "Front 1", "### Em português\n\nFrente 1\nTudo junto.", open_count=9, done=[("COMPLETED", d1, 0)])
        open_issues = [
            raw_issue(1, "ready", "size:s", updated=d1, milestone=1),
            raw_issue(2, "mine", "size:s", updated=d1, milestone=1),
            raw_issue(3, "mine", "size:s", updated=d1, milestone=1),
            raw_issue(4, "ready", "size:s", updated=d1, milestone=1),
            raw_issue(5, "ready", "size:s", updated=d1, milestone=1),
            raw_issue(6, "ready", "size:s", updated=d1, milestone=1),
            raw_issue(8, "mine", updated=d1, milestone=1),
            raw_issue(9, "ready", "size:s", updated=d1, milestone=1),
            raw_issue(10, updated=d1, milestone=1),
        ]
        closed7 = raw_issue(7, "mine", "size:s", updated=d1, milestone=1) | {"state": "CLOSED"}
        prs = {f"p{100 + n}": {"number": 100 + n, "state": "OPEN", "mergedAt": None, "baseRefName": "main",
                               "headRefOid": "a" * 40, "mergeCommit": None, "title": f"PR {n}", "body": "", "isCrossRepository": False}
               for n in (2, 4, 5, 6, 7)}
        by_n = {n["number"]: n for n in open_issues}
        waiting = [by_n[n] | {"comments": {"nodes": []}, "timelineItems": {"nodes": []}} for n in (2, 3, 8)]
        ready = [by_n[n] for n in (1, 4, 5, 6, 9)]
        self.fetched(
            page(milestones=listed(m1), opened=listed(*open_issues), ready=listed(*ready), waiting=listed(*waiting),
                 **{f"i{n}": by_n[n] for n in (1, 2, 3, 4, 5, 6)}, i7=closed7, **prs),
            issues={1, 2, 3, 4, 5, 6, 7}, prs={102, 104, 105, 106, 107}, held={102, 104, 107},
        )
        with mock.patch("ant_farm.records.pid_alive", lambda pid: pid == os.getpid()):
            day = land.land(self.project, 0, now, {"five_hour": None, "seven_day": None})
            front, = self.project.board()["fronts"]["list"]

        self.assertEqual([t["issue"] for t in front["running"]], [t["issue"] for t in day["running"]])
        self.assertEqual([t["issue"] for t in front["waits"]], [t["issue"] for t in day["waits"]])
        self.assertEqual([(t["issue"], t["why"]) for t in front["failed"]], [(t["issue"], t["why"]) for t in day["failed"]])
        self.assertEqual([t["issue"] for t in front["running"]], [1])
        self.assertEqual([t["issue"] for t in front["waits"]], [2, 3, 8])
        self.assertEqual([(t["issue"], t["why"]) for t in front["failed"]], [(5, "the disk is full"), (6, "its process is gone")])
        self.assertEqual([(t["issue"], t["ready"], t["why"]) for t in front["to_come"]], [(4, True, None), (9, True, None), (10, False, None)])

    def test_nothing_open_and_seven_days_without_movement(self):
        now = datetime.now().astimezone()
        days = lambda n: now - timedelta(days=n)
        m1 = raw_milestone(1, "Quiet closed", "### Em português\n\nSem abertas\nTudo fechado.", open_count=0,
                           done=[("COMPLETED", days(10), 0), ("COMPLETED", days(14), 0)])
        m2 = raw_milestone(2, "Six days", "### Em português\n\nSeis dias\nAinda recente.", open_count=1)
        m3 = raw_milestone(3, "Seven days", "### Em português\n\nSete dias\nParada.", open_count=1)
        m4 = raw_milestone(4, "Running old", "### Em português\n\nRodando agora\nMexe hoje.", open_count=1)
        m5 = raw_milestone(5, "Cut open", "### Em português\n\nCortada\nMais de cem.", open_count=3)
        self.lock(os.getpid(), 40)
        issues = [
            raw_issue(20, "ready", "size:s", updated=days(6), milestone=2),
            raw_issue(30, "ready", "size:s", updated=days(7), milestone=3),
            raw_issue(40, "ready", "size:s", updated=days(12), milestone=4),
        ]
        self.fetched(page(milestones=listed(m1, m2, m3, m4, m5), opened=listed(*issues, total=105), ready=listed(*issues)))

        f1, f2, f3, f4, f5 = self.project.board()["fronts"]["list"]
        self.assertEqual((f1["nothing_open"], f1["done"], f1["total"], f1["still_days"]), (True, 2, 2, 10))
        self.assertEqual((f2["nothing_open"], f2["still_days"]), (False, None))
        self.assertEqual((f3["nothing_open"], f3["still_days"]), (False, 7))
        self.assertEqual((f4["nothing_open"], f4["still_days"]), (False, None))  # running moves it now
        self.assertEqual((f5["nothing_open"], f5["cut"]), (None, True))  # open issues cut past 100

    def test_stuck_when_failed_or_blocked_and_not_stuck_when_work_can_move(self):
        now = datetime.now().astimezone()
        d1 = now - timedelta(days=1)
        self.lock(os.getpid(), 10)
        self.save(50, stopped="the disk is full", stopped_machine=True)
        self.save(70, stopped=None, stopped_machine=False)  # PR not in gh["prs"] -> why "?"

        milestones = [raw_milestone(n, f"Front {n}", f"### Em português\n\nFrente {n}\nFrase {n}.", open_count=2) for n in range(1, 9)]
        issues = [
            # 1: #10 runs, #11 blocked by #10 -> NOT stuck
            raw_issue(10, "ready", "size:s", updated=d1, milestone=1),
            raw_issue(11, "ready", "size:s", updated=d1, milestone=1, blocked=[10]),
            # 2: #20 waits, #21 blocked by #20 -> NOT stuck
            raw_issue(20, "mine", updated=d1, milestone=2),
            raw_issue(21, "ready", "size:s", updated=d1, milestone=2, blocked=[20]),
            # 3: #30 ready (can start), #31 blocked by #30 -> NOT stuck
            raw_issue(30, "ready", "size:s", updated=d1, milestone=3),
            raw_issue(31, "ready", "size:s", updated=d1, milestone=3, blocked=[30]),
            # 4: nothing moves, #40 ready blocked by #99, #41 ready missing size:* -> STUCK
            raw_issue(40, "ready", "size:s", updated=d1, milestone=4, blocked=[99]),
            raw_issue(41, "ready", updated=d1, milestone=4),
            # 5: #50 failed (even though #51 can start) -> STUCK
            raw_issue(50, "ready", "size:s", updated=d1, milestone=5),
            raw_issue(51, "ready", "size:s", updated=d1, milestone=5),
            # 6: #60 unplanned and blocked by #99 -> STUCK
            raw_issue(60, updated=d1, milestone=6, blocked=[99]),
            # 7: #70 has unknown "?" (not read) and #71 blocked by #70 -> NOT stuck (never guess)
            raw_issue(70, "ready", "size:s", updated=d1, milestone=7),
            raw_issue(71, "ready", "size:s", updated=d1, milestone=7, blocked=[70]),
            # 8: #80 unplanned and not blocked -> NOT stuck
            raw_issue(80, updated=d1, milestone=8),
        ]
        by_n = {n["number"]: n for n in issues}
        waiting = [by_n[20] | {"comments": {"nodes": []}, "timelineItems": {"nodes": []}}]
        ready = [by_n[n] for n in (10, 11, 21, 30, 31, 40, 41, 50, 51, 70, 71)]
        self.fetched(
            page(milestones=listed(*milestones), opened=listed(*issues), ready=listed(*ready), waiting=listed(*waiting),
                 i10=by_n[10], i50=by_n[50], i70=by_n[70],
                 p150={"number": 150, "state": "OPEN", "mergedAt": None, "baseRefName": "main", "headRefOid": "a" * 40, "mergeCommit": None}),
            issues={10, 50, 70}, prs={150},
        )

        by_front = {front["number"]: front["stuck"] for front in self.project.board()["fronts"]["list"]}
        self.assertEqual(by_front[1], [])
        self.assertEqual(by_front[2], [])
        self.assertEqual(by_front[3], [])
        self.assertEqual(by_front[4], [
            {"kind": "blocked", "issue": 40, "why": "blocked by #99"},
            {"kind": "blocked", "issue": 41, "why": "needs one size:* label, has 0"},
        ])
        self.assertEqual(by_front[5], [{"kind": "failed", "issue": 50, "why": "the disk is full"}])
        self.assertEqual(by_front[6], [{"kind": "blocked", "issue": 60, "why": "blocked by #99"}])
        self.assertEqual(by_front[7], [])
        self.assertEqual(by_front[8], [])

    def stuck(self, *issues: dict, open_count: int | None = None, total: int | None = None, **more) -> list[tuple]:
        """What holds the one front these tasks are in. `total`: the open issues of the repository."""
        front = raw_milestone(1, "Front 1", "", open_count=len(issues) if open_count is None else open_count)
        ready = [issue for issue in issues if {"name": "ready"} in issue["labels"]["nodes"]]
        self.fetched(page(milestones=listed(front), opened=listed(*issues, total=total), ready=listed(*ready), **more))
        self.front, = self.project.board()["fronts"]["list"]
        return [(one["kind"], one["issue"], one["why"]) for one in self.front["stuck"]]

    def test_work_that_somebody_began_by_hand_is_not_stuck_but_a_blocked_one_is(self):
        d1 = datetime.now().astimezone() - timedelta(days=1)
        task = lambda number, *labels, blocked=(): raw_issue(number, *labels, updated=d1, milestone=1, blocked=blocked)
        pull = listed({"number": 20, "isCrossRepository": False, "headRefOid": "a" * 40, "closingIssuesReferences": {"nodes": [{"number": 5}]}})
        branch = listed({"name": "feat/5-door"})
        five, six = task(5, "ready", "size:s"), task(6, "ready", "size:s", blocked=[5])
        self.assertEqual(self.stuck(five, six, open=pull), [])
        self.assertEqual(self.front["to_come"][0]["why"], "pull request #20 already closes it")  # it is still said
        self.assertEqual(self.stuck(five, six, refs=branch), [])
        self.assertEqual(self.stuck(task(5), six, refs=branch), [])  # begun with no plan
        self.assertEqual(self.stuck(task(5, "ready", "size:s", blocked=[99]), refs=branch), [("blocked", 5, "blocked by #99")])
        self.assertEqual(self.stuck(six), [("blocked", 6, "blocked by #5")])
        (self.root / ".trees" / "5-door").mkdir(parents=True)
        self.assertEqual(self.stuck(five, six), [])

    def test_a_saved_run_that_cannot_go_on_is_stuck_also_with_its_own_branch(self):
        d1 = datetime.now().astimezone() - timedelta(days=1)
        self.save(5, stopped=None, stage=3, pr=None)
        self.assertEqual(self.stuck(raw_issue(5, "ready", "size:s", updated=d1, milestone=1), refs=listed({"name": "feat/5-door"})),
                         [("blocked", 5, "its start never finished: discard it first")])

    def test_a_front_with_an_open_task_that_was_not_read_is_never_called_stuck_nor_still(self):
        old = datetime.now().astimezone() - timedelta(days=9)
        blocked = raw_issue(5, "ready", "size:s", updated=old, milestone=1, blocked=[99])
        says = [("blocked", 5, "blocked by #99")]
        self.assertEqual((self.stuck(blocked, open_count=2, total=150), self.front["still_days"]), ([], None))
        self.assertEqual((self.stuck(blocked, open_count=1, total=150), self.front["still_days"]), (says, 9))  # what was cut is of others
        goal = raw_issue(7, "epic", updated=old, milestone=1)
        self.assertEqual(self.stuck(blocked, goal, open_count=2, total=150), says)  # GitHub counts the goal too, and it was read
        self.save(5, stopped="the disk is full", stopped_machine=True)
        self.assertEqual(self.stuck(blocked, open_count=2, total=150), [("failed", 5, "the disk is full")])

    def test_a_front_is_not_called_stuck_while_the_saved_runs_cannot_be_read(self):
        d1 = datetime.now().astimezone() - timedelta(days=1)
        issues = [raw_issue(40, "ready", "size:s", updated=d1, milestone=1, blocked=[99]), raw_issue(41, updated=d1, milestone=1)]
        self.assertEqual(self.stuck(*issues), [("blocked", 40, "blocked by #99")])
        with mock.patch("ant_farm.records.kept_runs", side_effect=PermissionError("no access")):
            self.assertEqual(self.stuck(*issues), [])
        self.assertEqual(self.front["to_come"][1]["why"], "the records were not read")

    def test_open_tasks_with_no_milestone_are_listed_apart_without_parked_or_goals(self):
        now = datetime.now().astimezone()
        d1 = now - timedelta(days=1)
        m1 = raw_milestone(1, "Front 1", "### Em português\n\nFrente 1\nFrase.", open_count=1)
        issues = [
            raw_issue(1, "ready", "size:s", updated=d1, milestone=1),
            raw_issue(2, "ready", "size:s", body="### Em português\n\nSolta pronta", updated=d1),
            raw_issue(3, "mine", updated=d1),
            raw_issue(4, "parked", "ready", updated=d1),  # parked label -> excluded
            raw_issue(5, title="Parked: try another wood", updated=d1),  # parked in title -> excluded
            raw_issue(6, "epic", updated=d1),  # goal -> excluded
            raw_issue(7, updated=d1, children=1),  # parent -> excluded
            raw_issue(8, updated=d1, milestone=99, milestone_state="CLOSED"),  # closed milestone -> no open front, listed apart
        ]
        waiting = [issues[2] | {"comments": {"nodes": []}, "timelineItems": {"nodes": []}}]
        ready = [issues[0], issues[1], issues[3]]
        self.fetched(page(milestones=listed(m1), opened=listed(*issues), ready=listed(*ready), waiting=listed(*waiting)))

        fronts = self.project.board()["fronts"]
        self.assertEqual([(t["issue"], t["title"], t["state"], t["ready"], t["why"]) for t in fronts["loose"]], [
            (2, "Solta pronta", "to_come", True, None),
            (3, "Paint door 3", "waits", False, None),
            (8, "Paint door 8", "to_come", False, None),
        ])

    def test_no_milestones_and_github_unread_or_old_never_give_zero(self):
        # GitHub not read yet: list and loose are None, never empty or 0
        unread = self.project.board()["fronts"]
        self.assertEqual((unread["at"], unread["list"], unread["loose"], unread["stale"], unread["failed"]), (None, None, None, False, None))

        # First read fails: still None, with failure timestamp and reason
        now = datetime.now().astimezone()
        self.project.failed = {"at": now, "why": "no network"}
        failed = self.project.board()["fronts"]
        self.assertEqual((failed["at"], failed["list"], failed["loose"], failed["why"]), (None, None, None, "no network"))
        self.assertIsNotNone(failed["failed"])

        # Project with no open milestones: list is empty, not None
        self.project.failed = None
        self.fetched(page(opened=listed(raw_issue(5, updated=now))), at=now)
        empty = self.project.board()["fronts"]
        self.assertEqual((empty["list"], len(empty["loose"]), empty["stale"]), ([], 1, False))

        # Read long ago (>= 15 minutes): stale is True and `at` stays
        old = now - timedelta(seconds=board.GITHUB_STALE_S + 60)
        self.project.github["at"] = old
        stale = self.project.board()["fronts"]
        self.assertEqual((stale["stale"], stale["at"], stale["list"]), (True, old, []))

        # Fresh data, but a later refresh failed: stale is True and failure is reported
        self.project.github["at"] = now
        self.project.failed = {"at": now, "why": "rate limit"}
        broken = self.project.board()["fronts"]
        self.assertEqual((broken["stale"], broken["why"], broken["list"]), (True, "rate limit", []))

        # Project without a driver still reads its fronts from GitHub
        plain = Project({key: value for key, value in self.project.config.items() if key not in ("records", "worktrees", "stages")})
        plain.github = self.project.github
        self.assertEqual(plain.board()["fronts"]["list"], [])

    def test_fronts_shape_matches_bridge_types(self):
        now = datetime.now().astimezone()
        d1 = now - timedelta(days=8)
        m1 = raw_milestone(1, "Doors", "### Em português\n\nPortas\nTodas pintadas.", open_count=2, done=[("COMPLETED", d1, 0)])
        issues = [
            raw_issue(1, "ready", "size:s", updated=d1, milestone=1, blocked=[9]),
            raw_issue(2, updated=d1),
        ]
        config = self.root / "demo.json"
        config.write_text(json.dumps({"projects": [self.project.config]}), encoding="utf-8")
        api = window.Api(config)
        project = api._projects[0]
        with mock.patch.object(Project, "look_at_github"), mock.patch.object(Project, "look_at_parts"):
            self.assertEqual(misfits(api.read({"project": 0, "opened": None, "stamp": None})["fronts"], FRONTS), [])
            with mock.patch.object(github, "run", lambda cmd: "" if cmd[0] == "git" else json.dumps(
                    {"data": {"repository": page(milestones=listed(m1), opened=listed(*issues), ready=listed(issues[0]))}})):
                project._fetch()
            answer = api.read({"project": 0, "opened": None, "stamp": None})["fronts"]
        self.assertEqual(misfits(answer, FRONTS), [])
        self.assertEqual((answer["list"][0]["still_days"], answer["list"][0]["stuck"]), (8, [{"kind": "blocked", "issue": 1, "why": "blocked by #9"}]))


if __name__ == "__main__":
    unittest.main()
