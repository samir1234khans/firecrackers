"""Derive wide view maps from the existing licensed river export (Python + Pillow)."""
import io
import json
import struct
from pathlib import Path

from PIL import Image


ART = Path(__file__).resolve().parents[2] / "public" / "art"
MACRO_EDGE = 512


def read_glb(path):
    body = path.read_bytes()
    magic, version, total = struct.unpack_from("<4sII", body)
    assert (magic, version, total) == (b"glTF", 2, len(body))
    json_size, json_type = struct.unpack_from("<I4s", body, 12)
    bin_size, bin_type = struct.unpack_from("<I4s", body, 20 + json_size)
    assert (json_type, bin_type, bin_size) == (b"JSON", b"BIN\x00", len(body) - 28 - json_size)
    return json.loads(body[20:20 + json_size]), body[28 + json_size:]


def pack_glb(document, data, path):
    header = json.dumps(document, ensure_ascii=False, separators=(",", ":")).encode()
    header += b" " * (-len(header) % 4)
    data += b"\x00" * (-len(data) % 4)
    path.write_bytes(
        struct.pack("<4sIII4s", b"glTF", 2, 28 + len(header) + len(data), len(header), b"JSON")
        + header + struct.pack("<I4s", len(data), b"BIN\x00") + data
    )


def main():
    document, data = read_glb(ART / "river-life-v008.glb")
    image_views = {}
    for image in document["images"]:
        name = image.get("name", "")
        if not name.startswith("canoe-") or not name.endswith("-web-2k"):
            continue
        kind = name.removeprefix("canoe-").removesuffix("-web-2k")
        image_views[image["bufferView"]] = kind
        image["name"] = f"canoe-{kind}-wide-{MACRO_EDGE}"
    assert set(image_views.values()) == {"color", "normal", "roughness"}

    packed = bytearray()
    for index, view in enumerate(document["bufferViews"]):
        offset = view.get("byteOffset", 0)
        original = data[offset:offset + view["byteLength"]]
        payload = original
        if kind := image_views.get(index):
            with Image.open(io.BytesIO(original)) as image:
                assert image.size == (2048, 2048)
                wide = image.resize((MACRO_EDGE, MACRO_EDGE), resample=Image.Resampling.LANCZOS)
                wide.info.clear()
                encoded = io.BytesIO()
                wide.save(encoded, "PNG", optimize=True)
                payload = encoded.getvalue()
            (ART / f"river-canoe-v008-{kind}-2k.png").write_bytes(original)
        packed.extend(b"\x00" * (-len(packed) % 4))
        view["byteOffset"] = len(packed)
        view["byteLength"] = len(payload)
        packed.extend(payload)
    document["buffers"][0]["byteLength"] = len(packed)
    pack_glb(document, packed, ART / "river-life-v009-wide.glb")


if __name__ == "__main__":
    main()
