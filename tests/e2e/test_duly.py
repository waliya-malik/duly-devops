"""End-to-end tests: Playwright opens a real browser and uses the website like a person would.

Run against the live server:   pytest tests/e2e --base-url http://<server-ip>
Run against your laptop:       pytest tests/e2e --base-url http://localhost:8080
"""
import re
import uuid

from playwright.sync_api import Page, expect


def add_task(page: Page) -> str:
    title = f"E2E check {uuid.uuid4().hex[:6]}"  # unique, so test runs never clash
    page.goto("")  # "" = the --base-url itself
    page.get_by_label("What needs doing?").fill(title)
    page.get_by_role("button", name="Add task").click()
    expect(page.get_by_text(title).first).to_be_visible()
    return title


def test_page_loads(page: Page):
    page.goto("")  # "" = the --base-url itself
    expect(page).to_have_title(re.compile("Duly"))
    expect(page.get_by_role("button", name="Add task")).to_be_visible()


def test_add_complete_and_delete_task(page: Page):
    title = add_task(page)

    page.get_by_role("checkbox", name=f"Done: {title}").check()
    expect(page.get_by_role("checkbox", name=f"Done: {title}")).to_be_checked()

    page.get_by_role("button", name=f"Delete {title}").click()
    expect(page.get_by_role("checkbox", name=f"Done: {title}")).to_have_count(0)


def test_worker_sends_reminder(page: Page):
    """Proves the whole chain works: API -> Redis queue -> worker -> database -> website."""
    title = add_task(page)
    row = page.get_by_role("listitem").filter(has=page.get_by_role("checkbox", name=f"Done: {title}"))
    expect(row.get_by_role("img", name="Reminder sent")).to_be_visible(timeout=20_000)
    row.get_by_role("button", name=f"Delete {title}").click()  # clean up
