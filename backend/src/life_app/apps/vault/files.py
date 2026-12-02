"""Vault-local validation and bounded indexing in a disposable process.

Original bytes are never rewritten. Search extraction is explicitly partial when
its budget is reached. No OCR, macros, HTML rendering or network access.
"""

import io
import json
import logging
import subprocess
import sys
import unicodedata
import zipfile
from pathlib import PurePosixPath

MAX_FILE_BYTES = 25 * 1024 * 1024
MAX_TEXT = 200_000
FORMATS = {
    ".pdf": "application/pdf",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".txt": "text/plain",
    ".md": "text/plain",
    ".csv": "text/csv",
    ".json": "application/json",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
}


class InvalidFile(Exception):
    def __init__(self, code="invalid_file"):
        self.code = code


def filename(value):
    name = value.replace("\\", "/").split("/")[-1]
    name = "".join(c for c in name if unicodedata.category(c)[0] != "C").strip(" .")
    if not name or len(name.encode("utf-8")) > 240:
        raise InvalidFile("invalid_name")
    if PurePosixPath(name).suffix.lower() not in FORMATS:
        raise InvalidFile("unsupported")
    return name


def _pdf(data):
    from pypdf import PdfReader
    from pypdf.generic import ArrayObject, DictionaryObject, IndirectObject

    if not data.startswith(b"%PDF-"):
        raise InvalidFile()
    reader = PdfReader(io.BytesIO(data), strict=True)
    if reader.is_encrypted:
        return "", "encrypted", False
    pending, visited, count = [reader.trailer], set(), 0
    while pending:
        obj = pending.pop()
        count += 1
        if count > 100_000:
            raise InvalidFile("complex_file")
        if isinstance(obj, IndirectObject):
            key = (obj.idnum, obj.generation)
            if key in visited:
                continue
            visited.add(key)
            obj = obj.get_object()
        if isinstance(obj, DictionaryObject):
            if any(
                k in obj
                for k in (
                    "/JS",
                    "/JavaScript",
                    "/AA",
                    "/XFA",
                    "/EmbeddedFiles",
                    "/RichMediaContent",
                )
            ) or obj.get("/S") in {
                "/Launch",
                "/SubmitForm",
                "/ImportData",
                "/GoToR",
                "/JavaScript",
                "/Rendition",
                "/Movie",
                "/Sound",
            }:
                raise InvalidFile("active_file")
            pending.extend(obj.values())
        elif isinstance(obj, ArrayObject):
            pending.extend(obj)
    pages = len(reader.pages)
    if pages < 1:
        raise InvalidFile()
    parts, size = [], 0
    partial = pages > 200
    for page in reader.pages[:200]:
        value = page.extract_text() or ""
        parts.append(value[: MAX_TEXT - size])
        size += len(value) + 1
        if size > MAX_TEXT:
            partial = True
            break
    text = "\n".join(parts)[:MAX_TEXT].strip()
    return text, "partial" if partial else "indexed" if text else "empty", True


def _office(data, extension):
    from defusedxml.ElementTree import fromstring

    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        entries = archive.infolist()
        if len(entries) > 2000 or len({e.filename for e in entries}) != len(entries):
            raise InvalidFile("complex_file")
        if sum(e.file_size for e in entries) > 80 * 1024 * 1024:
            raise InvalidFile("complex_file")
        for entry in entries:
            name = entry.filename.lower()
            if (
                entry.flag_bits & 1
                or entry.file_size > 16 * 1024 * 1024
                or name.startswith("/")
                or ".." in PurePosixPath(name).parts
                or "\\" in name
            ):
                raise InvalidFile()
            if any(part in name for part in ("vbaproject", "activex/", "embeddings/")):
                raise InvalidFile("active_file")
        manifest = archive.read("[Content_Types].xml").lower()
        if b"macroenabled" in manifest or b"vba" in manifest:
            raise InvalidFile("active_file")
        required = {
            ".docx": "word/document.xml",
            ".xlsx": "xl/workbook.xml",
            ".pptx": "ppt/presentation.xml",
        }[extension]
        if required not in archive.namelist():
            raise InvalidFile()
        prefix = {".docx": "word/", ".xlsx": "xl/", ".pptx": "ppt/slides/"}[extension]
        parts, size, partial = [], 0, False
        for name in sorted(archive.namelist()):
            if not name.startswith(prefix) or not name.endswith(".xml"):
                continue
            root = fromstring(archive.read(name))
            for node in root.iter():
                if node.tag.rsplit("}", 1)[-1] in {"t", "v"} and node.text:
                    parts.append(node.text[: MAX_TEXT - size])
                    size += len(node.text) + 1
                    if size > MAX_TEXT:
                        partial = True
                        break
            if partial:
                break
        value = " ".join(parts)[:MAX_TEXT].strip()
        return value, "partial" if partial else "indexed" if value else "empty", False


def _parse(data, name):
    name = filename(name)
    if not data or len(data) > MAX_FILE_BYTES:
        raise InvalidFile()
    extension = PurePosixPath(name).suffix.lower()
    media = FORMATS[extension]
    if media.startswith("image/"):
        from PIL import Image

        Image.MAX_IMAGE_PIXELS = 25_000_000
        with Image.open(io.BytesIO(data)) as image:
            if (
                Image.MIME.get(image.format) != media
                or image.width * image.height > 25_000_000
                or getattr(image, "n_frames", 1) != 1
            ):
                raise InvalidFile()
            image.verify()
        with Image.open(io.BytesIO(data)) as image:
            image.load()
        text, status, preview = "", "empty", True
    elif extension == ".pdf":
        text, status, preview = _pdf(data)
    elif extension in {".docx", ".xlsx", ".pptx"}:
        text, status, preview = _office(data, extension)
    else:
        value = data.decode("utf-8-sig")
        if "\x00" in value:
            raise InvalidFile()
        text, status, preview = (
            value[:MAX_TEXT],
            "partial" if len(value) > MAX_TEXT else "indexed",
            False,
        )
    # PostgreSQL text rejects NUL even when a parser accepts it.
    text = text.replace("\x00", "")
    return {
        "filename": name,
        "media_type": media,
        "text": text,
        "text_status": status,
        "previewable": preview,
    }


def parse(data, name):
    name = filename(name)
    try:
        process = subprocess.run(
            [sys.executable, "-m", __name__, name],
            input=data,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            timeout=20,
            check=False,
        )
        if process.returncode:
            raise InvalidFile("complex_file")
        result = json.loads(process.stdout)
        if "error" in result:
            raise InvalidFile(result["error"])
        return result
    except (subprocess.TimeoutExpired, ValueError, OSError):
        raise InvalidFile("complex_file") from None


if __name__ == "__main__":
    import resource

    resource.setrlimit(resource.RLIMIT_AS, (768 * 1024 * 1024, 768 * 1024 * 1024))
    resource.setrlimit(resource.RLIMIT_CPU, (12, 12))
    logging.disable(logging.CRITICAL)
    try:
        result = _parse(sys.stdin.buffer.read(MAX_FILE_BYTES + 1), sys.argv[1])
    except InvalidFile as error:
        result = {"error": error.code}
    except Exception:
        result = {"error": "invalid_file"}
    print(json.dumps(result, ensure_ascii=True))
