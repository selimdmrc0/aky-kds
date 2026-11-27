import numpy as np
import pandas as pd

from src.labels import assign_label, derive_conditions

Y, N = 1.0, 2.0
COLS = ["MCQ053", "DIQ010", "KIQ022", "MCQ160L", "MCQ160B", "MCQ160C", "MCQ160D", "MCQ160E",
        "MCQ010", "MCQ035", "MCQ160P", "MCQ220", "MCQ160F", "MCQ160A", "MCQ160M"]


def person(**overrides):
    row = {c: N for c in COLS}
    row["MCQ035"] = np.nan  # astım yoksa sorulmaz
    row.update(overrides)
    return row


def run(*rows):
    q = pd.DataFrame(list(rows), index=range(1, len(rows) + 1))
    cond = derive_conditions(q)
    return cond, assign_label(cond)


def test_healthy_is_no_referral():
    cond, label = run(person())
    assert label[1] == "NO_REFERRAL"
    assert not cond.loc[1, "any_uncertain"]


def test_single_classes():
    cond, label = run(person(MCQ053=Y), person(DIQ010=Y), person(KIQ022=Y), person(MCQ160L=Y),
                      person(MCQ160D=Y), person(MCQ160P=Y), person(MCQ010=Y, MCQ035=Y))
    assert label.tolist() == ["HEMATOLOGY", "ENDOCRINOLOGY", "NEPHROLOGY", "GASTROENTEROLOGY",
                              "CARDIOLOGY", "PULMONOLOGY", "PULMONOLOGY"]


def test_past_asthma_is_not_pulmonology():
    _, label = run(person(MCQ010=Y, MCQ035=N))
    assert label[1] == "NO_REFERRAL"


def test_uncertain_answers():
    cond, _ = run(person(MCQ053=9.0), person(KIQ022=7.0), person(MCQ010=Y, MCQ035=np.nan))
    assert cond["any_uncertain"].all()


def test_cardio_yes_overrides_other_cardio_unknown():
    cond, label = run(person(MCQ160B=Y, MCQ160C=9.0))
    assert label[1] == "CARDIOLOGY"
    assert not cond.loc[1, "any_uncertain"]


def test_multi_label_and_exclusions():
    cond, label = run(person(DIQ010=Y, MCQ160B=Y), person(DIQ010=3.0), person(MCQ220=Y), person(MCQ160M=Y))
    assert cond.loc[1, "n_pos"] == 2 and pd.isna(label[1])
    # Öncelik sırası kuralında CARDIOLOGY > ENDOCRINOLOGY
    label_prio = assign_label(cond, multi_policy="priority")
    assert label_prio[1] == "CARDIOLOGY"
    assert cond.loc[2, "prediabetes"]
    assert cond.loc[3, "other_condition"] and cond.loc[4, "other_condition"]


def test_legacy_copd_harmonization():
    # MCQ160P olmadan MCQ160G/K/O sütunları ile (2013-2016 uyumu)
    def legacy(**overrides):
        row = person(**overrides)
        row.pop("MCQ160P", None)
        row.update({"MCQ160G": N, "MCQ160K": N, "MCQ160O": N})
        row.update(overrides)
        return row

    cond, label = run(
        legacy(),
        legacy(MCQ160G=Y),
        legacy(MCQ160K=Y),
        legacy(MCQ160O=Y),
        legacy(MCQ160G=Y, MCQ160K=9.0),
        legacy(MCQ160K=9.0),
    )
    assert label.loc[1] == "NO_REFERRAL" and not cond.loc[1, "any_uncertain"]
    assert label.loc[2] == "PULMONOLOGY"
    assert label.loc[3] == "PULMONOLOGY"
    assert label.loc[4] == "PULMONOLOGY"
    assert label.loc[5] == "PULMONOLOGY" and not cond.loc[5, "any_uncertain"]
    assert cond.loc[6, "any_uncertain"]

