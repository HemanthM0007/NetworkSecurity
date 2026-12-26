from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(channel="msedge", headless=True)
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    errs = []
    reqs = []
    page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    page.on("response", lambda r: reqs.append(f"{r.status} {r.url}") if r.status >= 400 else None)

    page.goto("http://127.0.0.1:8090", wait_until="networkidle")

    page.click("#step-2")
    assert "Port Security enabled on Fa0/16" in page.inner_text("#event-banner")

    page.click("#step-3")
    assert "0050.56cc.3016" in page.inner_text("#cli-output")

    page.click("#step-4")
    assert "ERR-DISABLED" in page.inner_text("#pill-p16")
    assert "Violations: 1" in page.inner_text("#pill-violations")

    page.click('button[data-cmd="show port-security"]')
    assert "Shutdown" in page.inner_text("#cli-output")

    page.click("#step-5")
    assert "Secured (1/1 MAC)" in page.inner_text("#pill-p16")

    page.click("#btn-ping")
    assert "ICMP Echo Reply" in page.inner_text("#event-banner")

    assert not errs, f"Console errors: {errs}"
    assert not reqs, f"HTTP errors: {reqs}"
    print("BROWSER E2E PASSED WITH ZERO ERRORS!")
    browser.close()
