"""The symbolic formula check: the real files pass, and every kind rejects a wrong formula."""

from __future__ import annotations

from pathlib import Path

import pytest

from app.content import cites, formulas

REAL = Path(__file__).parents[3] / "content"


def test_real_formula_files_pass() -> None:
    report = formulas.run(REAL)
    assert report.failures == []
    assert len(report.results) >= 280


def test_formula_ids_are_unique_and_well_formed() -> None:
    assert cites.run(REAL).errors == []


GOOD = [
    {"kind": "identity", "lhs": "sin(x)**2+cos(x)**2", "rhs": "1"},
    {"kind": "derivative", "of": "x**3", "wrt": "x", "equals": "3*x**2"},
    {"kind": "integral", "integrand": "2*x", "antiderivative": "x**2", "wrt": "x"},
    {"kind": "definite", "integrand": "x", "wrt": "x", "lower": "0", "upper": "2", "equals": "2"},
    {
        "kind": "sum",
        "term": "k",
        "index": "k",
        "lower": "1",
        "upper": "n",
        "equals": "n*(n+1)/2",
        "count": "n",
    },
    {"kind": "solutions", "equation": "x**2-5*x+6", "wrt": "x", "roots": ["2", "3"]},
    {"kind": "minimum", "expr": "(x-3)**2+1", "wrt": "x", "equals": "1"},
    {"kind": "limit", "of": "sin(x)/x", "var": "x", "to": "0", "equals": "1"},
    {
        "kind": "derived",
        "given": ["v = u + a*t", "s = u*t + a*t**2/2"],
        "eliminate": ["t"],
        "conclusion": "v**2 = u**2 + 2*a*s",
    },
    {
        "kind": "dimensions",
        "lhs": "E",
        "rhs": "m*v**2/2",
        "vars": {"E": "joule", "m": "kilogram", "v": "meter/second"},
    },
    {"kind": "value", "expr": "2*kilogram*(3*meter/second)**2/2", "to": "joule", "equals": 9},
    {"kind": "balanced", "reaction": "2Al + 3H2SO4 -> Al2(SO4)3 + 3H2"},
    {"kind": "molar_mass", "formula": "H2O", "equals": 18},
]
BAD = [
    {
        "kind": "derived",
        "given": ["v = u + a*t", "s = u*t + a*t**2/2"],
        "eliminate": ["t"],
        "conclusion": "v**2 = u**2 + a*s",
    },
    {
        "kind": "dimensions",
        "lhs": "E",
        "rhs": "m*v",
        "vars": {"E": "joule", "m": "kilogram", "v": "meter/second"},
    },
    {"kind": "value", "expr": "2*kilogram*(3*meter/second)**2/2", "to": "joule", "equals": 10},
    {"kind": "balanced", "reaction": "CH4 + O2 -> CO2 + H2O"},
    {"kind": "molar_mass", "formula": "H2O", "equals": 20},
    {"kind": "molar_mass", "formula": "Xx2", "equals": 20},
    {"kind": "identity", "lhs": "sin(x)**2+cos(x)**2", "rhs": "2"},
    {"kind": "identity", "lhs": "sin(x+y)", "rhs": "sin(x)+sin(y)"},
    {"kind": "derivative", "of": "x**3", "wrt": "x", "equals": "3*x**3"},
    {"kind": "integral", "integrand": "2*x", "antiderivative": "x**3", "wrt": "x"},
    {"kind": "definite", "integrand": "x", "wrt": "x", "lower": "0", "upper": "2", "equals": "3"},
    {
        "kind": "sum",
        "term": "k",
        "index": "k",
        "lower": "1",
        "upper": "n",
        "equals": "n*(n+2)/2",
        "count": "n",
    },
    {"kind": "solutions", "equation": "x**2-5*x+6", "wrt": "x", "roots": ["2", "4"]},
    {"kind": "minimum", "expr": "(x-3)**2+1", "wrt": "x", "equals": "0"},
    {"kind": "limit", "of": "sin(x)/x", "var": "x", "to": "0", "equals": "2"},
    {
        "kind": "identity",
        "lhs": "binomial(n,r)",
        "rhs": "binomial(n,r+1)",
        "integers": {"n": [1, 8], "r": [0, 7]},
        "where": "r < n",
    },
    {"kind": "identity", "lhs": "Matrix([[a,b],[c,d]]).det()", "rhs": "a*d+b*c"},
]


@pytest.mark.parametrize("check", GOOD)
def test_true_formula_passes(check: dict) -> None:
    assert formulas.run_check(check)


@pytest.mark.parametrize("check", BAD)
def test_wrong_formula_fails(check: dict) -> None:
    with pytest.raises(formulas.CheckError):
        formulas.run_check(check)


def test_unknown_kind_and_missing_field() -> None:
    with pytest.raises(formulas.CheckError):
        formulas.run_check({"kind": "magic"})
    with pytest.raises(formulas.CheckError):
        formulas.run_check({"kind": "derivative", "of": "x"})


def test_expression_with_dunder_is_refused() -> None:
    with pytest.raises(formulas.CheckError):
        formulas.run_check({"kind": "identity", "lhs": "__import__('os')", "rhs": "1"})
