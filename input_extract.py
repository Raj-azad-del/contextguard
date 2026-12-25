"""Extract editable claim text from screenshots and public article links."""
import base64
import binascii
from contextlib import closing
from functools import lru_cache
import http.client
import io
import ipaddress
import re
import socket
import sys
from pathlib import Path
from urllib.parse import urljoin, urlsplit
from urllib.error import HTTPError
from urllib.request import HTTPRedirectHandler, Request, build_opener, getproxies

MAX_IMAGE_BYTES = 4 * 1024 * 1024
MAX_PAGE_BYTES = 2 * 1024 * 1024
MAX_PIXELS = 16_000_000
MAX_CLAIM = 500


def clean(text):
    return re.sub(r"\s+", " ", text).strip()


@lru_cache(maxsize=1)
def ocr_engine():
    local_packages = Path(__file__).resolve().parent / ".ocr-deps"
    if local_packages.is_dir():
        sys.path.append(str(local_packages))
    from rapidocr_onnxruntime import RapidOCR
    return RapidOCR()


def screenshot_claim(raw):
    """Suggest an editable claim while retaining the raw OCR separately."""
    text = clean(raw)
    header = re.search(
        r"\b(?:[I|]\s*)?reading time:\s*\d+\s*(?:min(?:utes?)?)(?:\s*\(\d+\s+words?\))?\s*",
        text, re.I,
    )
    if header and header.start() < 250 and re.search(r"\bnews release\b", text[:header.start()], re.I):
        text = text[header.end():].lstrip("| ")
    limited = text[:MAX_CLAIM]
    if len(text) > MAX_CLAIM:
        ends = list(re.finditer(r"[.!?](?=\s|$)", limited))
        if ends and ends[-1].end() >= 40:
            limited = limited[:ends[-1].end()]
    return limited.strip()


def screenshot_text(encoded):
    import numpy as np
    from PIL import Image, UnidentifiedImageError

    if not isinstance(encoded, str) or len(encoded) > 4 * ((MAX_IMAGE_BYTES + 2) // 3):
        raise ValueError("Choose an image no larger than 4 MB.")
    try:
        raw = base64.b64decode(encoded, validate=True)
        if len(raw) > MAX_IMAGE_BYTES:
            raise ValueError("Choose an image no larger than 4 MB.")
        with Image.open(io.BytesIO(raw), formats=["PNG", "JPEG", "WEBP"]) as image:
            if image.width * image.height > MAX_PIXELS:
                raise ValueError("Use a screenshot under 16 megapixels.")
            pixels = np.asarray(image.convert("RGB"))
    except (binascii.Error, UnidentifiedImageError, Image.DecompressionBombError, OSError) as error:
        raise ValueError("Choose a readable PNG, JPEG, or WebP screenshot.") from error
    engine = ocr_engine()
    lines, _ = engine(pixels)
    if not lines:
        raise ValueError("No readable text was found in the screenshot.")
    boxes = []
    for polygon, text, _ in lines:
        xs, ys = zip(*polygon)
        boxes.append((int(min(xs)), int(min(ys)), int(max(xs)), int(max(ys)), text))
    rows = []
    for box in sorted(boxes, key=lambda item: item[1]):
        top, bottom = box[1], box[3]
        if rows and top < rows[-1][0][3] - (bottom - top) / 2:
            rows[-1].append(box)
        else:
            rows.append([box])
    output = []
    for row in rows:
        row.sort()
        groups = []
        for box in row:
            if groups and box[0] - groups[-1][-1][2] < (box[3] - box[1]) / 2:
                groups[-1].append(box)
            else:
                groups.append([box])
        for group in groups:
            if len(group) == 1:
                output.append(group[0][4])
                continue
            left = max(0, min(box[0] for box in group) - 4)
            top = max(0, min(box[1] for box in group) - 4)
            right = max(box[2] for box in group) + 4
            bottom = max(box[3] for box in group) + 4
            corrected, _ = engine.text_recognizer([pixels[top:bottom, left:right]])
            text, score = corrected[0]
            output.append(text if score >= 0.5 else " ".join(box[4] for box in group))
    return clean(" ".join(output))


def public_connection(parts):
    host = parts.hostname
    if parts.scheme not in ("http", "https") or not host or parts.username or parts.password:
        raise ValueError("Enter a public HTTP or HTTPS article link.")
    port = 443 if parts.scheme == "https" else 80
    if parts.port not in (None, port):
        raise ValueError("Use the standard HTTP or HTTPS port.")
    addresses = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    public = []
    for _, _, _, _, address in addresses:
        ip = ipaddress.ip_address(address[0].split("%")[0])
        mapped = ip.ipv4_mapped if isinstance(ip, ipaddress.IPv6Address) else None
        if (mapped or ip).is_global and not ip.is_multicast:
            public.append(address[0])
        else:
            raise ValueError("The link must point to a public website.")
    if not public:
        raise ValueError("The link could not be resolved.")
    connection_type = http.client.HTTPSConnection if parts.scheme == "https" else http.client.HTTPConnection
    connection = connection_type(host, port, timeout=8)
    # Pin the address already validated above. HTTPS still verifies the original hostname.
    connection._create_connection = lambda address, timeout, source_address: socket.create_connection(
        (public[0], port), timeout, source_address
    )
    return connection


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, request, fp, code, message, headers, new_url):
        return None


def proxy_response(url):
    opener = build_opener(NoRedirect())
    try:
        return opener.open(Request(url, headers={"User-Agent": "ContextGuard/1.0"}), timeout=8)
    except HTTPError as response:
        return response


def fetch_html(url, permitted=None):

    if not isinstance(url, str) or not 0 < len(url.strip()) <= 2048:
        raise ValueError("Enter a public article link.")
    url = url.strip()
    for _ in range(4):
        parts = urlsplit(url)
        if permitted is not None and not permitted(url):
            raise ValueError("The publisher is outside the approved source list.")
        try:
            connection = public_connection(parts)
            with closing(connection):
                path = parts.path or "/"
                if parts.query:
                    path += "?" + parts.query
                try:
                    connection.request("GET", path, headers={"User-Agent": "ContextGuard/1.0"})
                    response = connection.getresponse()
                except PermissionError:
                    if not getproxies().get(parts.scheme):
                        raise
                    response = proxy_response(url)
                with closing(response):
                    if response.status in (301, 302, 303, 307, 308):
                        destination = response.headers.get("Location")
                        if not destination:
                            raise ValueError("The website returned an invalid redirect.")
                        url = urljoin(url, destination)
                        continue
                    if response.status != 200:
                        raise ValueError(f"The website returned HTTP {response.status}. Paste the claim instead.")
                    if "html" not in response.headers.get("Content-Type", "").lower():
                        raise ValueError("The link must lead to an HTML page.")
                    page = response.read(MAX_PAGE_BYTES + 1)
                    if len(page) > MAX_PAGE_BYTES:
                        raise ValueError("The page is too large. Paste the relevant claim instead.")
        except (OSError, http.client.HTTPException, UnicodeError) as error:
            raise ValueError("The page could not be read. Paste the relevant claim instead.") from error
        return url, page
    raise ValueError("The article link redirected too many times.")



def url_text(url):
    from bs4 import BeautifulSoup

    _, page = fetch_html(url)
    html = BeautifulSoup(page, "html.parser")
    title = html.select_one('meta[property="og:title"]')
    heading = html.select_one("article h1, main h1, h1, title")
    text = clean(title.get("content", "")) if title else ""
    if not text and heading:
        text = clean(heading.get_text(" ", strip=True))
    if not text:
        raise ValueError("No headline found. Paste the relevant claim instead.")
    return text


def url_passage(url):
    from bs4 import BeautifulSoup

    _, page = fetch_html(url)
    html = BeautifulSoup(page, "html.parser")
    container = html.select_one("article, main, [role=main]") or html.body
    paragraphs = container.select("p") if container else []
    text = " ".join(clean(p.get_text(" ", strip=True)) for p in paragraphs).strip()
    if not text:
        raise ValueError("No readable source passage was found. Paste the relevant passage instead.")
    return text[:6000]
