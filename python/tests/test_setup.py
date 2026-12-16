"""Smoke test: checks that pytest finds the algorithms package."""

import algorithms


def test_package_importable():
    assert algorithms.__doc__
