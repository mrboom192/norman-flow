const { getDefaultConfig } = require("expo/metro-config");
const { prepareBaseData } = require("./scripts/prepare-base-data.cjs");

prepareBaseData();
const config = getDefaultConfig(__dirname);
config.resolver.assetExts = [
  ...new Set([
    ...config.resolver.assetExts,
    "csv",
    "geojson",
    "xlsx",
    "xlsm",
    "xls",
    "docx",
    "ipynb",
    "kml",
    "kmz",
  ]),
];
module.exports = config;
