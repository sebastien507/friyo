// Configuration propre à l'app (évite d'hériter de celle du projet parent Friyo).
const { getDefaultConfig } = require('expo/metro-config');

module.exports = getDefaultConfig(__dirname);
