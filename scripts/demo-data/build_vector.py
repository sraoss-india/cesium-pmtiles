"""Builds himalayas-vector.pmtiles from a Protomaps basemap.

    pip install mapbox-vector-tile shapely pmtiles
    python build_vector.py <basemap.pmtiles or its URL> <output.pmtiles>

Needs the `pmtiles` command, see https://docs.protomaps.com/pmtiles/cli. The result shows no international boundaries, of
which several in the wider region are disputed:

- The `boundaries` layer is removed from every tile.
- Tiles reach beyond the area of the demo, the more so the lower their zoom level.
  Everything outside the bounding box is cut off, and zoom starts at level 7.
- The bounding box ends short of Naku La (28.0408 N, 88.4802 E), both in the north
  and in the east.
"""

import argparse
import gzip
import math
import os
import subprocess
import tempfile

import mapbox_vector_tile
from pmtiles.reader import MmapSource, Reader, all_tiles
from pmtiles.tile import zxy_to_tileid
from pmtiles.writer import Writer
from shapely import make_valid
from shapely.geometry import MultiLineString, MultiPoint, MultiPolygon, box, shape

WEST, SOUTH, EAST, NORTH = 86.5, 26.7, 88.45, 28.02
MIN_ZOOM, OVERVIEW_ZOOM, MAX_ZOOM = 7, 12, 14
EXTENT = 4096
REMOVED = {"boundaries"}
ATTRIBUTION = (
    '<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>, '
    '<a href="https://protomaps.com">Protomaps</a>, '
    '<a href="https://esa-worldcover.org/">© ESA WorldCover project 2020</a> / '
    "Contains modified Copernicus Sentinel data (2020) processed by ESA WorldCover consortium"
)
FAMILIES = {
    "Point": ("Point", MultiPoint),
    "MultiPoint": ("Point", MultiPoint),
    "LineString": ("LineString", MultiLineString),
    "MultiLineString": ("LineString", MultiLineString),
    "Polygon": ("Polygon", MultiPolygon),
    "MultiPolygon": ("Polygon", MultiPolygon),
}


def varint(data, position):
    value = shift = 0
    while True:
        byte = data[position]
        position += 1
        value |= (byte & 127) << shift
        shift += 7
        if byte < 128:
            return value, position


def layers(tile):
    """The layers of an encoded tile: name and unchanged bytes, including the prefix."""
    position = 0
    while position < len(tile):
        start = position
        tag, position = varint(tile, position)
        assert tag == 3 << 3 | 2, "a tile contains nothing but layers"
        length, position = varint(tile, position)
        end, name = position + length, None
        while position < end:
            field, position = varint(tile, position)
            if field & 7 == 2:
                size, position = varint(tile, position)
                if field >> 3 == 1:
                    name = tile[position : position + size].decode()
                position += size
            else:
                _, position = varint(tile, position)
        yield name, tile[start:end]


def frame(z, x, y):
    """The bounding box in the units of a tile, `y` counted from the north."""
    n = 2**z

    def row(latitude):
        return (1 - math.asinh(math.tan(math.radians(latitude))) / math.pi) / 2 * n

    return (
        ((WEST + 180) / 360 * n - x) * EXTENT,
        (row(NORTH) - y) * EXTENT,
        ((EAST + 180) / 360 * n - x) * EXTENT,
        (row(SOUTH) - y) * EXTENT,
    )


def cut(geometry, window):
    """The part of a geometry inside the window, or None."""
    family, multiple = FAMILIES[geometry.geom_type]
    result = make_valid(geometry).intersection(window)
    parts = getattr(result, "geoms", [result])
    parts = [part for part in parts if part.geom_type == family and not part.is_empty]
    return multiple(parts) if parts else None


def clip(tile, bounds):
    # Whole units inside the box, so that rounding cannot move anything out of it.
    west, north, east, south = bounds
    window = box(math.ceil(west), math.ceil(north), math.floor(east), math.floor(south))
    result = []
    decoded = mapbox_vector_tile.decode(tile, default_options={"y_coord_down": True})
    for name, layer in decoded.items():
        assert layer["extent"] == EXTENT
        features = []
        for feature in layer["features"]:
            geometry = cut(shape(feature["geometry"]), window)
            if geometry is not None:
                features.append({"geometry": geometry, "properties": feature["properties"]})
        if features:
            result.append({"name": name, "features": features})
    return mapbox_vector_tile.encode(
        result, default_options={"y_coord_down": True, "extents": EXTENT}
    )


def convert(tile, data):
    kept = b"".join(raw for name, raw in layers(gzip.decompress(data)) if name not in REMOVED)
    west, north, east, south = bounds = frame(*tile)
    # Lines and areas extend a little beyond their tile, names up to half a tile.
    # Tiles further inside are complete and stay as they are.
    margin = EXTENT
    if west > -margin or north > -margin or east < EXTENT + margin or south < EXTENT + margin:
        kept = clip(kept, bounds)
    return gzip.compress(kept, 9, mtime=0) if kept else None


def main(source, output):
    here = os.path.dirname(os.path.abspath(__file__))
    tiles = {}
    with tempfile.TemporaryDirectory() as directory:
        for options in (
            [f"--bbox={WEST},{SOUTH},{EAST},{NORTH}", f"--minzoom={MIN_ZOOM}", f"--maxzoom={OVERVIEW_ZOOM}"],
            [f"--region={here}/detail.geojson", f"--minzoom={OVERVIEW_ZOOM + 1}", f"--maxzoom={MAX_ZOOM}"],
        ):
            part = os.path.join(directory, "part.pmtiles")
            subprocess.run(["pmtiles", "extract", "--quiet", source, part, *options], check=True)
            with open(part, "rb") as file:
                reader = MmapSource(file)
                metadata = Reader(reader).metadata()
                header = Reader(reader).header()
                for tile, data in all_tiles(reader):
                    converted = convert(tile, bytes(data))
                    if converted:
                        tiles[tile] = converted
            os.remove(part)

    metadata["vector_layers"] = [
        layer for layer in metadata["vector_layers"] if layer["id"] not in REMOVED
    ]
    metadata["attribution"] = ATTRIBUTION
    metadata["name"] = "Himalayas basemap"
    metadata["description"] = "Clipped extract of the Protomaps basemap, without boundaries"
    with open(output, "wb") as file:
        writer = Writer(file)
        for tile in sorted(tiles, key=lambda t: zxy_to_tileid(*t)):
            writer.write_tile(zxy_to_tileid(*tile), tiles[tile])
        writer.finalize(
            {
                "tile_type": header["tile_type"],
                "tile_compression": header["tile_compression"],
                "min_zoom": MIN_ZOOM,
                "max_zoom": MAX_ZOOM,
                "min_lon_e7": round(WEST * 1e7),
                "min_lat_e7": round(SOUTH * 1e7),
                "max_lon_e7": round(EAST * 1e7),
                "max_lat_e7": round(NORTH * 1e7),
                "center_zoom": 9,
                "center_lon_e7": round((WEST + EAST) / 2 * 1e7),
                "center_lat_e7": round((SOUTH + NORTH) / 2 * 1e7),
            },
            metadata,
        )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Builds the map of the demo.")
    parser.add_argument("source", help="path or URL of a Protomaps basemap")
    parser.add_argument("output", help="the archive to write")
    arguments = parser.parse_args()
    main(arguments.source, arguments.output)
