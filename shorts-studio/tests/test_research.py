import random

import pytest

from studio import research


def yt(i, views, subs, title="A tale", dur=30, channel=None, likes=None):
    return dict(id=f"v{i}", title=title, text="", viewCount=views, numberOfSubscribers=subs, durationSeconds=dur, channelName=channel or f"c{i}", likes=likes if likes is not None else views // 50, date="2026-12-01T00:00:00Z")


def test_import_keeps_known_followers_and_counts_once(con):
    assert research.import_rows(con, "youtube", [yt(1, 1000, 500)], "relevance") == 1
    assert research.import_rows(con, "youtube", [yt(1, 2000, None)], "creator") == 0
    r = con.execute("SELECT views, followers, sample FROM videos").fetchone()
    assert tuple(r) == (2000, 500, "relevance")


def test_search_matches_whole_devanagari_words(con):
    research.import_rows(con, "youtube", [yt(1, 10, 500, "नंदी और महादेव"), yt(2, 10, 500, "हनुमान जी")], "relevance")
    research.reindex(con)
    assert [r["id"] for r in research.search(con, "नंदी")] == ["v1"]


def test_search_ranks_by_views_per_follower(con):
    research.import_rows(con, "youtube", [yt(1, 1_000_000, 1_000_000), yt(2, 50_000, 500)], "relevance")
    assert [r["id"] for r in research.search(con)] == ["v2", "v1"]


def test_fisher_matches_a_known_table():
    assert research._fisher(3, 4, 1, 4) == pytest.approx(0.4857, abs=1e-4)      # the lady tasting tea
    assert research._fisher(5, 10, 5, 10) == pytest.approx(1.0)


def test_evidence_finds_a_planted_effect(con):
    research.import_rows(con, "youtube", [yt(i, 100_000 if i % 2 else 500, 1000, dur=30 if i % 2 else 70) for i in range(120)], "relevance")
    ev = {(e["outcome"], e["value"]): e["verdict"] for e in research.evidence(con, "youtube")}
    assert ev["reach", "3. 21-35s"] == "stronger" and ev["reach", "5. over 60s"] == "weaker"


def test_evidence_rarely_finds_anything_in_pure_noise(con):
    """Holds the false-finding rate to about the 10% we state. Measured at 5.5% over 600 random datasets."""
    wrong = 0
    for s in range(80):
        r = random.Random(1000 + s)
        con.execute("DELETE FROM videos")
        research.import_rows(con, "youtube", [yt(i, int(r.lognormvariate(9, 2)) + 100, 1000, r.choice(["A tale", "Why? secret", "she prayed", "शिव की कथा है"]),
                                                 r.choice([8, 15, 30, 50, 70]), likes=r.randint(1, 400)) for i in range(200)], "relevance")
        wrong += any(e["verdict"] != "no clear difference" for e in research.evidence(con, "youtube"))
    assert wrong <= 12


def test_evidence_never_uses_lists_chosen_for_being_popular(con):
    research.import_rows(con, "youtube", [yt(i, 9_000_000, 1000) for i in range(100)], "top_views")
    assert research.evidence(con, "youtube") == []
