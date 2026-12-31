import json

import pytest
from conftest import make_story

from studio import jobs, learn, metrics, prompts, publish, research
from studio import story as st


def test_a_sound_story_passes():
    r = st.check(make_story())
    assert r["ok"], r["errors"]
    assert r["warnings"] == [] and r["duration"] == 22


@pytest.mark.parametrize("breakit, message", [
    (lambda s: s["shots"][4]["line"].update(text="यह बहुत लंबी पंक्ति है जो इस छोटे से दृश्य में कभी नहीं आ सकती"), "the line needs"),
    (lambda s: s["shots"][2].update(cast=["ghost"]), "unknown character"),
    (lambda s: s["publish"].update(synthetic=False), "AI-content disclosure"),
    (lambda s: s["levers"].update(hook="magic"), "levers.hook"),
    (lambda s: s["publish"].update(title="x" * 101), "1-100 characters"),
    (lambda s: [x.update(beat="struggle") for x in s["shots"] if x["beat"] == "miracle"], "No shot carries the beat 'miracle'"),
])
def test_faults_are_named(breakit, message):
    s = make_story()
    breakit(s)
    r = st.check(s)
    assert not r["ok"] and any(message in e for e in r["errors"]), r["errors"]


def test_copied_script_is_refused(con):
    research.import_rows(con, "youtube", [dict(id="x", title="t", viewCount=5, transcript="the old lamp still remembers your hands")], "relevance")
    s = make_story()
    s["shots"][4]["line"]["en"] = "the old lamp still remembers your hands"
    assert any("shares a phrase" in e for e in st.check(s, con)["errors"])


def test_plan_carries_every_shot_and_line():
    s = make_story()
    plan = prompts.plan(s)
    draft = next(j for j in plan if j["kind"] == "draft")
    args = {a["name"]: a["value"] for a in draft["request"]["arguments"]}
    assert args["duration"] == "22" and args["resolution"] == "480p" and args["aspect_ratio"] == "9:16"
    assert all(x["action"] in args["prompt"] for x in s["shots"]) and "दीया बुझ गया" in args["prompt"]
    assert [j["kind"] for j in plan][-2:] == ["draft", "final"]


def test_no_paid_job_leaves_without_an_agreed_budget(con):
    jobs.add(con, "lamp", prompts.plan(make_story()))
    first = jobs.listing(con, "lamp")[0]["id"]
    with pytest.raises(PermissionError):
        jobs.send(con, first)
    with pytest.raises(ValueError):
        jobs.allow(con, "lamp", 100, "  ")


def test_budget_stops_at_the_limit_and_never_sends_twice(con):
    jobs.add(con, "lamp", prompts.plan(make_story()))
    rows = {r["kind"]: r for r in jobs.listing(con, "lamp")}
    jobs.allow(con, "lamp", rows["draft"]["credits"], "yes, go ahead with the draft")
    assert jobs.send(con, rows["draft"]["id"])["tool"] == "image_to_video"
    with pytest.raises(RuntimeError, match="charge twice"):
        jobs.send(con, rows["draft"]["id"])
    with pytest.raises(PermissionError):
        jobs.send(con, rows["final"]["id"])
    jobs.finish(con, rows["draft"]["id"], output="d.mp4", credits=150)              # the real charge replaces the estimate
    assert jobs.balance(con, "lamp")["left"] == rows["draft"]["credits"] - 150


def test_replanning_does_not_requeue_a_sent_job(con):
    plan = prompts.plan(make_story())
    jobs.add(con, "lamp", plan)
    jobs.allow(con, "lamp", 9999, "ok")
    sent = next(r for r in jobs.listing(con, "lamp") if r["kind"] == "draft")["id"]
    jobs.send(con, sent)
    jobs.add(con, "lamp", plan)
    drafts = [r for r in jobs.listing(con, "lamp") if r["kind"] == "draft"]
    assert len(drafts) == 1 and drafts[0]["status"] == "submitted"


def _own(con, slug, hook, views, subs, home):
    from studio import paths
    s = make_story()
    s["levers"]["hook"] = hook
    p = paths.project(slug)
    p.mkdir(parents=True)
    (p / "story.json").write_text(json.dumps(s, ensure_ascii=False), encoding="utf-8")
    publish.register(con, slug)
    metrics.record(con, slug, "2027-01-10", views=views, subs_gained=subs, shares=subs, avg_view_pct=subs)


def test_learning_prefers_what_worked_and_admits_small_samples(con, home):
    assert learn.propose(con, seed=1)["based_on"] is None
    for i in range(10):
        _own(con, f"good{i}", "object mystery", 10_000 + i, 200, home)
        _own(con, f"weak{i}", "question", 500 + i, 1, home)
    picks = [learn.propose(con, seed=i)["levers"]["hook"] for i in range(40)]
    assert picks.count("question") == 0 and picks.count("object mystery") > 20
    rep = {(r["lever"], r["value"]): r for r in learn.report(con)}
    assert rep["hook", "object mystery"]["reading"] == "100% beat our midpoint"
    con.execute("DELETE FROM results WHERE slug NOT IN ('good0','weak0')")
    assert all(r["reading"] == "too few videos to say" for r in learn.report(con))


def test_retention_drops_point_at_the_right_shot():
    s = make_story()
    curve = [[i / 100, 1.0 if i / 100 * 22 < 7 else .5] for i in range(1, 101)]              # half the viewers leave at 7s, the end of shot 3
    assert metrics.drops(s, curve)[0]["shot"] in ("03", "04")
    assert metrics.hold_at(curve, 3, 22) == 1.0
