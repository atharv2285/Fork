import pytest
from test_invariants import check_case

from forklab import library

hypothesis = pytest.importorskip("hypothesis")
given, settings, st = (
    hypothesis.given,
    hypothesis.settings,
    pytest.importorskip("hypothesis.strategies"),
)


@settings(max_examples=50, deadline=None)
@given(
    st.sampled_from(list(library().values())), st.integers(min_value=0, max_value=2**31)
)
def test_generated_schedules(spec, seed):
    check_case(spec, seed)
