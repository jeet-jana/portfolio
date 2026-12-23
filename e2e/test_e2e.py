"""Browser test of the whole app. It builds its own throwaway database and servers.

    cd frontend && npm run build && cd ..
    pip install playwright && playwright install chromium
    python e2e/test_e2e.py
"""

import os
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

from PIL import Image, ImageDraw
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
TMP = Path(tempfile.mkdtemp(prefix="portfolio-e2e-"))
SHOTS = Path(os.environ.get("E2E_SHOTS", TMP / "shots"))
SHOTS.mkdir(parents=True, exist_ok=True)
API, WEB = "http://127.0.0.1:8765", "http://127.0.0.1:4173"
PASSWORD = "e2e-initial-password"
ENV = {
    **os.environ, "DATABASE_URL": f"sqlite:///{TMP}/e2e.db", "UPLOAD_DIR": str(TMP / "uploads"),
    "ADMIN_USERNAME": "admin", "ADMIN_INITIAL_PASSWORD": PASSWORD, "ENVIRONMENT": "development",
    "STORAGE_BACKEND": "local", "COOKIE_SECURE": "false", "BACKEND_URL": API,
}
passed = []


def check(label):
    passed.append(label)
    print("PASS", label, flush=True)


def wait_for(url):
    for _ in range(100):
        try:
            urllib.request.urlopen(url, timeout=1)
            return
        except Exception:
            time.sleep(0.2)
    raise RuntimeError(f"{url} did not start")


def start_api():
    subprocess.run([sys.executable, "-m", "alembic", "upgrade", "head"], cwd=ROOT / "backend", env=ENV,
                   check=True, capture_output=True)
    proc = subprocess.Popen([sys.executable, "-m", "uvicorn", "app.main:app", "--port", "8765"],
                            cwd=ROOT / "backend", env=ENV, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    wait_for(f"{API}/api/health")
    return proc


def picture(name, shade):
    img = Image.new("RGB", (900, 600), (shade, shade + 4, shade + 10))
    ImageDraw.Draw(img).ellipse((250, 100, 650, 500), outline=(220, 222, 228), width=14)
    path = TMP / f"{name}.png"
    img.save(path)
    return str(path)


def toast(page, text):
    expect(page.get_by_role("status").filter(has_text=text).last).to_be_visible()


def nav(page, label):
    page.get_by_role("navigation", name="Admin").get_by_role("link", name=label).click()
    expect(page.get_by_role("heading", level=1)).to_be_visible()


def no_horizontal_scroll(page, where):
    over = page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
    assert over <= 0, f"{where} overflows horizontally by {over}px"


def run(browser):
    api_proc = start_api()
    errors = []
    ctx = browser.new_context(viewport={"width": 1366, "height": 860})
    admin = ctx.new_page()
    admin.on("pageerror", lambda e: errors.append(str(e)))
    public = browser.new_page(viewport={"width": 1366, "height": 860})
    public.on("pageerror", lambda e: errors.append(str(e)))

    # Empty public site
    public.goto(WEB)
    for text in ("This portfolio is being set up", "No skills listed yet", "No projects published yet", "No upcoming ideas yet"):
        expect(public.get_by_text(text)).to_be_visible()
    public.screenshot(path=SHOTS / "empty-home.png")
    check("public site starts empty with empty states")

    # Guarded routes, bad and good login
    for path in ("", "/projects", "/messages", "/account"):
        admin.goto(f"{WEB}/admin{path}")
        expect(admin).to_have_url(f"{WEB}/admin/login")
    check("3 admin routes require authentication")
    admin.get_by_label("Username").fill("admin")
    admin.get_by_label("Password", exact=True).fill("wrong-password")
    admin.get_by_role("button", name="Sign in").click()
    expect(admin.get_by_text("Incorrect username or password")).to_be_visible()
    check("2 incorrect credentials rejected")
    admin.get_by_label("Password", exact=True).fill(PASSWORD)
    admin.get_by_role("button", name="Show password").click()
    admin.get_by_role("button", name="Sign in").click()
    expect(admin.get_by_role("heading", name="Account settings")).to_be_visible()  # back to the requested page
    nav(admin, "Overview")
    check("1 admin login works")

    # Profile + picture
    admin.get_by_role("link", name="Change it now").click()
    expect(admin.get_by_role("heading", name="Account settings")).to_be_visible()
    nav(admin, "Profile Settings")
    admin.get_by_label("Choose picture").set_input_files(picture("me", 50))
    expect(admin.get_by_alt_text("Preview of me.png")).to_be_visible()
    admin.get_by_role("button", name="Upload picture").click()
    toast(admin, "Profile picture saved")
    admin.get_by_label("Name", exact=True).fill("Test Person")
    admin.get_by_label("Professional title").fill("Machine learning developer")
    admin.get_by_label("Short introduction").fill("Temporary text used only by the automated test.")
    admin.get_by_label("About me").fill("About text from the automated test.")
    admin.get_by_label("Career objectives").fill("Objective from the automated test.")
    admin.get_by_label("Current learning interests").fill("Alpha, Beta")
    admin.get_by_label("Public email address").fill("test@example.com")
    admin.get_by_label("GitHub URL").fill("not a url")
    admin.get_by_role("button", name="Save profile").click()
    expect(admin.get_by_text("Enter a full URL")).to_be_visible()
    admin.get_by_label("GitHub URL").fill("https://github.com/example")
    admin.get_by_label("LinkedIn URL").fill("https://linkedin.com/in/example")
    admin.get_by_role("button", name="Add education").click()
    admin.get_by_label("Degree or course").fill("Test degree")
    admin.get_by_label("Institution").fill("Test institution")
    admin.get_by_role("button", name="Save profile").click()
    toast(admin, "Profile saved")
    admin.get_by_label("Choose replacement").set_input_files(picture("me2", 70))
    admin.get_by_role("button", name="Upload picture").click()
    toast(admin, "Profile picture saved")
    admin.get_by_role("button", name="Delete picture").click()
    admin.get_by_role("dialog").get_by_role("button", name="Delete").click()
    toast(admin, "Profile picture deleted")
    admin.get_by_label("Choose picture").set_input_files(picture("me3", 60))
    admin.get_by_role("button", name="Upload picture").click()
    toast(admin, "Profile picture saved")
    check("11 profile picture upload, replace and delete")

    # Social links
    nav(admin, "Social Links")
    admin.get_by_role("button", name="Save links").click()
    toast(admin, "Links saved")
    admin.get_by_label("Label").fill("Kaggle")
    admin.get_by_label("URL", exact=True).fill("https://kaggle.com/example")
    admin.get_by_role("button", name="Add link").click()
    toast(admin, "Link added")
    admin.get_by_label("Label").first.fill("Kaggle profile")
    admin.get_by_role("button", name="Update").click()
    toast(admin, "Link updated")
    check("social links add and edit")

    # Skills
    nav(admin, "Manage Skills")
    for name in ("Group one", "Group two"):
        admin.get_by_label("New category name").fill(name)
        admin.get_by_role("button", name="Add category").click()
        expect(admin.get_by_label(f"Name of category {name}")).to_be_visible()
    admin.get_by_role("button", name="Move category Group two up").click()
    toast(admin, "Order saved")
    for name in ("Skill A", "Skill B", "Skill C"):
        admin.get_by_role("button", name="Add skill").first.click()
        dialog = admin.get_by_role("dialog")
        dialog.get_by_label("Skill name").fill(name)
        dialog.get_by_label("Category").select_option(label="Group one")
        dialog.get_by_label("Proficiency").fill("70")
        if name == "Skill A":
            dialog.get_by_label("Choose icon").set_input_files(picture("icon", 90))
        dialog.get_by_role("button", name="Add skill").click()
        expect(admin.get_by_role("dialog")).to_have_count(0)
    admin.get_by_role("button", name="Move Skill B up").click()
    toast(admin, "Order saved")
    admin.get_by_role("button", name="Edit Skill A").click()
    admin.get_by_role("dialog").get_by_label("Proficiency").fill("85")
    admin.get_by_role("dialog").get_by_role("button", name="Save changes").click()
    toast(admin, "Skill updated")
    admin.get_by_role("button", name="Delete Skill C").click()
    admin.get_by_role("dialog").get_by_role("button", name="Delete").click()
    toast(admin, "Skill deleted")
    group = admin.get_by_label("Name of category Group two")
    group.fill("Group renamed")
    group.press("Enter")
    toast(admin, "Category renamed")
    admin.get_by_role("button", name="Delete category Group renamed").click()
    admin.get_by_role("dialog").get_by_role("button", name="Delete").click()
    toast(admin, "Category deleted")
    check("9 skills and categories: add, edit, delete, reorder, icon")

    # Projects
    nav(admin, "Manage Projects")
    admin.get_by_role("button", name="Add project").click()
    dialog = admin.get_by_role("dialog")
    dialog.get_by_role("button", name="Create project").click()
    expect(dialog.get_by_text("at least 1 character").first).to_be_visible()
    dialog.get_by_label("Project name").fill("Test project")
    dialog.get_by_label("Description").fill("Created by the automated test.")
    dialog.get_by_label("Category").fill("Test category")
    dialog.get_by_label("Technologies").fill("Python, FastAPI")
    dialog.get_by_label("GitHub repository URL").fill("https://github.com/example/repo")
    dialog.get_by_label("Live deployment URL").fill("https://example.com")
    dialog.get_by_label("Choose images").set_input_files([picture("one", 30), picture("two", 80)])
    expect(dialog.get_by_alt_text("Preview of two.png")).to_be_visible()
    dialog.get_by_role("button", name="Create project").click()
    toast(admin, "Project created")
    expect(admin.get_by_role("dialog")).to_have_count(0)
    check("5 project creation")
    admin.get_by_role("button", name="Edit Test project").click()
    dialog = admin.get_by_role("dialog")
    dialog.get_by_role("button", name="Use image 2 as cover").click()
    toast(admin, "Cover updated")
    dialog.get_by_role("button", name="Delete image 2").click()
    admin.get_by_role("dialog", name="Delete this image?").get_by_role("button", name="Delete").click()
    toast(admin, "Image deleted")
    dialog.get_by_label("Choose images").set_input_files(picture("three", 45))
    dialog.get_by_label("Project name").fill("Edited project")
    dialog.get_by_role("button", name="Save changes").click()
    toast(admin, "Project updated")
    expect(admin.get_by_role("dialog")).to_have_count(0)
    check("6 project editing")
    check("8 project image upload, cover and delete")

    # Ideas
    nav(admin, "Upcoming Project Ideas")
    admin.get_by_role("button", name="Add idea").click()
    dialog = admin.get_by_role("dialog")
    dialog.get_by_label("Idea name").fill("Test idea")
    dialog.get_by_label("Description").fill("An idea from the automated test.")
    dialog.get_by_label("Technologies").fill("ROS")
    dialog.get_by_label("Choose cover").set_input_files(picture("cover", 55))
    dialog.get_by_role("button", name="Add idea").click()
    toast(admin, "Idea added")
    expect(admin.get_by_role("dialog")).to_have_count(0)
    admin.get_by_role("button", name="Edit Test idea").click()
    admin.get_by_role("dialog").get_by_label("Development status").select_option("planning")
    admin.get_by_role("dialog").get_by_role("button", name="Save changes").click()
    toast(admin, "Idea updated")
    expect(admin.get_by_role("dialog")).to_have_count(0)
    admin.get_by_role("button", name="Hide Test idea").click()
    toast(admin, "Idea hidden")
    public.reload()
    expect(public.get_by_text("No upcoming ideas yet")).to_be_visible()
    admin.get_by_role("button", name="Publish Test idea").click()
    toast(admin, "Idea published")
    check("10 ideas add, edit, hide, publish")

    # Public reflects the changes
    public.reload()
    expect(public.get_by_role("heading", name="Test Person")).to_be_visible()
    for text in ("About text from the automated test.", "Test degree", "Edited project", "Test idea", "Planning", "85%"):
        expect(public.get_by_text(text).first).to_be_visible()
    expect(public.get_by_role("link", name="Kaggle profile")).to_be_visible()
    expect(public.get_by_text("Skill C")).to_have_count(0)
    public.wait_for_function("[...document.images].every(i => { i.loading='eager'; return i.complete && i.naturalWidth > 0 })")
    check("12 public portfolio updates after admin changes")

    # Every navigation item and hero button
    for label, anchor in (("About", "about"), ("Skills", "skills"), ("Projects", "projects"),
                          ("Upcoming Ideas", "ideas"), ("Contact", "contact"), ("Home", "home")):
        public.get_by_role("navigation", name="Main").get_by_role("link", name=label).click()
        public.wait_for_function(
            f"(() => {{ const r = document.getElementById('{anchor}').getBoundingClientRect(); "
            "return r.top < innerHeight * .5 && r.bottom > 100 })()")
    for button, anchor in (("View Projects", "projects"), ("Contact Me", "contact")):
        public.get_by_role("navigation", name="Main").get_by_role("link", name="Home").click()
        public.wait_for_function("scrollY < 20")
        public.get_by_role("button", name=button).click()
        public.wait_for_function(f"document.getElementById('{anchor}').getBoundingClientRect().top < innerHeight * .6")
    public.get_by_role("button", name="Test category").click()
    expect(public.get_by_role("heading", name="Edited project")).to_be_visible()
    public.get_by_role("link", name="View details of Edited project").click()
    expect(public.get_by_role("heading", level=1, name="Edited project")).to_be_visible()
    public.get_by_role("button", name="Show image 2").click()
    public.get_by_role("button", name="Enlarge image").click()
    public.keyboard.press("Escape")
    expect(public.get_by_role("dialog")).to_have_count(0)
    public.screenshot(path=SHOTS / "detail.png")
    public.get_by_role("link", name="All projects").click()
    expect(public).to_have_url(f"{WEB}/#projects")
    public.get_by_role("link", name="Admin Login").click()
    expect(public.get_by_role("heading", name="Admin sign in")).to_be_visible()
    public.get_by_role("link", name="Back to portfolio").click()
    check("15 navigation links, hero buttons, filter, detail page")

    # Contact form
    public.get_by_role("button", name="Send message").click()
    expect(public.get_by_text("Enter your name.")).to_be_visible()
    public.get_by_label("Your name").fill("A Visitor")
    public.get_by_label("Email", exact=True).fill("visitor@example.com")
    public.get_by_label("Subject").fill("Hello there")
    public.get_by_label("Message").fill("This message came from the browser test.")
    public.get_by_role("button", name="Send message").click()
    expect(public.get_by_text("Message received")).to_be_visible()
    check("13 contact form validates and submits")
    nav(admin, "Contact Messages")
    admin.get_by_role("button", name="Hello there").click()
    expect(admin.get_by_text("This message came from the browser test.")).to_be_visible()
    expect(admin.get_by_text("0 unread")).to_be_visible()
    admin.get_by_role("button", name="Mark as unread").click()
    expect(admin.get_by_text("1 unread")).to_be_visible()
    admin.get_by_label("Search messages").fill("nothing-matches")
    expect(admin.get_by_text("No matching messages")).to_be_visible()
    admin.get_by_label("Search messages").fill("visitor")
    expect(admin.get_by_role("link", name="Reply to A Visitor by email")).to_have_attribute("href", "mailto:visitor@example.com?subject=Re%3A%20Hello%20there")
    check("14 messages appear; read state and search work")

    nav(admin, "Overview")
    for label, value in (("Total projects", "1"), ("Total skills", "2"), ("Upcoming ideas", "1"), ("Contact messages", "1")):
        expect(admin.get_by_test_id(label)).to_have_text(value)
    admin.screenshot(path=SHOTS / "admin-overview.png")
    admin.get_by_role("button", name="Collapse sidebar").click()
    admin.get_by_role("button", name="Expand sidebar").click()
    check("overview shows real counts; sidebar collapses")

    # Responsive layouts
    for name, width, height in (("mobile", 375, 812), ("tablet", 820, 1180), ("desktop", 1440, 900)):
        public.set_viewport_size({"width": width, "height": height})
        public.goto(WEB)
        expect(public.get_by_role("heading", name="Test Person")).to_be_visible()
        public.evaluate("document.documentElement.style.scrollBehavior='auto'")
        for y in range(0, public.evaluate("document.body.scrollHeight"), 400):
            public.evaluate(f"scrollTo(0,{y})")
            public.wait_for_timeout(60)
        public.evaluate("scrollTo(0,0)")
        public.wait_for_timeout(1200)
        no_horizontal_scroll(public, f"home {name}")
        public.screenshot(path=SHOTS / f"home-{name}-top.png")
        public.screenshot(path=SHOTS / f"home-{name}-full.png", full_page=True)
        if width < 1024:
            public.get_by_role("button", name="Open menu").click()
            public.get_by_role("navigation", name="Mobile").get_by_role("link", name="Contact").click()
            public.wait_for_function("document.getElementById('contact').getBoundingClientRect().top < innerHeight * .6")
        admin.set_viewport_size({"width": width, "height": height})
        for path in ("", "/projects", "/skills", "/ideas", "/profile", "/social", "/messages", "/account"):
            admin.goto(f"{WEB}/admin{path}")
            expect(admin.get_by_role("heading", level=1)).to_be_visible()
            admin.wait_for_timeout(350)
            no_horizontal_scroll(admin, f"admin{path} {name}")
            if name == "mobile" and path in ("/skills", "/profile"):
                admin.screenshot(path=SHOTS / f"admin{path[1:]}-mobile.png")
        if width < 1024:
            admin.get_by_role("button", name="Open menu").click()
            nav(admin, "Manage Projects")
    check("17 mobile, tablet and desktop without horizontal scroll; mobile menus work")

    # Persistence across a backend restart
    api_proc.terminate()
    api_proc.wait()
    api_proc = start_api()
    public.reload()
    expect(public.get_by_role("heading", name="Test Person")).to_be_visible()
    expect(public.get_by_text("Edited project")).to_be_visible()
    admin.reload()
    expect(admin.get_by_role("heading", level=1)).to_be_visible()
    check("18 data and session persist after restart")

    # Deletions
    admin.set_viewport_size({"width": 1366, "height": 860})
    for section, target, message in (("Manage Projects", "Delete Edited project", "Project deleted"),
                                     ("Upcoming Project Ideas", "Delete Test idea", "Idea deleted"),
                                     ("Contact Messages", "Delete message from A Visitor", "Message deleted"),
                                     ("Social Links", "Delete Kaggle profile", "Link deleted")):
        nav(admin, section)
        admin.get_by_role("button", name=target).click()
        admin.get_by_role("dialog").get_by_role("button", name="Cancel").click()
        expect(admin.get_by_role("dialog")).to_have_count(0)
        admin.get_by_role("button", name=target).click()
        admin.get_by_role("dialog").get_by_role("button", name="Delete").click()
        toast(admin, message)
    public.reload()
    expect(public.get_by_text("No projects published yet")).to_be_visible()
    check("7 deletion with confirmation (project, idea, message, link)")

    # Password change and logout
    nav(admin, "Account Settings")
    admin.get_by_label("Current password").fill(PASSWORD)
    admin.get_by_label("New password (10+ characters)").fill("a-new-e2e-password")
    admin.get_by_label("Repeat new password").fill("a-new-e2e-password")
    admin.get_by_role("button", name="Change password").click()
    toast(admin, "Password changed")
    admin.get_by_role("navigation", name="Admin").get_by_role("button", name="Logout").click()
    expect(admin.get_by_role("heading", name="Admin sign in")).to_be_visible()
    admin.goto(f"{WEB}/admin/projects")
    expect(admin).to_have_url(f"{WEB}/admin/login")
    admin.get_by_label("Username").fill("admin")
    admin.get_by_label("Password", exact=True).fill("a-new-e2e-password")
    admin.get_by_role("button", name="Sign in").click()
    expect(admin.get_by_role("heading", name="Manage projects")).to_be_visible()
    check("4 logout; password change takes effect")

    assert not errors, errors
    check("no uncaught JavaScript errors")
    api_proc.terminate()


if __name__ == "__main__":
    web = subprocess.Popen(["npx", "vite", "preview", "--host", "127.0.0.1", "--strictPort"], cwd=ROOT / "frontend",
                           env=ENV, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
    try:
        wait_for(WEB)
        with sync_playwright() as p:
            browser = p.chromium.launch()
            expect.set_options(timeout=7000)
            run(browser)
            browser.close()
        print(f"\nAll {len(passed)} checks passed. Screenshots: {SHOTS}")
    finally:
        os.killpg(web.pid, 15)
        subprocess.run("pkill -f 'uvicorn app.main:app --port 8765'", shell=True)
