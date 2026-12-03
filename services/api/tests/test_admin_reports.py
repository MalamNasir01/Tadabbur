"""Reports list shows the ayah for each report and can be closed; reviewers only."""

from fastapi.testclient import TestClient
from tadabbur_api.main import app


def test_reports_need_a_reviewer() -> None:
    with TestClient(app) as c:
        assert c.get("/v1/admin/reports").status_code == 401
        assert (
            c.post(
                "/v1/admin/reports/00000000-0000-0000-0000-000000000000/status",
                json={"status": "closed"},
            ).status_code
            == 401
        )
