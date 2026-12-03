"""Local story preview. Pass --explore for the balanced free-roam preview."""
import argparse
import gzip
import io
import ipaddress
import re
import sys
from email.utils import parsedate_to_datetime
from functools import lru_cache, partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

here = Path(__file__).resolve().parent
sys.path.insert(0, str(here.parent / "shop_lane"))
from serve import Preview, game


class CoastPreview(Preview):
    start_url = "/?mode=3d&quality=high"

    def translate_path(self, path):
        if urlsplit(path).path == "/visual-comparison.html":
            return str(here / "visual-comparison.html")
        if urlsplit(path).path == "/handling-grips.mp4":
            return str(here / "handling-grips.mp4")
        if urlsplit(path).path == "/free-roam.mp4":
            return str(here / "free-roam.mp4")
        if urlsplit(path).path == "/coast-walk.mp4":
            return str(here / "coast-walk.mp4")
        return super().translate_path(path)

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


class PhonePreview(CoastPreview):
    start_url = "/?mode=3d&quality=medium&play=greylock"
    review_file = None
    protocol_version = "HTTP/1.1"

    def send_head(self):
        self.chunked_glb = False
        path = Path(self.translate_path(self.path))
        # WebP, audio, videos, and the precompressed terrain masks are already
        # compact. Only encode resources the phone can actually download smaller.
        self.vary_encoding = path.suffix.lower() in {".js", ".glb", ".css", ".json"}
        if not self.vary_encoding or not accepts_gzip(self.headers.get("Accept-Encoding", "")):
            return super().send_head()
        try:
            stat = path.stat()
        except OSError:
            return super().send_head()
        if not path.is_file() or stat.st_size < 2048:
            return super().send_head()

        tag = f'"{stat.st_mtime_ns:x}-{stat.st_size:x}-gzip"'
        inm = self.headers.get("If-None-Match")
        unchanged = inm is not None and any(
            s.strip().removeprefix("W/") in (tag, "*") for s in inm.split(","))
        if inm is None and self.headers.get("If-Modified-Since"):
            try:
                since = parsedate_to_datetime(self.headers["If-Modified-Since"])
                unchanged = since.tzinfo is not None and int(stat.st_mtime) <= since.timestamp()
            except (TypeError, ValueError, OverflowError, OSError):
                pass
        if unchanged:
            self.send_response(304)
            self.send_header("ETag", tag)
            self.end_headers()
            return None
        try:
            payload = gzip_asset(path, stat.st_mtime_ns, stat.st_size)
        except OSError:
            return super().send_head()
        self.send_response(200)
        self.send_header("Content-Type", self.guess_type(str(path)))
        self.send_header("Content-Encoding", "gzip")
        if path.suffix.lower() == ".glb":
            # FileLoader counts decompressed stream bytes and prefers
            # Content-Length over X-File-Size. Chunk the wire representation
            # so its progress bar uses the uncompressed model size.
            self.send_header("Transfer-Encoding", "chunked")
            self.send_header("X-File-Size", str(stat.st_size))
            self.chunked_glb = True
        else:
            self.send_header("Content-Length", str(len(payload)))
        self.send_header("Last-Modified", self.date_time_string(stat.st_mtime))
        self.send_header("ETag", tag)
        self.end_headers()
        return io.BytesIO(payload)

    def copyfile(self, source, output):
        if not self.chunked_glb:
            return super().copyfile(source, output)
        while chunk := source.read(64 * 1024):
            output.write(f"{len(chunk):x}\r\n".encode("ascii"))
            output.write(chunk)
            output.write(b"\r\n")
        output.write(b"0\r\n\r\n")

    def end_headers(self):
        if getattr(self, "vary_encoding", False):
            self.send_header("Vary", "Accept-Encoding")
        self.vary_encoding = False
        super().end_headers()

    def _send_review(self, body):
        if urlsplit(self.path).path != "/compare.mp4" or self.review_file is None:
            return False
        try:
            video = self.review_file.open("rb")
        except OSError:
            self.send_error(404)
            return True
        with video:
            size = video.seek(0, 2)
            start, end = 0, size - 1
            request = self.headers.get("Range")
            if request:
                match = re.fullmatch(r"bytes=(\d{0,18})-(\d{0,18})", request.strip())
                if match and any(match.groups()):
                    left, right = match.groups()
                    start = int(left) if left else max(0, size - int(right))
                    end = min(end, int(right)) if left and right else end
                else:
                    start = size
                if start > end:
                    self.send_response(416)
                    self.send_header("Content-Range", f"bytes */{size}")
                    self.send_header("Content-Length", "0")
                    self.end_headers()
                    return True
            self.send_response(206 if request else 200)
            self.send_header("Content-Type", "video/mp4")
            self.send_header("Accept-Ranges", "bytes")
            if request:
                self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
            remaining = end - start + 1
            self.send_header("Content-Length", str(remaining))
            self.end_headers()
            if body:
                video.seek(start)
                while remaining:
                    data = video.read(min(remaining, 64 * 1024))
                    if not data:
                        break
                    self.wfile.write(data)
                    remaining -= len(data)
        return True

    def do_GET(self):
        if not self._send_review(True):
            super().do_GET()

    def do_HEAD(self):
        if not self._send_review(False):
            super().do_HEAD()

    def translate_path(self, path):
        route = unquote(urlsplit(path).path)
        allowed = route in ("/", "/index.html", "/configs/default.json") or route.startswith(
            ("/assets/", "/js/", "/css/", "/story/", "/vendor/"))
        if allowed and ".." not in route.split("/") and chr(92) not in route:
            target = Path(super().translate_path(path)).resolve()
            if target.is_relative_to(game):
                return str(target)
        return str(game / "__unavailable__")

    def list_directory(self, path):
        self.send_error(404)

def accepts_gzip(header):
    qualities = {}
    for token in header.lower().split(","):
        parts = [s.strip() for s in token.split(";")]
        if parts[0] not in ("gzip", "*"):
            continue
        try:
            qualities[parts[0]] = float(next((s[2:] for s in parts[1:] if s.startswith("q=")), "1"))
        except ValueError:
            qualities[parts[0]] = 0
    return 0 < qualities.get("gzip", qualities.get("*", 0)) <= 1


@lru_cache(maxsize=96)
def gzip_asset(path, mtime_ns, size):
    # The versioned key allows a running preview to follow edits on disk.
    return gzip.compress(path.read_bytes(), compresslevel=2, mtime=0)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--explore", action="store_true")
    parser.add_argument("--wifi", type=ipaddress.IPv4Address, metavar="LAN_IP")
    parser.add_argument("--port", type=int)
    parser.add_argument("--review", type=Path, metavar="VIDEO.mp4")
    args = parser.parse_args()
    if args.wifi and (not args.wifi.is_private or args.wifi.is_unspecified or args.wifi.is_loopback):
        parser.error("--wifi requires a private LAN interface address")
    if args.explore:
        CoastPreview.start_url = "/?mode=3d&quality=medium&explore=1"
    if args.review:
        if not args.wifi or not args.review.is_file() or args.review.suffix.lower() != ".mp4":
            parser.error("--review requires --wifi and a local MP4 file")
        PhonePreview.review_file = args.review.resolve()
    handler = PhonePreview if args.wifi else CoastPreview
    address = (str(args.wifi), 18774) if args.wifi else ("127.0.0.1", 18772 if args.explore else 18770)
    if args.port is not None:
        if not 1 <= args.port <= 65535:
            parser.error("--port must be between 1 and 65535")
        address = (address[0], args.port)
    if args.wifi:
        for path in [game/"assets"/"town.glb", game/"vendor"/"three"/"three.module.min.js"]:
            if path.is_file():
                stat=path.stat()
                gzip_asset(path.resolve(), stat.st_mtime_ns, stat.st_size)
    ThreadingHTTPServer(address, partial(handler,directory=str(game))).serve_forever()
