// =====================================================================
// PROJECT 1: Crop water stress and reservoir dynamics in the farmland
//            around Zarazong and the Gwapam reservoir, Jos East LGA,
//            Plateau State, Nigeria (2019-2026)
// Author:   Sunday Akoji Medugu
// Data:     Sentinel-2 L2A surface reflectance (COPERNICUS/S2_SR_HARMONIZED, 10 m)
//           ESA WorldCover 2021 (cropland mask)
// Method:   NDVI (crop vigour), NDMI (canopy moisture), MNDWI (open water);
//           dry vs wet season composites; moisture stress = NDMI more than
//           1 SD below the pixel's own 2019-2025 seasonal mean (anomaly).
// Adapted from an urban green space NDVI tutorial (Sentinel-2, GEE) and
// extended with a cropland mask, moisture-anomaly stress rule and
// reservoir water-area tracking.
// =====================================================================

// ---------------------------------------------------------------------
// 1. STUDY AREA: ~4 x 4 km of farmland around Zarazong village,
//    including the Gwapam reservoir and its irrigated plots.
// ---------------------------------------------------------------------
var aoi = ee.Geometry.Rectangle([8.950, 9.875, 8.988, 9.912]);
// window around the Gwapam reservoir: water is only counted here, so bright
// metal roofs in the villages are not mistaken for water
var resZone = ee.Geometry.Rectangle([8.960, 9.889, 8.978, 9.902]);

Map.centerObject(aoi, 14);
Map.setOptions('SATELLITE');
Map.addLayer(ee.Image().paint(aoi, 0, 2), {palette: 'red'}, 'Study area');
print('Study area (ha):', ee.Number(aoi.area(1)).divide(10000));

// cropland from ESA WorldCover (class 40), so crop statistics ignore rocks,
// shrubland, villages and the reservoir itself
var cropland = ee.ImageCollection('ESA/WorldCover/v200').first().eq(40).clip(aoi);
Map.addLayer(cropland.selfMask(), {palette: 'orange'}, 'Cropland (ESA WorldCover 2021)', false);

var pixelHa = ee.Image.pixelArea().divide(10000);
print('Cropland in study area (ha):', pixelHa.updateMask(cropland).reduceRegion({
  reducer: ee.Reducer.sum(), geometry: aoi, scale: 10, maxPixels: 1e9}).get('area'));

// ---------------------------------------------------------------------
// 2. SENTINEL-2: cloud mask (Scene Classification Layer), scaling, indices
// ---------------------------------------------------------------------
function maskAndScale(img) {
  var scl = img.select('SCL');
  // drop cloud shadow (3), cloud medium/high (8, 9), cirrus (10), snow (11)
  var clear = scl.neq(3).and(scl.neq(8)).and(scl.neq(9))
                 .and(scl.neq(10)).and(scl.neq(11));
  var scaled = img.select(['B2', 'B3', 'B4', 'B8', 'B11'])
                  .multiply(0.0001)                 // reflectance scale factor
                  .updateMask(clear);
  return ee.Image(scaled.copyProperties(img, ['system:time_start']));
}

function addIndices(img) {
  return img.addBands([
    img.normalizedDifference(['B8', 'B4']).rename('NDVI'),    // (NIR-Red)/(NIR+Red)
    img.normalizedDifference(['B8', 'B11']).rename('NDMI'),   // (NIR-SWIR1)/(NIR+SWIR1)
    img.normalizedDifference(['B3', 'B11']).rename('MNDWI')   // (Green-SWIR1)/(Green+SWIR1)
  ]);
}

var s2 = ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED')
  .filterBounds(aoi)
  .filterDate('2019-01-01', '2026-12-31')
  .filter(ee.Filter.lt('CLOUDY_PIXEL_PERCENTAGE', 40))
  .map(maskAndScale)
  .map(addIndices);
print('Sentinel-2 images used:', s2.size());

// ---------------------------------------------------------------------
// 3. SEASONS AND THRESHOLDS
// ---------------------------------------------------------------------
var DRY = {m1: 1, m2: 3, name: 'Dry (Jan-Mar)'};
var WET = {m1: 8, m2: 10, name: 'Wet (Aug-Oct)'};

var VEG_T = 0.25;      // NDVI above this = vegetated
var HEALTHY_T = 0.50;  // NDVI above this = vigorous crop
var WATER_T = 0.0;     // MNDWI above this = open water
var STRESS_SD = 1.0;   // NDMI this many SDs below the pixel's normal = stressed

function seasonCol(year, season) {
  return s2.filter(ee.Filter.calendarRange(year, year, 'year'))
           .filter(ee.Filter.calendarRange(season.m1, season.m2, 'month'));
}

// per-pixel "normal" NDMI for each season, from the 2019-2025 composites
function ndmiBaseline(season) {
  var comps = ee.ImageCollection(ee.List.sequence(2019, 2025).map(function (y) {
    var c = seasonCol(y, season);
    return c.select('NDMI').median().set('n', c.size());
  })).filter(ee.Filter.gt('n', 0));
  return {mean: comps.mean(), sd: comps.reduce(ee.Reducer.stdDev())};
}
var baseDry = ndmiBaseline(DRY);
var baseWet = ndmiBaseline(WET);

// ---------------------------------------------------------------------
// 4. MAPS for 2025
// ---------------------------------------------------------------------
var MAP_YEAR = 2025;
var dry25 = seasonCol(MAP_YEAR, DRY).select(['NDVI', 'NDMI', 'MNDWI']).median().clip(aoi);
var wet25 = seasonCol(MAP_YEAR, WET).select(['NDVI', 'NDMI', 'MNDWI']).median().clip(aoi);

var ndviVis = {min: 0, max: 0.8, palette: ['brown', 'yellow', 'green']};
var ndmiVis = {min: -0.3, max: 0.4, palette: ['#8c510a', '#f6e8c3', '#5ab4ac', '#01665e']};

Map.addLayer(dry25.select('NDVI'), ndviVis, 'NDVI dry season ' + MAP_YEAR, false);
Map.addLayer(wet25.select('NDVI'), ndviVis, 'NDVI wet season ' + MAP_YEAR);
Map.addLayer(dry25.select('NDMI'), ndmiVis, 'NDMI dry season ' + MAP_YEAR, false);
var waterDry = dry25.select('MNDWI').gt(WATER_T).selfMask().clip(resZone);
var waterWet = wet25.select('MNDWI').gt(WATER_T).selfMask().clip(resZone);
Map.addLayer(waterDry, {palette: 'blue'}, 'Open water, dry ' + MAP_YEAR);
Map.addLayer(waterWet, {palette: 'cyan'}, 'Open water, wet ' + MAP_YEAR, false);

var stress25 = cropland.and(dry25.select('NDVI').gt(VEG_T))
  .and(dry25.select('NDMI').lt(baseDry.mean.subtract(baseDry.sd.multiply(STRESS_SD))));
Map.addLayer(stress25.selfMask(), {palette: 'red'}, 'Crop moisture stress (anomaly), dry ' + MAP_YEAR);

print(ui.Chart.image.histogram({
  image: wet25.select('NDVI').updateMask(cropland), region: aoi, scale: 10, maxBuckets: 50
}).setOptions({title: 'NDVI histogram of cropland, wet season ' + MAP_YEAR,
               hAxis: {title: 'NDVI'}, vAxis: {title: 'Pixel count'}, colors: ['green']}));

// ---------------------------------------------------------------------
// 5. YEARLY STATISTICS per season
// ---------------------------------------------------------------------
function seasonStats(year, season, base) {
  year = ee.Number(year);
  var col = seasonCol(year, season);
  var n = col.size();
  var comp = col.select(['NDVI', 'NDMI', 'MNDWI']).median();
  var ndvi = comp.select('NDVI'), ndmi = comp.select('NDMI');
  var veg = cropland.and(ndvi.gt(VEG_T));
  var stressed = veg.and(ndmi.lt(base.mean.subtract(base.sd.multiply(STRESS_SD))));
  var areas = ee.Image.cat([
    pixelHa.updateMask(veg).rename('crop_vegetated_ha'),
    pixelHa.updateMask(cropland.and(ndvi.gt(HEALTHY_T))).rename('crop_healthy_ha'),
    pixelHa.updateMask(stressed).rename('crop_stressed_ha'),
    pixelHa.clip(resZone).updateMask(comp.select('MNDWI').gt(WATER_T)).rename('water_ha')
  ]).reduceRegion({reducer: ee.Reducer.sum(), geometry: aoi, scale: 10, maxPixels: 1e9});
  var means = comp.select(['NDVI', 'NDMI']).updateMask(cropland).reduceRegion({
    reducer: ee.Reducer.mean(), geometry: aoi, scale: 10, maxPixels: 1e9});
  var stats = ee.Dictionary(ee.Algorithms.If(n.gt(0), means.combine(areas), {}));
  return ee.Feature(null, stats).set({year: year, season: season.name, images: n});
}

var years = ee.List.sequence(2019, 2026);
var dryFc = ee.FeatureCollection(years.map(function (y) { return seasonStats(y, DRY, baseDry); }));
var wetFc = ee.FeatureCollection(years.map(function (y) { return seasonStats(y, WET, baseWet); }));
var allFc = dryFc.merge(wetFc);
print('Season table:', allFc);

// ---------------------------------------------------------------------
// 6. CHARTS
// ---------------------------------------------------------------------
print(ui.Chart.image.series({
  imageCollection: s2.select(['NDVI', 'NDMI']).map(function (i) { return i.updateMask(cropland); }),
  region: aoi, reducer: ee.Reducer.mean(), scale: 20, xProperty: 'system:time_start'
}).setOptions({title: 'Cropland mean NDVI and NDMI, every clear Sentinel-2 image 2019-2026',
               hAxis: {title: 'Date'}, vAxis: {title: 'Index value'},
               lineWidth: 1, pointSize: 2, colors: ['green', 'blue']}));

var areaCols = ['crop_vegetated_ha', 'crop_healthy_ha', 'crop_stressed_ha'];
var areaColors = ['#a6d96a', '#1a9641', '#d7191c'];
print(ui.Chart.feature.byFeature(dryFc, 'year', areaCols).setChartType('ColumnChart')
  .setOptions({title: 'Dry season (Jan-Mar) cropland: vegetated, healthy, moisture-stressed (ha)',
               hAxis: {title: 'Year', format: '####'}, vAxis: {title: 'Hectares'}, colors: areaColors}));
print(ui.Chart.feature.byFeature(wetFc, 'year', areaCols).setChartType('ColumnChart')
  .setOptions({title: 'Wet season (Aug-Oct) cropland: vegetated, healthy, moisture-stressed (ha)',
               hAxis: {title: 'Year', format: '####'}, vAxis: {title: 'Hectares'}, colors: areaColors}));

var waterDryFc = dryFc.map(function (f) { return f.set('dry_water_ha', f.get('water_ha')); });
var waterWetFc = wetFc.map(function (f) { return f.set('wet_water_ha', f.get('water_ha')); });
print(ui.Chart.feature.byFeature(waterDryFc, 'year', ['dry_water_ha']).setChartType('ColumnChart')
  .setOptions({title: 'Gwapam reservoir open water area, dry season (Jan-Mar), ha',
               hAxis: {title: 'Year', format: '####'}, vAxis: {title: 'Hectares'}, colors: ['#2166ac']}));
print(ui.Chart.feature.byFeature(waterWetFc, 'year', ['wet_water_ha']).setChartType('ColumnChart')
  .setOptions({title: 'Gwapam reservoir open water area, wet season (Aug-Oct), ha',
               hAxis: {title: 'Year', format: '####'}, vAxis: {title: 'Hectares'}, colors: ['#67a9cf']}));

// ---------------------------------------------------------------------
// 7. EXPORTS (run from the Tasks tab)
// ---------------------------------------------------------------------
Export.table.toDrive({
  collection: allFc, description: 'Zarazong_season_stats_2019_2026', fileFormat: 'CSV',
  selectors: ['year', 'season', 'images', 'NDVI', 'NDMI', 'crop_vegetated_ha',
              'crop_healthy_ha', 'crop_stressed_ha', 'water_ha']
});
Export.image.toDrive({
  image: wet25.select('NDVI').float(), description: 'Zarazong_NDVI_wet_' + MAP_YEAR,
  region: aoi, scale: 10, maxPixels: 1e9
});
Export.image.toDrive({
  image: stress25.toByte(), description: 'Zarazong_crop_stress_dry_' + MAP_YEAR,
  region: aoi, scale: 10, maxPixels: 1e9
});

// ---------------------------------------------------------------------
// 8. MAP IMAGES FOR THE REPORT / PORTFOLIO (PNG thumbnails)
// ---------------------------------------------------------------------
var rgbDry = seasonCol(MAP_YEAR, DRY).select(['B4', 'B3', 'B2']).median()
  .visualize({min: 0.02, max: 0.30}).clip(aoi);
var mapNdvi = ee.ImageCollection([rgbDry,
  wet25.select('NDVI').updateMask(cropland).visualize(ndviVis)]).mosaic();
var mapStress = ee.ImageCollection([rgbDry,
  stress25.selfMask().visualize({palette: ['ff0000']}),
  waterDry.visualize({palette: ['0050ff']})]).mosaic();
var mapWater = ee.ImageCollection([rgbDry,
  waterWet.visualize({palette: ['00e5ff']}),
  waterDry.visualize({palette: ['0033cc']})]).mosaic();
var tp = {region: aoi, dimensions: 900, format: 'png'};
rgbDry.getThumbURL(tp, function (u, e) { print('THUMB_RGB', u || e); });
mapNdvi.getThumbURL(tp, function (u, e) { print('THUMB_NDVI', u || e); });
mapStress.getThumbURL(tp, function (u, e) { print('THUMB_STRESS', u || e); });
mapWater.getThumbURL({region: resZone, dimensions: 900, format: 'png'}, function (u, e) { print('THUMB_WATER', u || e); });
