"""Editing your profile sends only the fields you changed."""
import pytest

from conftest import bearer, make_token

SAVED = {"first_name": "José", "last_name": "Lee", "school": "MIT", "major": "Physics", "interests": ["chess"], "gpa": "3.9"}


@pytest.fixture
def save(client, db, users):
    db.users.update_one({"username": "ann"}, {"$set": {"profile": dict(SAVED)}})

    def patch(**changes):
        response = client.patch("/api/profile/user", json={"profile": changes}, headers=bearer(make_token("ann")))
        return response, db.users.find_one({"username": "ann"})["profile"]
    return patch


def test_changes_are_saved_and_the_rest_is_kept(save):
    avatar = {"style": "adventurer", "seed": "avatar-3"}
    response, profile = save(bio="Hi", selectedTopics=["Music"], graduationDate=None, avatar_config=avatar)
    assert response.status_code == 200
    assert profile == {**SAVED, "bio": "Hi", "interests": ["Music"], "graduation_date": None, "avatar_config": avatar}


@pytest.mark.parametrize("change", [
    {"firstName": "X1"}, {"school": ""}, {"clubs": [str(i) for i in range(11)]}, {"graduationDate": "May 2028"},
])
def test_changed_fields_are_checked(save, change):
    response, profile = save(**change)
    assert response.status_code == 400 and profile == SAVED
