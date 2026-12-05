#!/usr/bin/env python3
import os
import smtplib
import ssl
import sys
from email.message import EmailMessage
from pathlib import Path

out_dir = Path(sys.argv[1] if len(sys.argv) > 1 else "outbox")
subject = (out_dir / "subject.txt").read_text(encoding="utf-8").strip()
html = (out_dir / "home-matches.html").read_text(encoding="utf-8").strip()
plain = (out_dir / "body.txt").read_text(encoding="utf-8").strip()
attachment_name = (out_dir / "attachment-name.txt").read_text(encoding="utf-8").strip()

username = os.environ.get("MAIL_USERNAME", "").strip()
password = os.environ.get("MAIL_PASSWORD", "").replace(" ", "").strip()
recipient = os.environ.get("MAIL_TO", username).strip()
host = os.environ.get("SMTP_HOST", "smtp.gmail.com")
port = int(os.environ.get("SMTP_PORT", "465"))

if not username or not password or not recipient:
    raise SystemExit("MAIL_USERNAME, MAIL_PASSWORD and MAIL_TO must be set.")

preview_html = f"""<p><strong>Entwurf zur Prüfung.</strong> Der HTML-Quelltext für MGVO liegt im Anhang <em>{attachment_name}</em>.</p>
<hr />
{html}
"""

preview_text = f"""Entwurf zur Prüfung. Der HTML-Quelltext für MGVO liegt im Anhang: {attachment_name}

------------------------------------------------------------

{plain}
"""

message = EmailMessage()
message["Subject"] = subject
message["From"] = username
message["To"] = recipient
message.set_content(preview_text)
message.add_alternative(preview_html, subtype="html")
message.add_attachment(
    html.encode("utf-8"),
    maintype="text",
    subtype="html",
    filename=attachment_name,
)

context = ssl.create_default_context()
with smtplib.SMTP_SSL(host, port, context=context, timeout=30) as smtp:
    smtp.login(username, password)
    smtp.send_message(message)

print(f"Entwurf an {recipient} gesendet: {subject}")
