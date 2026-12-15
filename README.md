# Crop water stress and reservoir change around Zarazong, Jos East, Nigeria (2019–2026)

**Author:** Sunday Akoji Medugu, B.Eng. Agricultural and Bioresources Engineering (FUT Minna)
**Tools:** Google Earth Engine (JavaScript), Sentinel-2, ESA WorldCover, Python (charts)
**Type:** Independent project, using only public satellite data

![Moisture stress and open water, dry season 2025](maps/stress_and_water_dry_2025.jpg)

## Why I did this

I worked as a Production Agronomist on a farm in Zarazong village, Jos East, from 2024 to 2026. Every dry season the fields go brown, the only green left is near water, and the small Gwapam reservoir shrinks. I wanted to measure this from space instead of guessing, for the whole farming area and over several years.

## Study area

About 1,713 ha of farmland around Zarazong village and the Gwapam reservoir (8.950–8.988° E, 9.875–9.912° N). ESA WorldCover 2021 classes 1,084 ha of it as cropland. Crop figures only count those cropland pixels, so rocks, shrubland, villages and the reservoir are left out.

## Method

1. **Data:** all Sentinel-2 Level-2A images from 2019 to 2026 with less than 40% cloud (614 images).
2. **Cloud masking:** removed cloud, cloud shadow and cirrus pixels using the Scene Classification Layer, then scaled the values to reflectance (× 0.0001).
3. **Indices:**
   - NDVI = (NIR − Red) / (NIR + Red), which shows how green and vigorous the crop is
   - NDMI = (NIR − SWIR1) / (NIR + SWIR1), which shows how much water is in the leaves
   - MNDWI = (Green − SWIR1) / (Green + SWIR1), which shows open water
4. **Seasons:** a median composite for the dry season (Jan–Mar) and the late rainy season (Aug–Oct) of each year.
5. **Classes (on cropland only):**
   - vegetated: NDVI > 0.25
   - healthy: NDVI > 0.5
   - moisture-stressed: vegetated, and NDMI more than 1 standard deviation below that pixel's own 2019–2025 average for the same season
   - open water: MNDWI > 0, counted only in a window around the reservoir so bright metal roofs in the villages are not counted as water
6. **Areas:** pixel counts converted to hectares, then charted per year.

This started from a Sentinel-2 urban green space tutorial (NDVI, threshold, area, time series). I changed it for farmland and water by adding the moisture index, the cropland mask, the anomaly-based stress rule and reservoir tracking.

## Results

| Season | Green cropland | Healthy cropland | Moisture-stressed | Reservoir water |
|---|---|---|---|---|
| Wet (Aug–Oct), 2019–2026 | 1,058–1,076 ha | 718–856 ha | 57–537 ha | 8.4–12.4 ha |
| Dry (Jan–Mar), 2019–2026 | 133–318 ha | 4–26 ha | 7–66 ha | 4.6–7.9 ha |

Full table: [results/season_stats_2019_2026.csv](results/season_stats_2019_2026.csv)

![Wet season cropland](charts/wet_season_cropland.png)
![Dry season cropland](charts/dry_season_cropland.png)
![Reservoir water area](charts/reservoir_water_area.png)

**What the numbers show:**

- **The farmland almost dries out every dry season.** In Aug–Oct about 1,060 ha of cropland is green. In Jan–Mar only 133–318 ha stays green, mostly the irrigated plots near the reservoir and the stream. The lowest year was 2022 (133 ha).
- **2020 was a bad rainy season.** 537 ha of cropland was drier than normal in Aug–Oct, about four times a usual year, and healthy cropland fell to its lowest level (718 ha).
- **The reservoir shrinks a lot in the dry season.** Its dry-season area was 50–89% of its wet-season area in the same year, and was smallest in 2022–2023 (about 4.6–4.9 ha).
- **Reservoir size and dry-season green cropland only loosely move together** (r = 0.41 over 8 years). Eight years is too few to prove a link, so this is something to test further, not a finding.

## Maps

| | |
|---|---|
| ![True colour, dry season 2025](maps/true_colour_dry_2025.jpg) | ![NDVI on cropland, wet season 2025](maps/ndvi_cropland_wet_2025.jpg) |
| True colour, dry season 2025 | NDVI on cropland, wet season 2025 |
| ![Moisture stress and water, dry 2025](maps/stress_and_water_dry_2025.jpg) | ![Reservoir, wet vs dry 2025](maps/reservoir_wet_vs_dry_2025.jpg) |
| Moisture-stressed cropland (red) and reservoir water (blue), dry 2025 | Reservoir: wet-season extent (light blue) and dry-season extent (dark blue), 2025 |

## Limitations

- **No field data.** I did not have ground measurements to check the stress map against. The next step would be to compare it with farm yield or irrigation records.
- **The cropland map is from 2021.** Fields opened or abandoned since then are mis-classed.
- **Clouds.** Rainy-season images are often cloudy. The median composite helps, but some seasons have few clear images.
- **Pixel size.** NDVI is 10 m, but NDMI and MNDWI use the 20 m SWIR band, so field edges and the reservoir shoreline are blurred.
- **Duplicate dates.** Where Sentinel-2 tiles overlap, the same date appears twice in the time series. This does not affect the seasonal medians.
- **Study area.** This is the farming area around Zarazong where I worked, not one farm's exact boundary.

## How to run it

1. Sign up for Google Earth Engine (free for noncommercial use).
2. Open the [Code Editor](https://code.earthengine.google.com), paste in [`code/zarazong_crop_water.js`](code/zarazong_crop_water.js) and press **Run**.
3. Maps appear in the map panel, and charts and tables in the Console. Change `VEG_T`, `STRESS_SD`, the season months or `aoi` at the top to test other settings or another area.

## Data credits

Contains modified Copernicus Sentinel data (2019–2026), processed in Google Earth Engine. ESA WorldCover 10 m 2021 v200, © ESA WorldCover project, CC BY 4.0.
