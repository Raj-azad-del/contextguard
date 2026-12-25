"""Discover online evidence and compare claims with publisher-hosted passages."""
from concurrent.futures import ThreadPoolExecutor
import json
import os
import re
from urllib.parse import parse_qs, urlencode, urljoin, urlsplit
from urllib.request import Request, urlopen
from xml.etree import ElementTree

from bs4 import BeautifulSoup
from contextguard_ml import Passage
from input_extract import clean, fetch_html

AUTHORITY_DOMAINS = (
    "nasa.gov", "isro.gov.in", "esa.int", "who.int", "cdc.gov", "nih.gov",
    "fda.gov", "noaa.gov", "usgs.gov", "nps.gov", "census.gov", "bls.gov",
    "pib.gov.in", "rbi.org.in", "mospi.gov.in", "mohfw.gov.in", "indiacode.nic.in",
    "gov.uk", "europa.eu", "un.org", "worldbank.org", "imf.org", "oecd.org",
)
STOP = set("the a an is was are were of in to on at for by as with from has have had it its and or that this says said".split())
USER_AGENT = "ContextGuard/1.0 (claim evidence search)"


def approved(url):
    parts = urlsplit(url)
    host = parts.hostname or ""
    return parts.scheme == "https" and any(
        host == domain or host.endswith("." + domain) for domain in AUTHORITY_DOMAINS
    )


def words(text):
    return {word for word in re.findall(r"[a-z0-9]+", text.casefold()) if word not in STOP}


def read_search(url):
    with urlopen(Request(url, headers={"User-Agent": USER_AGENT}), timeout=8) as result:
        return result.read(500_000)


def bing(query):
    blob = read_search("https://www.bing.com/search?" + urlencode({"format": "rss", "q": query}))
    return [(item.findtext("link", ""), item.findtext("title", ""))
            for item in ElementTree.fromstring(blob).findall(".//item")]


def attempt(function, value):
    try:
        return True, function(value)
    except (ValueError, OSError, ElementTree.ParseError):
        return False, []


def read_authority(url):
    final, page = fetch_html(url, public_candidate)
    soup = BeautifulSoup(page, "html.parser")
    for node in soup.select("nav, footer, header, aside, script, style, noscript"):
        node.decompose()
    article = soup.select_one("article, main, [role=main]") or soup
    paragraphs = [
        clean(node.get_text(" ", strip=True))
        for node in article.select("p, blockquote, li")
    ]
    sentences = [
        sentence
        for paragraph in paragraphs if len(paragraph) >= 35
        for sentence in re.split(r"(?<=[.!?])\s+(?=[A-Z0-9])", paragraph)
    ]
    heading = article.select_one("h1") or soup.select_one("h1")
    title = clean(heading.get_text(" ", strip=True)) if heading else ""
    snippets = [title] if 35 <= len(title) <= 640 else []
    if title and sentences and len(title + sentences[0]) <= 630:
        snippets.append(f"{title}. {sentences[0]}")
    for index, sentence in enumerate(sentences):
        if 35 <= len(sentence) <= 640:
            snippets.append(sentence)
        window = " ".join(sentences[max(0, index - 1):index + 2])
        if 60 <= len(window) <= 640:
            snippets.append(window)
    return final, list(dict.fromkeys(snippets))


def google_web(query, key):
    req = Request("https://google.serper.dev/search",
                  data=json.dumps({"q": query, "num": 10}).encode(),
                  headers={"X-API-KEY": key, "Content-Type": "application/json"})
    with urlopen(req, timeout=12) as result:
        payload = json.load(result)
    return [(item["link"], item["title"]) for item in payload.get("organic", [])
            if item.get("link") and item.get("title")]


def duckduckgo(query):
    page = read_search("https://lite.duckduckgo.com/lite/?" + urlencode({"q": query}))
    soup = BeautifulSoup(page, "html.parser")
    found = []
    for link in soup.select("a.result-link[href]"):
        url = urljoin("https://lite.duckduckgo.com/", link["href"])
        url = parse_qs(urlsplit(url).query).get("uddg", [url])[0]
        found.append((url, clean(link.get_text(" ", strip=True))))
    return found


def google_news(query):
    page = read_search("https://news.google.com/rss/search?" + urlencode({"q": query}))
    items = ElementTree.fromstring(page).findall(".//item")
    return [
        (item.findtext("title", ""), source.get("url", ""))
        for item in items[:12] for source in [item.find("source")] if source is not None
    ]


def public_candidate(url):
    try:
        parsed = urlsplit(url)
        return (parsed.scheme in ("http", "https") and parsed.hostname and
                not parsed.path.lower().endswith((".pdf", ".jpg", ".png", ".mp4")) and
                not any(parsed.hostname == host or parsed.hostname.endswith("." + host)
                        for host in ("google.com", "duckduckgo.com", "bing.com",
                                     "youtube.com", "facebook.com", "x.com", "twitter.com")))
    except ValueError:
        return False


def search_evidence(claim):
    query = clean(re.sub(r"https?://\S+", " ", claim))
    query = re.split(r"(?:\sUpdated\s|\sPublished\s|\sAdvertisement\s)", query, maxsplit=1, flags=re.I)[0]
    query = " ".join(query.split()[:20])[:220]
    match_words = words(query)
    if not match_words:
        return [], {"status": "no_results", "pages_read": 0, "providers": []}
    key = os.environ.get("SERPER_API_KEY")
    with ThreadPoolExecutor(max_workers=8) as pool:
        providers = {
            "DuckDuckGo Web": pool.submit(attempt, duckduckgo, query),
            "Google News": pool.submit(attempt, google_news, query),
            "Bing Web": pool.submit(attempt, bing, query),
        }
        if key:
            providers["Google Web"] = pool.submit(attempt, lambda q: google_web(q, key), query)
        results = {name: job.result() for name, job in providers.items()}
        news = results["Google News"][1]
        # Google News RSS returns aggregator links. Resolve matching headlines
        # through public web search so evidence links point to the publishers.
        if news:
            best = sorted(news, key=lambda item: len(words(item[0]) & match_words), reverse=True)
            lookups = [pool.submit(attempt, duckduckgo, title.rsplit(" - ", 1)[0])
                       for title, _ in best[:2] if len(words(title) & match_words) >= 3]
        else:
            lookups = []
        hits = results.get("Google Web", (False, []))[1] + results["DuckDuckGo Web"][1]
        hits += [item for job in lookups for item in job.result()[1]]
        hits += results["Bing Web"][1]
        ranked = sorted(
            ((url, title) for url, title in hits if public_candidate(url)),
            key=lambda pair: (
                len(words(pair[1]) & match_words),
                bool(approved(pair[0])),
            ),
            reverse=True,
        )
        candidates = list(dict.fromkeys(url.split("#")[0] for url, _ in ranked))[:10]
        pages = [result for ok, result in pool.map(lambda url: attempt(read_authority, url), candidates) if ok]
    passages = []
    seen = set()
    pages.sort(key=lambda page: not approved(page[0]))
    for page_number, (url, texts) in enumerate(pages, 1):
        ranked_text = sorted(texts, key=lambda text: len(words(text) & match_words), reverse=True)
        for index, text in enumerate(ranked_text[:12], 1):
            if len(words(text) & match_words) >= min(2, len(match_words)):
                # This flag permits scoring. The app separately checks publisher provenance
                # and corroboration before issuing a decisive web verdict.
                signature = tuple(re.findall(r"\w+", text.casefold()))
                if signature not in seen:
                    seen.add(signature)
                    passages.append(Passage(f"web-{page_number}-{index}", url, text, "verified"))
    return passages, {
        "status": "searched" if any(ok for ok, _ in results.values()) else "unavailable",
        "providers": [name for name, (ok, _) in results.items() if ok],
        "candidate_pages": len(candidates), "pages_read": len(pages),
        "candidate_urls": candidates,
    }
