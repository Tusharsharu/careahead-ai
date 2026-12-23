from tests.conftest import accept_consent, sign_up

FULL_PROFILE = {
    "age": 30,
    "allergies": [{"name": "Penicillin", "reaction": "Rash"}],
    "conditions": [{"name": "Asthma"}],
    "medications": [{"name": "Example inhaler", "dose": "As prescribed"}],
}


def test_profile_needs_consent_first(client):
    sign_up(client)
    assert client.get("/profile").status_code == 403
    assert client.put("/profile", json=FULL_PROFILE).status_code == 403


def test_consent_must_include_health_data(client):
    sign_up(client)
    response = client.post("/consent", json={"health_data": False, "location": True})
    assert response.status_code == 400
    assert client.get("/auth/me").json()["needs_consent"] is True


def test_consent_is_saved(client):
    sign_up(client)
    assert accept_consent(client, location=True).status_code == 204
    me = client.get("/auth/me").json()
    assert me["needs_consent"] is False
    assert me["location_consent"] is True


def test_new_profile_starts_empty(client):
    sign_up(client)
    accept_consent(client)
    assert client.get("/profile").json() == {
        "age": None,
        "allergies": [],
        "conditions": [],
        "medications": [],
    }


def test_save_and_read_back_profile(client):
    sign_up(client)
    accept_consent(client)
    saved = client.put("/profile", json=FULL_PROFILE)
    assert saved.status_code == 200
    assert saved.json() == FULL_PROFILE
    assert client.get("/profile").json() == FULL_PROFILE


def test_saving_again_replaces_the_lists(client):
    sign_up(client)
    accept_consent(client)
    client.put("/profile", json=FULL_PROFILE)
    client.put("/profile", json={"age": 31, "allergies": [], "conditions": [], "medications": []})
    assert client.get("/profile").json() == {
        "age": 31,
        "allergies": [],
        "conditions": [],
        "medications": [],
    }


def test_invalid_profile_values_are_rejected(client):
    sign_up(client)
    accept_consent(client)
    assert client.put("/profile", json={"age": 0}).status_code == 422
    assert client.put("/profile", json={"age": 200}).status_code == 422
    assert client.put("/profile", json={"allergies": [{"name": ""}]}).status_code == 422
    too_many = {"conditions": [{"name": f"Condition {i}"} for i in range(31)]}
    assert client.put("/profile", json=too_many).status_code == 422


def test_users_cannot_see_each_other(client):
    sign_up(client, email="first@example.com")
    accept_consent(client)
    client.put("/profile", json=FULL_PROFILE)
    client.post("/auth/logout")

    sign_up(client, email="second@example.com")
    accept_consent(client)
    assert client.get("/profile").json()["allergies"] == []


def test_rahul_demo_profile_has_asthma(client):
    client.post("/auth/demo-login", json={"demo_user": "rahul"})
    accept_consent(client)
    profile = client.get("/profile").json()
    assert profile["conditions"] == [{"name": "Asthma"}]


def test_delete_all_my_data(client):
    sign_up(client)
    accept_consent(client)
    client.put("/profile", json=FULL_PROFILE)

    assert client.delete("/me").status_code == 204
    assert client.get("/auth/me").status_code == 401
    # The same email can sign up again and starts with nothing.
    sign_up(client)
    accept_consent(client)
    assert client.get("/profile").json()["allergies"] == []


def test_deleting_a_demo_user_resets_them(client):
    client.post("/auth/demo-login", json={"demo_user": "rahul"})
    accept_consent(client)
    client.put("/profile", json=FULL_PROFILE)
    client.delete("/me")

    client.post("/auth/demo-login", json={"demo_user": "rahul"})
    assert client.get("/auth/me").json()["needs_consent"] is True
    accept_consent(client)
    assert client.get("/profile").json()["conditions"] == [{"name": "Asthma"}]
