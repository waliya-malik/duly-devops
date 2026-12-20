"""End-to-end tests: Playwright opens a real browser and uses the website like a person would.

Run against the live server:   pytest tests/e2e --base-url http://<server-ip>
Run against your laptop:       pytest tests/e2e --base-url http://localhost:8080
"""
import re
import uuid

from playwright.sync_api import Page, expect


def add_task(page: Page, title: str | None = None) -> str:
    """Add a task (no due date) on the dashboard and show it in the "Anytime" tab."""
    title = title or f"E2E check {uuid.uuid4().hex[:6]}"  # unique, so test runs never clash
    page.goto("")  # "" = the --base-url itself
    # get_by_role only sees visible elements; the hidden "Tasks" screen has a second, identical form
    page.get_by_role("textbox", name="What needs doing?").fill(title)
    page.get_by_role("button", name="Add task").click()
    # Tasks without a due date are listed under the "Anytime" tab
    page.get_by_role("button", name=re.compile(r"^Anytime")).click()
    expect(page.get_by_role("checkbox", name=f"Done: {title}")).to_be_visible()
    return title


def row_of(page: Page, title: str):
    return page.get_by_role("listitem").filter(has=page.get_by_role("checkbox", name=f"Done: {title}"))


def test_page_loads(page: Page):
    page.goto("")
    expect(page).to_have_title(re.compile("Duly"))
    expect(page.get_by_role("button", name="Add task")).to_be_visible()


def test_add_complete_and_delete_task(page: Page):
    title = add_task(page)

    page.get_by_role("checkbox", name=f"Done: {title}").check()
    # A finished task moves to the "Done" tab
    page.get_by_role("button", name=re.compile(r"^Done")).click()
    expect(page.get_by_role("checkbox", name=f"Done: {title}")).to_be_checked()

    page.get_by_role("button", name=f"Delete {title}").click()
    expect(page.get_by_role("checkbox", name=f"Done: {title}")).to_have_count(0)


def test_worker_sends_reminder(page: Page):
    """Proves the whole chain works: API -> Redis queue -> worker -> database -> website."""
    title = add_task(page)
    expect(row_of(page, title).get_by_text("Reminder sent")).to_be_visible(timeout=20_000)
    row_of(page, title).get_by_role("button", name=f"Delete {title}").click()  # clean up


def test_security_headers(page: Page):
    """The website must send security headers that block clickjacking and injected scripts."""
    response = page.goto("")
    headers = response.headers
    assert "default-src 'self'" in headers.get("content-security-policy", "")
    assert headers.get("x-frame-options") == "DENY"
    assert headers.get("x-content-type-options") == "nosniff"
    assert not any(ch.isdigit() for ch in headers.get("server", ""))  # no nginx version leak


def test_metrics_not_public(page: Page):
    """/metrics is for Prometheus inside the cluster only, never on the public website."""
    response = page.request.get("metrics")
    assert "tasks_created_total" not in response.text()


def test_html_in_title_is_not_executed(page: Page):
    """A task title containing HTML must show as text, never run as code (XSS check)."""
    payload = f'<img src=x onerror="window.__xss=1"> xss {uuid.uuid4().hex[:6]}'
    add_task(page, payload)
    expect(row_of(page, payload).get_by_text(payload)).to_be_visible()
    assert page.evaluate("window.__xss") is None
    row_of(page, payload).get_by_role("button", name=f"Delete {payload}").click()  # clean up
