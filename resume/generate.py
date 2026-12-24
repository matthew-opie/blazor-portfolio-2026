"""Generate the website résumé with WeasyPrint."""
from pathlib import Path

from weasyprint import HTML

root = Path(__file__).resolve().parents[1]
source = Path(__file__).with_name("Matthew_Opie_Resume.html")
HTML(filename=str(source)).write_pdf(root / "wwwroot/documents/resume.pdf")
