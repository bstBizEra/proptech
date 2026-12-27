"""WP-0143: a profile phone must look like a phone number; one stored before the rule still loads."""

import uuid

import pytest
from pydantic import ValidationError

from proptech_api.profile.schemas import Person, PersonIn


@pytest.mark.parametrize("phone", ["020 5555 1234", "+856 20 5555 1234", "(021) 123-456"])
def test_phone_numbers_as_people_write_them_are_kept(phone):
    assert PersonIn(name_lo="ນ້ອຍ", phone=phone).phone == phone


@pytest.mark.parametrize("phone", ["abc123", "12345", "+856 20 5555 1234 9999", "020-ABC"])
def test_a_phone_that_is_not_a_number_is_refused(phone):
    with pytest.raises(ValidationError, match="phone"):
        PersonIn(name_lo="ນ້ອຍ", phone=phone)


def test_blank_phone_becomes_none():
    assert PersonIn(name_lo="ນ້ອຍ", phone="   ").phone is None


def test_a_phone_stored_before_the_rule_still_loads():
    p = Person(name_lo="ນ້ອຍ", phone="abc123", party_id=uuid.uuid4(), verification_level="BASIC")
    assert p.phone == "abc123"
