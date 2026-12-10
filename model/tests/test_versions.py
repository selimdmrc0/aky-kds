from service.predictor import check_library_versions


def test_version_check_detects_mismatch(monkeypatch):
    installed = {"scikit-learn": "1.10.0", "xgboost": "3.4.1", "shap": "0.54.1"}
    monkeypatch.setattr("service.predictor.version", lambda name: installed[name])
    meta = {"library_versions": {"scikit_learn": "1.9.1", "xgboost": "3.4.1", "shap": "0.54.1"}}
    problems = check_library_versions(meta)
    assert len(problems) == 1
    assert "scikit-learn" in problems[0] and "1.9.1" in problems[0] and "1.10.0" in problems[0]


def test_version_check_passes_when_equal(monkeypatch):
    installed = {"scikit-learn": "1.9.1", "xgboost": "3.4.1", "shap": "0.54.1"}
    monkeypatch.setattr("service.predictor.version", lambda name: installed[name])
    meta = {"library_versions": {"scikit_learn": "1.9.1", "xgboost": "3.4.1", "shap": "0.54.1"}}
    assert check_library_versions(meta) == []


def test_version_check_ignores_missing_metadata():
    assert check_library_versions({}) == []
