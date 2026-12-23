"""Create a light copy of the 3D camera for phones.

The original has three 4096x4096 textures, which take about 270 MB of graphics
memory. Phones may run out of it and drop the whole scene. Run after replacing
camera.glb:

    python scripts/build_mobile_model.py
"""
import io
import json
import struct
import sys
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from config import STATIC_DIR  # noqa: E402

TEXTURE_SIZE = 1024
QUALITY = 88
MODELS = STATIC_DIR / '3D_models'
JSON_CHUNK, BINARY_CHUNK = 0x4E4F534A, 0x004E4942


def read_glb(path):
    data = path.read_bytes()
    json_length = struct.unpack_from('<I', data, 12)[0]
    document = json.loads(data[20:20 + json_length])
    return document, data[20 + json_length + 8:]


def write_glb(path, document, binary):
    text = json.dumps(document, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    path.write_bytes(
        struct.pack('<4sII', b'glTF', 2, 28 + len(text) + len(binary))
        + struct.pack('<II', len(text), JSON_CHUNK) + text
        + struct.pack('<II', len(binary), BINARY_CHUNK) + binary
    )


def shrink(content):
    with Image.open(io.BytesIO(content)) as image:
        image = image.convert('RGBA' if image.mode in ('RGBA', 'LA') else 'RGB')
        image.thumbnail((TEXTURE_SIZE, TEXTURE_SIZE), Image.Resampling.LANCZOS)
        output = io.BytesIO()
        image.save(output, 'WEBP', quality=QUALITY, method=6)
        return output.getvalue()


def main():
    document, source = read_glb(MODELS / 'camera.glb')
    image_views = {image['bufferView'] for image in document['images']}

    binary = b''
    for index, view in enumerate(document['bufferViews']):
        start = view.get('byteOffset', 0)
        content = source[start:start + view['byteLength']]
        if index in image_views:
            content = shrink(content)
        view.update(byteOffset=len(binary), byteLength=len(content))
        binary += content + b'\0' * (-len(content) % 4)
    document['buffers'] = [{'byteLength': len(binary)}]

    for image in document['images']:
        image['mimeType'] = 'image/webp'
    for texture in document['textures']:
        texture['extensions'] = {'EXT_texture_webp': {'source': texture.pop('source')}}
    for key in ('extensionsUsed', 'extensionsRequired'):
        document[key] = sorted({*document.get(key, []), 'EXT_texture_webp'})

    target = MODELS / 'camera-mobile.glb'
    write_glb(target, document, binary)
    print(f'{target.name}: {target.stat().st_size / 1e6:.1f} MB')


if __name__ == '__main__':
    main()
