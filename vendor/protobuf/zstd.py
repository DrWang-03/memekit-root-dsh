"""Compatibility shim: `from zstd import ZSTD_uncompress`.

The upstream MemeKit payload dumper expects the `zstd` (pyzstd) package. The
DSH plugin bundle vendors `zstandard`, which has a different API, so this module
implements the same one-shot decompression on top of it.
"""
from zstandard import ZstdDecompressor


def ZSTD_uncompress(data):
    """Decompress a zstd frame (or a stream of concatenated frames)."""
    if not isinstance(data, (bytes, bytearray, memoryview)):
        data = bytes(data)
    return ZstdDecompressor().decompress(bytes(data), max_output_size=1 << 30)
