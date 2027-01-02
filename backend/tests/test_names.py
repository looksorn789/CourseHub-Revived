"""People can use and find their real names, in any language."""
import re

import pytest

from conftest import bearer, make_token
from utils.text import is_name, search_pattern

PROFILE = {"lastName": "Núñez", "school": "Berea College", "major": "Biology"}


@pytest.mark.parametrize("name", ["José", "Zoë", "O'Brien", "D’Angelo", "Smith-Jones", "J. R.", "李", "अमित", "Jose\u0301"])
def test_real_names_are_accepted(client, db, users, name):
    db.users.update_one({"username": "ann"}, {"$set": {"profile_completed": False}})
    headers = bearer(make_token("ann"))
    answer = client.post("/api/profile/", json={**PROFILE, "firstName": name}, headers=headers)
    assert answer.status_code in (200, 201), answer.json
    assert db.users.find_one({"username": "ann"})["profile"]["first_name"] == name


@pytest.mark.parametrize("name", ["", " ", "-", "Ann1", "<b>", "a@b", "😀", "a\nb"])
def test_other_things_are_not_names(name):
    assert not is_name(name)


@pytest.mark.parametrize("typed, name, found", [
    ("jose", "José", True), ("JOSÉ", "jose", True), ("nun", "Núñez", True), ("nguyen", "Nguyễn", True),
    ("李", "李", True), ("joe", "José", False), (".*", "José", False), ("[a", "Ann", False),
])
def test_accents_do_not_matter_in_search(typed, name, found):
    assert bool(re.search(search_pattern(typed), name, re.I)) is found
