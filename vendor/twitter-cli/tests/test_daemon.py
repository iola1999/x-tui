from __future__ import annotations

import io
import json

import pytest

from twitter_cli.daemon import DaemonState, handle_daemon_request, run_daemon_loop
from twitter_cli.exceptions import AuthenticationError, TwitterAPIError
from twitter_cli.models import UserProfile


def test_handle_daemon_request_reuses_client(tweet_factory) -> None:
    factory_calls = []

    class FakeClient:
        def fetch_tweet_head(self, tweet_id: str):
            assert tweet_id == "42"
            return tweet_factory("42")

        def fetch_tweet_detail(self, tweet_id: str, count: int, *, cursor, return_cursor, page_limit):
            assert tweet_id == "42"
            assert count == 20
            assert cursor is None
            assert return_cursor is True
            assert page_limit == 1
            return [tweet_factory("42"), tweet_factory("43")], "more-replies"

    def factory():
        factory_calls.append(True)
        return FakeClient()

    state = DaemonState(factory)

    head = handle_daemon_request(
        state,
        {"id": "1", "op": "tweet_head", "params": {"id": "42"}},
    )
    detail = handle_daemon_request(
        state,
        {"id": "2", "op": "tweet_detail", "params": {"id": "42", "max": 20, "pageLimit": 1}},
    )

    assert head["ok"] is True
    assert head["result"]["data"]["tweet"]["id"] == "42"
    assert detail["ok"] is True
    assert detail["result"]["data"][0]["id"] == "42"
    assert detail["result"]["pagination"]["nextCursor"] == "more-replies"
    assert factory_calls == [True]


def test_bookmarks_continues_from_cursor(tweet_factory) -> None:
    class FakeClient:
        def fetch_bookmarks(self, count, *, cursor, return_cursor):
            assert (count, cursor, return_cursor) == (20, "page-2", True)
            return [tweet_factory("88")], "page-3"

    response = handle_daemon_request(
        DaemonState(FakeClient),
        {"id": "3", "op": "bookmarks", "params": {"max": 20, "cursor": "page-2"}},
    )
    assert response["result"]["data"][0]["id"] == "88"
    assert response["result"]["pagination"]["nextCursor"] == "page-3"


@pytest.mark.parametrize(
    ("error", "expected_client"),
    [
        (AuthenticationError("expired"), 2),
        (TwitterAPIError(401, "expired"), 2),
        (TwitterAPIError(403, "expired"), 2),
        (TwitterAPIError(429, "rate limited"), 1),
    ],
)
def test_auth_failure_invalidates_client_without_replaying_writes(error, expected_client) -> None:
    calls = []

    class FakeClient:
        def __init__(self):
            calls.append("init")
            self.number = calls.count("init")

        def like_tweet(self, tweet_id):
            calls.append("like")
            raise error

        def fetch_me(self):
            return UserProfile(id=str(self.number), name="Alice", screen_name="alice")

    state = DaemonState(FakeClient)
    result = handle_daemon_request(state, {"id": "1", "op": "like", "params": {"id": "42"}})
    assert result["ok"] is False
    assert calls == ["init", "like"]
    profile = handle_daemon_request(state, {"id": "2", "op": "whoami"})
    assert profile["result"]["data"]["user"]["id"] == str(expected_client)


def test_run_daemon_loop_writes_jsonl_response() -> None:
    class FakeClient:
        def fetch_me(self):
            return UserProfile(id="1", name="Alice", screen_name="alice")

    state = DaemonState(lambda: FakeClient())
    infile = io.StringIO(json.dumps({"id": "7", "op": "whoami", "params": {}}) + "\n")
    outfile = io.StringIO()

    run_daemon_loop(infile, outfile, state)

    lines = outfile.getvalue().strip().splitlines()
    assert len(lines) == 1
    payload = json.loads(lines[0])
    assert payload["id"] == "7"
    assert payload["ok"] is True
    assert payload["result"]["data"]["user"]["screenName"] == "alice"


@pytest.mark.parametrize("op", ["post", "reply", "quote"])
def test_daemon_uploads_images_before_publishing(op) -> None:
    class FakeClient:
        def upload_media(self, path):
            return {"first.jpg": "100", "second.png": "200"}[path]

        def create_tweet(self, text, *, reply_to_id, media_ids):
            assert text == "hello"
            assert reply_to_id == ("42" if op == "reply" else None)
            assert media_ids == ["100", "200"]
            return "123"

        def quote_tweet(self, tweet_id, text, *, media_ids):
            assert (tweet_id, text, media_ids) == ("42", "hello", ["100", "200"])
            return "123"

    params = {"text": "hello", "id": "42", "images": ["first.jpg", "second.png"]}
    response = handle_daemon_request(DaemonState(FakeClient), {"id": "1", "op": op, "params": params})
    assert response["result"]["data"]["id"] == "123"
