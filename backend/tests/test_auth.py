from fastapi.testclient import TestClient

from app.auth import hash_password, verify_password
from app.main import app
from tests.conftest import sign_up


def test_password_is_hashed_and_checked():
    stored = hash_password("correct-horse-1")
    assert "correct-horse-1" not in stored
    assert verify_password("correct-horse-1", stored)
    assert not verify_password("wrong-password", stored)


def test_sign_up_signs_you_in(client):
    response = sign_up(client)
    assert response.status_code == 201
    assert "careahead_session" in response.cookies
    me = client.get("/auth/me").json()
    assert me["name"] == "Test User"
    assert me["email"] == "test.user@example.com"
    assert me["needs_consent"] is True


def test_email_is_case_insensitive_and_unique(client):
    assert sign_up(client, email="Test.User@Example.com").status_code == 201
    assert sign_up(client, email="test.user@example.com").status_code == 409


def test_weak_or_invalid_sign_up_is_rejected(client):
    assert sign_up(client, password="short").status_code == 422
    assert sign_up(client, email="not-an-email").status_code == 422
    assert sign_up(client, name="   ").status_code == 422


def test_sign_in_with_correct_and_wrong_password(client):
    sign_up(client)
    client.post("/auth/logout")

    wrong = client.post("/auth/login", json={"email": "test.user@example.com", "password": "nope-nope"})
    assert wrong.status_code == 401
    assert wrong.json()["detail"] == "Email or password is incorrect"

    right = client.post(
        "/auth/login", json={"email": "TEST.USER@example.com", "password": "correct-horse-1"}
    )
    assert right.status_code == 200
    assert client.get("/auth/me").status_code == 200


def test_unknown_email_gets_the_same_message(client):
    response = client.post("/auth/login", json={"email": "nobody@example.com", "password": "whatever1"})
    assert response.status_code == 401
    assert response.json()["detail"] == "Email or password is incorrect"


def test_logout_ends_the_session(client):
    sign_up(client)
    old_cookie = client.cookies.get("careahead_session")
    assert client.post("/auth/logout").status_code == 204
    assert client.get("/auth/me").status_code == 401
    # The old token no longer works, even if someone kept a copy.
    other = TestClient(app, cookies={"careahead_session": old_cookie})
    assert other.get("/auth/me").status_code == 401


def test_not_signed_in_gets_401(client):
    assert client.get("/auth/me").status_code == 401
    assert client.get("/profile").status_code == 401
    assert client.put("/profile", json={}).status_code == 401
    assert client.delete("/me").status_code == 401


def test_made_up_cookie_is_rejected(client):
    client.cookies.set("careahead_session", "made-up-token")
    assert client.get("/auth/me").status_code == 401


def test_demo_users_sign_in_and_hide_their_email(client):
    for key, name in [("aman", "Aman"), ("priya", "Priya"), ("rahul", "Rahul"), ("sunita", "Sunita")]:
        response = client.post("/auth/demo-login", json={"demo_user": key})
        assert response.status_code == 200
        me = response.json()
        assert me["name"] == name
        assert me["is_demo"] is True
        assert me["email"] is None


def test_unknown_demo_user_is_rejected(client):
    assert client.post("/auth/demo-login", json={"demo_user": "someone"}).status_code == 422


def test_demo_users_cannot_sign_in_with_a_password(client):
    client.post("/auth/demo-login", json={"demo_user": "aman"})
    client.post("/auth/logout")
    response = client.post("/auth/login", json={"email": "aman@demo.invalid", "password": "anything1"})
    assert response.status_code == 401


def _wrong(client, email="test.user@example.com"):
    return client.post("/auth/login", json={"email": email, "password": "wrong-password"})


def test_five_wrong_passwords_block_sign_in(client):
    sign_up(client)
    for _ in range(5):
        assert _wrong(client).status_code == 401
    blocked = client.post("/auth/login", json={"email": "test.user@example.com", "password": "correct-horse-1"})
    assert blocked.status_code == 429
    assert "15 minutes" in blocked.json()["detail"]
    # Other emails are not affected, and email case does not matter.
    assert _wrong(client, "Someone.Else@example.com").status_code == 401
    assert _wrong(client, "TEST.USER@example.com").status_code == 429


def test_block_ends_after_the_window(client, monkeypatch):
    from app import login_limit

    sign_up(client)
    clock = [1000.0]
    monkeypatch.setattr(login_limit, "_now", lambda: clock[0])
    for _ in range(5):
        _wrong(client)
    assert _wrong(client).status_code == 429
    clock[0] += login_limit.WINDOW + 1
    ok = client.post("/auth/login", json={"email": "test.user@example.com", "password": "correct-horse-1"})
    assert ok.status_code == 200


def test_correct_password_clears_the_count(client):
    sign_up(client)
    for _ in range(4):
        _wrong(client)
    assert client.post("/auth/login", json={"email": "test.user@example.com", "password": "correct-horse-1"}).status_code == 200
    for _ in range(4):
        assert _wrong(client).status_code == 401
