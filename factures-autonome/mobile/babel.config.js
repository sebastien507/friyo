// Configuration propre à l'app (évite d'hériter de celle du projet parent Friyo).
module.exports = function (api) {
  api.cache(true);
  return { presets: ['babel-preset-expo'] };
};
