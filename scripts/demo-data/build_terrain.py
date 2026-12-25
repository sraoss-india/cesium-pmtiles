"""Builds himalayas-terrain.pmtiles from the public Copernicus GLO-30 archive.

    pip install rasterio numpy pillow pmtiles
    python build_terrain.py <output.pmtiles>

Tiles are 256x256 pixels, Terrarium-encoded. They are PNG because browsers that
protect against fingerprinting cannot decode WebP exactly. Heights are rounded to
0.25 m: whole metres would show as terraces once slopes are shaded. Tiles of zoom 5
and up are complete, including the parts outside the bounding box, so that there
are no cliffs along its edges.
"""

import argparse
import io
import math
import os
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import rasterio
from PIL import Image
from pmtiles.tile import Compression, TileType, zxy_to_tileid
from pmtiles.writer import Writer
from rasterio.enums import Resampling
from rasterio.warp import reproject

WEST, SOUTH, EAST, NORTH = 86.5, 26.7, 88.5, 28.1
MIN_FULL_ZOOM, MAX_ZOOM = 5, 12
SIZE = 256
STEPS_PER_METRE = 4
HALF = math.pi * 6378137.0
SOURCE = "/vsicurl/https://copernicus-dem-30m.s3.amazonaws.com/{0}/{0}.tif"
ATTRIBUTION = (
    '<a href="https://dataspace.copernicus.eu/explore-data/data-collections/'
    'copernicus-contributing-missions/collections-description/COP-DEM">Copernicus GLO-30</a> '
    "© DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under "
    "COPERNICUS by the European Union and ESA; all rights reserved"
)


def column(lon, z):
    return int((lon + 180) / 360 * 2**z)


def row(lat, z):
    return int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * 2**z)


def latitude(y, z):
    return math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * y / 2**z))))


def tiles(z):
    for x in range(column(WEST, z), column(EAST, z) + 1):
        for y in range(row(NORTH, z), row(SOUTH, z) + 1):
            yield z, x, y


class Mosaic:
    """The source cells below some tiles, each fetched once, as one array."""

    def __init__(self, tiles_, per_degree):
        margin = 0.02  # For the pixels that interpolation reads beyond a tile.
        west = min(math.floor(x / 2**z * 360 - 180 - margin) for z, x, _ in tiles_)
        east = max(math.floor((x + 1) / 2**z * 360 - 180 + margin) for z, x, _ in tiles_)
        south = min(math.floor(latitude(y + 1, z) - margin) for z, _, y in tiles_)
        self.north = max(math.floor(latitude(y, z) + margin) for z, _, y in tiles_)
        shape = ((self.north - south + 1) * per_degree, (east - west + 1) * per_degree)
        self.data = np.zeros(shape, np.float32)  # There are no cells for open sea.
        # Pixels are centred on whole fractions of a degree.
        half = 0.5 / 3600
        self.transform = rasterio.transform.from_origin(
            west - half, self.north + 1 + half, 1 / per_degree, 1 / per_degree
        )

        def fetch(cell):
            lat, lon = cell
            name = f"Copernicus_DSM_COG_10_N{lat:02d}_00_E{lon:03d}_00_DEM"
            try:
                with rasterio.open(SOURCE.format(name)) as source:
                    part = source.read(
                        1, out_shape=(per_degree, per_degree), resampling=Resampling.average
                    )
            except rasterio.errors.RasterioIOError as error:
                if "404" in str(error) or "does not exist" in str(error):
                    return
                raise
            row_, column_ = (self.north - lat) * per_degree, (lon - west) * per_degree
            self.data[row_ : row_ + per_degree, column_ : column_ + per_degree] = part

        cells = [(la, lo) for la in range(south, self.north + 1) for lo in range(west, east + 1)]
        print(f"{len(cells)} cells at {per_degree} pixels per degree", flush=True)
        with ThreadPoolExecutor(6) as pool:
            list(pool.map(fetch, cells))

    def tile(self, tile):
        z, x, y = tile
        span = 2 * HALF / 2**z
        result = np.zeros((SIZE, SIZE), np.float32)
        # GDAL copies its input, so it only gets the part around the tile.
        margin = 0.02
        left, top = ~self.transform * (x / 2**z * 360 - 180 - margin, latitude(y, z) + margin)
        right, bottom = ~self.transform * (
            (x + 1) / 2**z * 360 - 180 + margin,
            latitude(y + 1, z) - margin,
        )
        left, top = max(0, int(left)), max(0, int(top))
        reproject(
            self.data[top : int(bottom) + 1, left : int(right) + 1],
            result,
            src_transform=self.transform @ rasterio.Affine.translation(left, top),
            src_crs="EPSG:4326",
            dst_transform=rasterio.transform.from_origin(
                -HALF + x * span, HALF - y * span, span / SIZE, span / SIZE
            ),
            dst_crs="EPSG:3857",
            # Tiles of the last zoom are as dense as the source.
            resampling=Resampling.bilinear if z == MAX_ZOOM else Resampling.average,
        )
        return result


def encode(raster):
    """Terrarium: height + 32768 = red * 256 + green + blue / 256."""
    value = np.rint((raster + 32768) * STEPS_PER_METRE).astype(np.int64) * (256 // STEPS_PER_METRE)
    rgb = np.stack([value >> 16, value >> 8 & 255, value & 255], -1).astype(np.uint8)
    out = io.BytesIO()
    Image.fromarray(rgb).save(out, "PNG", optimize=True)
    return out.getvalue()


def halve(children):
    """A parent from its four children; whatever is missing counts as sea level."""
    whole = np.zeros((2 * SIZE, 2 * SIZE), np.float32)
    for (dx, dy), child in children.items():
        whole[dy * SIZE : (dy + 1) * SIZE, dx * SIZE : (dx + 1) * SIZE] = child
    return whole.reshape(SIZE, 2, SIZE, 2).mean((1, 3))


def main(path):
    os.environ.update(
        GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR",
        GDAL_HTTP_MAX_RETRY="5",
        GDAL_HTTP_MULTIRANGE="YES",
        GDAL_CACHEMAX="256",
    )
    rasters = {}
    # Coarse tiles reach far beyond the bounding box, but overviews suffice for them.
    for zooms, per_degree in ((range(MIN_FULL_ZOOM, 8), 450), (range(8, MAX_ZOOM + 1), 3600)):
        wanted = [t for z in zooms for t in tiles(z)]
        mosaic = Mosaic(wanted, per_degree)
        with ThreadPoolExecutor(4) as pool:
            rasters.update(zip(wanted, pool.map(mosaic.tile, wanted)))
    for z in range(MIN_FULL_ZOOM - 1, -1, -1):
        for _, x, y in tiles(z):
            children = {
                (dx, dy): rasters[z + 1, 2 * x + dx, 2 * y + dy]
                for dx in (0, 1)
                for dy in (0, 1)
                if (z + 1, 2 * x + dx, 2 * y + dy) in rasters
            }
            rasters[z, x, y] = halve(children)

    with open(path, "wb") as file:
        writer = Writer(file)
        order = sorted(rasters, key=lambda t: zxy_to_tileid(*t))
        with ThreadPoolExecutor(8) as pool:
            for tile, data in zip(order, pool.map(lambda t: encode(rasters[t]), order)):
                writer.write_tile(zxy_to_tileid(*tile), data)
        writer.finalize(
            {
                "tile_type": TileType.PNG,
                "tile_compression": Compression.NONE,
                "min_zoom": 0,
                "max_zoom": MAX_ZOOM,
                "min_lon_e7": round(WEST * 1e7),
                "min_lat_e7": round(SOUTH * 1e7),
                "max_lon_e7": round(EAST * 1e7),
                "max_lat_e7": round(NORTH * 1e7),
                "center_zoom": 9,
                "center_lon_e7": round((WEST + EAST) / 2 * 1e7),
                "center_lat_e7": round((SOUTH + NORTH) / 2 * 1e7),
            },
            {
                "name": "Himalayas terrain",
                "description": "Copernicus GLO-30 surface model, Terrarium-encoded, metres above EGM2008",
                "encoding": "terrarium",
                "attribution": ATTRIBUTION,
            },
        )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Builds the terrain of the demo.")
    parser.add_argument("output", help="the archive to write")
    main(parser.parse_args().output)
