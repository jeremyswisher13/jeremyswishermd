"""Build the one-page US Letter visit planner (Python 3, reportlab, pypdf).

Run from any directory with python3 scripts/build-patellar-visit-planner.py.
The existing site tagging helper supplies tagged reading order and a tagged link.
All dimensions below are points, measured from the page's top-left corner.
"""
from pathlib import Path
from datetime import datetime, timezone
import os
from tempfile import TemporaryDirectory

from pypdf import PdfReader
from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase.pdfmetrics import stringWidth

from tagged_pdf import SemanticPDF


ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "resources" / "patellar-tendon-visit-planner.pdf"
GUIDE = "jeremyswishermd.com/patellar-tendinopathy/"
W, H = letter
L, R = 38, W - 38
PINE, INK, MUTED = "#10294B", "#192E43", "#43566E"
RULE, IVORY, TINT = "#A3B4C7", "#F6F3EB", "#E8EFF6"
SANS, BOLD, SERIF = "Helvetica", "Helvetica-Bold", "Times-Roman"


def build(path):
    # Reproducible metadata, dated to this edition unless the build specifies otherwise.
    edition = datetime(2026, 12, 9, tzinfo=timezone.utc)
    os.environ.setdefault("SOURCE_DATE_EPOCH", str(int(edition.timestamp())))
    tags = SemanticPDF()
    c = tags.canvas(str(path), pagesize=letter, invariant=1, pageCompression=1)
    c.setCreator("Jeremy Swisher, MD | Sports Medicine")
    c.setTitle("Patellar tendon visit planner")
    c.setSubject("One week of activity and symptoms to discuss with a clinician")
    c.setAuthor("Jeremy Swisher, MD")

    def label(x, top, value, size=10.5, face=SANS, ink=INK, role="P"):
        c.setFont(face, size)
        c.setFillColor(HexColor(ink))
        with c.semantic(tags.element(role)):
            c.drawString(x, H - top, value)

    def rule(x1, y1, x2, y2, ink=RULE, width=0.55):
        c.setStrokeColor(HexColor(ink))
        c.setLineWidth(width)
        c.line(x1, H - y1, x2, H - y2)

    def area(x, y, width, height, fill):
        c.setFillColor(HexColor(fill))
        c.rect(x, H - y - height, width, height, stroke=0, fill=1)

    # Masthead. The light background is confined to small areas to conserve ink.
    area(L, 32, 4, 13, PINE)
    label(L + 12, 42, "JEREMY SWISHER, MD", 9.2, BOLD, PINE)
    issue = "SPORTS MEDICINE  /  VISIT PLANNER"
    label(R - stringWidth(issue, BOLD, 8.1), 42, issue, 8.1, BOLD, MUTED)
    rule(L, 55, R, 55, PINE, 0.8)
    label(L, 98, "Patellar tendon visit planner", 36, SERIF, PINE, "H1")
    label(L, 121, "Bring this sheet to your visit to discuss what your knee can tolerate and what you want to do next.", 10.9)

    # The same everyday task gives the patient a consistent reference each day.
    label(L, 154, "Week starting", 10, BOLD)
    rule(109, 156, 197, 156)
    label(218, 154, "My morning task", 10, BOLD)
    rule(303, 156, R, 156)
    label(218, 171, "Choose something you already do, such as walking down stairs.", 9.2, SANS, MUTED)

    label(L, 203, "My week", 21, SERIF, PINE, "H2")
    label(L, 221, "For each day, note the activity and amount, even on rest days. The next morning, describe how", 10.5)
    label(L, 235, "your usual task felt. A few words are enough, such as “sore on the first three steps.”", 10.5)
    headers = [
        (L, "Day", ""),
        (86, "Activity and amount", "Minutes, distance or sets"),
        (270, "During activity", "What did you feel?"),
        (393, "Next morning", "How did your usual task feel?"),
    ]
    table_top, header_h, row_h = 248, 36, 37
    row_top = table_top + header_h
    table_bottom = row_top + 7 * row_h
    area(L, table_top, R - L, header_h, TINT)
    rule(L, table_top, R, table_top, PINE, 0.8)
    for x, main, sub in headers:
        label(x + 8, table_top + 15, main, 10.2, BOLD, PINE)
        if sub:
            label(x + 8, table_top + 28, sub, 8.6, SANS, MUTED)
    for i in range(7):
        y = row_top + i * row_h
        rule(L, y, R, y)
        label(L + 9, y + 22, str(i + 1), 11, BOLD, MUTED)
    for x, _, _ in headers[1:]:
        rule(x, table_top + 4, x, table_bottom, RULE, 0.42)
    rule(L, table_bottom, R, table_bottom, PINE, 0.8)

    # Blank writing areas have about 1/3 inch between rules.
    for x, end, title, prompt in [
        (L, 290, "My goal", "What do you want to get back to doing?"),
        (311, R, "Questions for my clinician", "What would you like help deciding?"),
    ]:
        label(x, 574, title, 19, SERIF, PINE, "H2")
        label(x, 591, prompt, 9.8, SANS, MUTED)
        for y in (614, 638, 662):
            rule(x, y, end, y)

    area(L, 678, R - L, 57, IVORY)
    area(L, 678, 2.5, 57, PINE)
    label(L + 12, 695, "When to get urgent care", 11.2, BOLD, PINE, "H2")
    label(L + 12, 711, "After a sudden knee injury, seek urgent care if you cannot straighten the knee, cannot put weight", 10.1)
    label(L + 12, 725, "on it, or it swells rapidly. A hot, red, swollen knee with fever also needs urgent medical care.", 10.1)

    link_style = ParagraphStyle("link", fontName=SANS, fontSize=9.1, leading=12, textColor=HexColor(MUTED))
    link = tags.paragraph(f'Companion guide  /  <link href="https://{GUIDE}" color="{PINE}"><u>{GUIDE}</u></link>', link_style)
    _, height = link.wrap(R - L, 20)
    link.drawOn(c, L, H - 753 - height)
    c.showPage()
    c.save()
    tags.finish(path)

    reader = PdfReader(path)
    page = reader.pages[0]
    assert len(reader.pages) == 1 and tuple(map(float, page.mediabox)) == (0.0, 0.0, W, H)
    assert reader.trailer["/Root"]["/Lang"] == "en-US"
    assert reader.trailer["/Root"]["/MarkInfo"]["/Marked"]
    assert page["/Annots"][0].get_object()["/A"]["/URI"] == "https://" + GUIDE
    assert "Questions for my clinician" in page.extract_text()


if __name__ == "__main__":
    with TemporaryDirectory() as tmp:
        generated = Path(tmp) / OUT.name
        build(generated)
        OUT.write_bytes(generated.read_bytes())
    print(OUT)
